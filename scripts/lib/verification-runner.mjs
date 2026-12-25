import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import {
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { StringDecoder } from "node:string_decoder";
import { parseCommand, repositoryEnvironment, resolveCommand } from "./verification-command.mjs";
import { findCachedEvidence, invalidateCacheEntry, isReleaseCritical, writeCacheEntry } from "./verification-cache.mjs";
import { collectRepositorySnapshot } from "./verification-input.mjs";

export const VERIFICATION_ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const ROOT = VERIFICATION_ROOT;
const WC = join(ROOT, "workbench", ".work", "zcode");
const DEFAULT_REPORT = join(ROOT, "artifacts", "verification", "latest.json");
const OUTPUT_TAIL_BYTES = 16 * 1024;
const sha256 = (value) => createHash("sha256").update(value).digest("hex");


function renameSyncWithRetry(from, to) {
  const waitBuffer = new Int32Array(new SharedArrayBuffer(4));
  for (let attempt = 0; ; attempt += 1) {
    try {
      renameSync(from, to);
      return;
    } catch (error) {
      const code = error && error.code;
      if ((code !== "EPERM" && code !== "EBUSY" && code !== "EACCES") || attempt >= 10) throw error;
      Atomics.wait(waitBuffer, 0, 0, 25 * (attempt + 1));
    }
  }
}

function atomicJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  const temporaryPath = `${path}.tmp-${process.pid}`;
  writeFileSync(temporaryPath, `${JSON.stringify(value, null, 2)}\n`);
  renameSyncWithRetry(temporaryPath, path);
}

function normalizeEnvironment(inherited, overrides, platform) {
  if (overrides != null && (typeof overrides !== "object" || Array.isArray(overrides))) throw new Error("step env must be an object");
  overrides ??= {};
  const result = { ...inherited };
  const normalizedOverrides = {};
  for (const [rawKey, rawValue] of Object.entries(overrides).sort(([a], [b]) => a.localeCompare(b))) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(rawKey)) throw new Error(`invalid environment key: ${rawKey}`);
    if (platform === "win32") {
      for (const key of Object.keys(result)) {
        if (key.toLowerCase() === rawKey.toLowerCase()) delete result[key];
      }
    }
    const value = String(rawValue);
    result[rawKey] = value;
    normalizedOverrides[rawKey] = value;
  }
  return { result, normalizedOverrides };
}

const CACHE_RELEVANT_ENV = new Set([
  "PATH",
  "PATHEXT",
  "NODE_HOME",
  "NODE_OPTIONS",
  "PNPM_HOME",
  "DCODE_PNPM",
  "DCODE_BASH",
  "DCODE_NODE_EXE",
  "ZCODE_RUNTIME_HOST_PATH",
  "ELECTRON_BUILDER_BINARIES_MIRROR",
  "CI",
  "TEMP",
  "TMP",
  "HOME",
  "USERPROFILE",
  "APPDATA",
  "LOCALAPPDATA",
]);
const CACHE_RELEVANT_ENV_PREFIX = /^(?:DCODE_|ZCODE_|PNPM_|npm_|NODE_|ELECTRON_)/i;

function isCacheRelevantEnv(key) {
  const normalized = key.toUpperCase();
  return CACHE_RELEVANT_ENV.has(normalized) || CACHE_RELEVANT_ENV_PREFIX.test(key);
}

function hashEnvironment(environment, platform) {
  const entries = Object.entries(environment)
    .filter(([key]) => isCacheRelevantEnv(key))
    .map(([key, value]) => [platform === "win32" ? key.toLowerCase() : key, String(value)])
    .sort(([a], [b]) => a.localeCompare(b));
  return sha256(JSON.stringify(entries));
}

function runChild({ invocation, cwd, environment, logFd, stdout, stderr }) {
  return new Promise((resolveRun) => {
    let outputTail = "";
    let spawnError = null;
    let signal = null;
    let exitCode = null;
    const child = spawn(invocation.executable, invocation.args, {
      cwd,
      env: environment,
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const outDecoder = new StringDecoder("utf8");
    const errDecoder = new StringDecoder("utf8");
    const append = (chunk, destination) => {
      const text = chunk.toString("utf8");
      writeSync(logFd, text);
      destination.write(text);
      outputTail = `${outputTail}${text}`.slice(-OUTPUT_TAIL_BYTES);
    };
    child.stdout.on("data", (chunk) => append(chunk, stdout));
    child.stderr.on("data", (chunk) => append(chunk, stderr));
    child.once("error", (error) => {
      spawnError = error;
      const message = `[verify] spawn failed: ${error.message}\n`;
      writeSync(logFd, message);
      stderr.write(message);
      outputTail = `${outputTail}${message}`.slice(-OUTPUT_TAIL_BYTES);
    });
    child.once("close", (code, closeSignal) => {
      exitCode = code;
      signal = closeSignal;
      outputTail = `${outputTail}${outDecoder.end()}${errDecoder.end()}`.slice(-OUTPUT_TAIL_BYTES);
      resolveRun({ exitCode, signal, error: spawnError, outputTail });
    });
  });
}

function allocateRunDirectory(evidenceDirectory, startedAt) {
  const prefix = startedAt.replace(/[-:.]/g, "");
  const base = join(evidenceDirectory, "runs", `${prefix}-${process.pid}`);
  let candidate = base;
  let suffix = 2;
  while (existsSync(candidate)) candidate = `${base}-${suffix++}`;
  mkdirSync(candidate, { recursive: true });
  return candidate;
}

function emptyRecord(entry, root) {
  return {
    id: entry.id,
    command: entry.command,
    cwd: resolve(root, entry.cwd ?? "."),
    reason: entry.reason ?? null,
    status: "pending",
    exitCode: null,
    startedAt: null,
    endedAt: null,
    durationMs: 0,
    outputTail: "",
    logPath: null,
    logSha256: null,
    inputFingerprint: null,
    env: null,
    execution: null,
    cache: { hit: false, key: null, reason: null, source: null },
    cacheable: false,
    evidence: {},
  };
}

/**
 * Execute a planner result strictly in order. Every command streams directly to
 * the caller and to a durable log; a nonzero exit stops the remaining plan.
 */
export async function runVerificationPlan({
  plan,
  profile = "merge",
  base = "main",
  owner = "development",
  changedFiles = [],
  root = ROOT,
  wc = WC,
  reportPath = DEFAULT_REPORT,
  cache = true,
  cacheRelease = false,
  noCache = false,
  fresh = false,
  deferredSteps = [],
  budgetSeconds = null,
  environment = process.env,
  stdout = process.stdout,
  stderr = process.stderr,
  now = () => new Date(),
} = {}) {
  if (!Array.isArray(plan)) throw new TypeError("verification plan must be an array");
  const absoluteRoot = resolve(root);
  const absoluteReport = resolve(absoluteRoot, reportPath);
  const evidenceDirectory = join(absoluteRoot, "artifacts", "verification");
  const startedAt = now().toISOString();
  const runDirectory = allocateRunDirectory(evidenceDirectory, startedAt);
  const runReportPath = join(runDirectory, "report.json");
  const runId = runDirectory.split(/[\\/]/).at(-1);
  const initialSnapshot = collectRepositorySnapshot({ root: absoluteRoot, wc, evidenceDirectory });
  let runtimeState = initialSnapshot.runtimeState;
  const snapshot = () => {
    const current = collectRepositorySnapshot({ root: absoluteRoot, wc, evidenceDirectory, runtimeState });
    runtimeState = current.runtimeState;
    return current;
  };
  const toolchain = repositoryEnvironment({ root: absoluteRoot, environment, platform: process.platform });
  const cacheEnabled = cache && !noCache && !fresh;
  const records = plan.map((entry) => emptyRecord(entry, absoluteRoot));
  const report = {
    schemaVersion: 1,
    runId,
    profile,
    base,
    owner,
    changedFiles: [...changedFiles].sort(),
    status: "running",
    exitCode: null,
    startedAt,
    endedAt: null,
    durationMs: 0,
    commit: initialSnapshot.commit,
    treeHash: initialSnapshot.treeHash,
    dirty: initialSnapshot.dirty,
    inputFingerprint: initialSnapshot.inputFingerprint,
    finalInputFingerprint: null,
    reportPath: absoluteReport,
    runReportPath,
    runDirectory,
    evidenceDirectory,
    cache: { enabled: cacheEnabled, releaseCriticalCaching: cacheRelease },
    budgetSeconds: budgetSeconds && budgetSeconds > 0 ? budgetSeconds : null,
    deferredSteps,
    steps: records,
    summary: { total: records.length, executed: 0, reused: 0, skipped: 0, failed: 0 },
  };
  const persist = () => {
    atomicJson(runReportPath, report);
    if (absoluteReport !== runReportPath) atomicJson(absoluteReport, report);
  };
  persist();

  let stopped = false;
  for (const [index, entry] of plan.entries()) {
    if (stopped) {
      records[index].status = "skipped";
      records[index].skipReason = "previous step failed";
      report.summary.skipped += 1;
      persist();
      continue;
    }
    const record = records[index];
    const stepSnapshot = index === 0 ? initialSnapshot : snapshot();
    record.inputFingerprint = stepSnapshot.inputFingerprint;
    record.logPath = join(runDirectory, `${String(index + 1).padStart(2, "0")}-${entry.id.replace(/[^a-zA-Z0-9_-]/g, "-")}.log`);
    let invocation;
    let envRecord;
    let childEnvironment;
    let cacheKey;
    try {
      const parsed = parseCommand(entry.command);
      const normalized = normalizeEnvironment(toolchain.environment, entry.env, process.platform);
      childEnvironment = normalized.result;
      invocation = resolveCommand(parsed, { environment: childEnvironment, platform: process.platform, root: absoluteRoot });
      envRecord = {
        overrides: Object.fromEntries(Object.entries(normalized.normalizedOverrides).map(([key, value]) => [
          key,
          /key|token|secret|password|credential/i.test(key) ? "<redacted>" : value,
        ])),
        sha256: hashEnvironment(normalized.result, process.platform),
        inheritedKeyNames: Object.keys(environment).sort(),
        toolchain: { nodeExecutable: toolchain.nodeExecutable, pathDirectories: toolchain.pathDirectories },
      };
      const commandHash = sha256(JSON.stringify({ executable: invocation.executable, args: invocation.args, cwd: record.cwd }));
      cacheKey = sha256(JSON.stringify({ inputFingerprint: stepSnapshot.inputFingerprint, commandHash, environmentHash: envRecord.sha256 }));
      record.execution = { executable: invocation.executable, args: invocation.args, shell: false };
      record.env = envRecord;
      record.cache.key = cacheKey;
      record.cacheKey = cacheKey;
    } catch (error) {
      record.status = "failed";
      record.startedAt = record.endedAt = now().toISOString();
      record.exitCode = null;
      record.outputTail = `[verify] ${error.message}\n`;
      writeFileSync(record.logPath, record.outputTail);
      record.logSha256 = sha256(readFileSync(record.logPath));
      stderr.write(record.outputTail);
      record.error = error.message;
      report.summary.failed += 1;
      report.status = "failed";
      report.exitCode = 1;
      stopped = true;
      persist();
      continue;
    }

    const critical = isReleaseCritical(entry);
    const cached = cacheEnabled
      ? findCachedEvidence({
          evidenceDirectory,
          cacheKey,
          releaseCritical: critical,
          cacheRelease,
          cacheOutputs: entry.cacheOutputs ?? [],
          root: absoluteRoot,
        })
      : { entry: null, reason: noCache || fresh ? "forced-fresh" : "cache-disabled" };
    if (cached.entry) {
      copyFileSync(cached.entry.logPath, record.logPath);
      record.status = "reused";
      record.exitCode = 0;
      record.durationMs = 0;
      record.outputTail = cached.entry.outputTail ?? "";
      record.logSha256 = cached.entry.logSha256;
      record.cache = { hit: true, key: cacheKey, reason: cached.reason, source: cached.entry };
      report.summary.reused += 1;
      stdout.write(`[verify] REUSE ${entry.id} (${cached.entry.runId})\n`);
      persist();
      continue;
    }
    record.cache.reason = cached.reason;

    const logFd = openSync(record.logPath, "w");
    const header = `$ ${entry.command}\ncwd: ${record.cwd}\nenv overrides: ${Object.keys(envRecord.overrides).join(", ") || "(none)"}\n\n`;
    writeSync(logFd, header);
    stdout.write(`\n[verify] RUN ${entry.id}: ${entry.command}\n`);
    record.status = "running";
    record.startedAt = now().toISOString();
    const start = performance.now();
    let result;
    try {
      result = await runChild({ invocation, cwd: record.cwd, environment: childEnvironment, logFd, stdout, stderr });
    } finally {
      closeSync(logFd);
    }
    record.endedAt = now().toISOString();
    record.durationMs = Math.round(performance.now() - start);
    record.exitCode = result.exitCode;
    record.signal = result.signal;
    record.outputTail = result.outputTail;
    record.logSha256 = sha256(readFileSync(record.logPath));
    if (result.error) record.error = result.error.message;
    report.summary.executed += 1;
    if (result.exitCode === 0 && !result.error) {
      record.status = "passed";
      if (critical && !cacheEnabled) {
        record.cache.reason = "cache-disabled";
      } else {
        const after = snapshot();
        if (after.inputFingerprint === stepSnapshot.inputFingerprint) {
          record.cacheable = cacheEnabled;
          record.evidence.reportPath = runReportPath;
          if (cacheEnabled) {
            writeCacheEntry({
              evidenceDirectory,
              cacheKey,
              step: record,
              cacheOutputs: entry.cacheOutputs ?? [],
              root: absoluteRoot,
            });
          }
        } else {
          record.cache.reason = "input-changed-during-command";
          invalidateCacheEntry({ evidenceDirectory, cacheKey });
        }
      }
      stdout.write(`[verify] PASS ${entry.id} (${record.durationMs}ms)\n`);
    } else {
      record.status = "failed";
      report.summary.failed += 1;
      report.status = "failed";
      report.exitCode = result.exitCode ?? 1;
      stopped = true;
      invalidateCacheEntry({ evidenceDirectory, cacheKey });
      stderr.write(`[verify] FAIL ${entry.id}: exit ${result.exitCode ?? "unknown"}${result.signal ? ` signal ${result.signal}` : ""}\n`);
    }
    persist();
  }

  const finalSnapshot = snapshot();
  report.finalInputFingerprint = finalSnapshot.inputFingerprint;
  report.inputChanged = finalSnapshot.inputFingerprint !== initialSnapshot.inputFingerprint;
  report.commit = finalSnapshot.commit;
  report.treeHash = finalSnapshot.treeHash;
  report.dirty = finalSnapshot.dirty;
  report.endedAt = now().toISOString();
  report.durationMs = Math.max(0, Date.parse(report.endedAt) - Date.parse(report.startedAt));
  if (!stopped) {
    report.status = "passed";
    report.exitCode = 0;
  }
  report.overBudget = report.budgetSeconds !== null && report.durationMs > report.budgetSeconds * 1000;
  persist();
  stdout.write(`\n[verify] ${report.status.toUpperCase()} ${report.summary.executed} executed, ${report.summary.reused} reused, ${report.summary.failed} failed; wall time ${(report.durationMs / 1000).toFixed(1)}s\n`);
  if (report.budgetSeconds !== null) {
    stdout.write(`[verify] budget ${report.budgetSeconds}s -> ${report.overBudget ? "OVER BUDGET (tests still passed; inspect deferred/slow steps)" : "within budget"}\n`);
  }
  if (report.deferredSteps.length > 0) {
    stdout.write(`[verify] deferred by budget (${report.deferredSteps.length}): ${report.deferredSteps.map((entry) => entry.id).join(", ")} — run --profile merge/release or these commands to cover them.\n`);
  }
  stdout.write(`[verify] report: ${absoluteReport}\n`);
  return report;
}
