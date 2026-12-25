import { createHash } from "node:crypto";
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const SMALL_FILE_HASH_LIMIT = 32 * 1024 * 1024;

/**
 * Local, unpublished `dir` builds and `--fast` win-unpacked tests are safe to
 * reuse by input fingerprint (plus artifact sentinel checks). Compressed
 * installer builds, root release publication and full desktop regression always
 * run fresh unless --cache-release is explicitly passed (ADR-016).
 */
export function isDirOnlyDesktopBuild(entry) {
  const command = String(entry.command ?? "");
  if (!/\bbuild-desktop\.sh\b/.test(command)) return false;
  const tokens = command.trim().split(/\s+/);
  const scriptIndex = tokens.findIndex((token) => /\bbuild-desktop\.sh$/.test(token.replaceAll("\\", "/")));
  const targets = scriptIndex >= 0 ? tokens.slice(scriptIndex + 1) : [];
  const hasDir = targets.includes("dir");
  const hasCompressed = targets.some((target) => target === "zip" || target === "nsis" || target === "portable");
  return hasDir && !hasCompressed && entry.env?.DCODE_SKIP_PUBLISH === "1";
}

export function isReleaseCritical(entry) {
  if (isDirOnlyDesktopBuild(entry)) return false;
  const command = String(entry.command ?? "");
  if (entry.id === "build-ui" && /\bbuild-dcode-ui\.sh\b/.test(command)) return false;
  if (entry.id === "desktop-test" && command.split(/\s+/).includes("--fast")) return false;
  return /build|desktop|package|publish|artifact/i.test(entry.id) || /\b(?:build-desktop|build-dcode-ui|test-desktop|publish-desktop)\b/.test(command);
}

function within(path, directory) {
  const difference = relative(directory, path);
  return difference === "" || (!difference.startsWith(`..${sep}`) && difference !== ".." && !isAbsolute(difference));
}

export function collectCacheOutputsState(cacheOutputs, root) {
  const absoluteRoot = resolve(root);
  return cacheOutputs.map((rawPath) => {
    const logical = String(rawPath).replaceAll("\\", "/");
    const absolute = resolve(absoluteRoot, logical);
    if (!within(absolute, absoluteRoot)) throw new Error(`cacheOutputs path escapes repository: ${logical}`);
    if (!existsSync(absolute)) return { path: logical, exists: false };
    const stat = statSync(absolute);
    if (!stat.isFile()) return { path: logical, exists: false };
    const record = { path: logical, exists: true, bytes: stat.size, mtimeMs: stat.mtimeMs };
    if (stat.size <= SMALL_FILE_HASH_LIMIT) {
      record.sha256 = sha256(readFileSync(absolute));
    }
    return record;
  });
}

function outputsMatch(recorded, cacheOutputs, root) {
  if (!Array.isArray(recorded) || recorded.length !== cacheOutputs.length) return false;
  const current = collectCacheOutputsState(cacheOutputs, root);
  return current.every((now, index) => {
    const expected = recorded[index];
    if (!expected || expected.path !== now.path || !now.exists || expected.exists !== true) return false;
    if (expected.bytes !== now.bytes || expected.mtimeMs !== now.mtimeMs) return false;
    if (expected.sha256 !== undefined && expected.sha256 !== now.sha256) return false;
    return true;
  });
}

function readIndex(path) {
  if (!existsSync(path)) return { schemaVersion: 1, entries: {} };
  try {
    const index = JSON.parse(readFileSync(path, "utf8"));
    if (index.schemaVersion !== 1 || !index.entries || typeof index.entries !== "object" || Array.isArray(index.entries)) return null;
    return index;
  } catch {
    return null;
  }
}

export function findCachedEvidence({
  evidenceDirectory,
  cacheKey,
  releaseCritical,
  cacheRelease,
  cacheOutputs = [],
  root,
}) {
  if (releaseCritical && !cacheRelease) return { entry: null, reason: "release-critical" };
  const indexPath = join(evidenceDirectory, "cache.json");
  const index = readIndex(indexPath);
  if (!index) return { entry: null, reason: "invalid-cache-index" };
  const entry = index.entries[cacheKey];
  if (!entry) return { entry: null, reason: "not-found" };
  try {
    const reportPath = resolve(entry.reportPath);
    const logPath = resolve(entry.logPath);
    const runRoot = join(evidenceDirectory, "runs");
    if (!within(reportPath, runRoot) || !within(logPath, runRoot)) return { entry: null, reason: "invalid-cache-path" };
    const report = JSON.parse(readFileSync(reportPath, "utf8"));
    const source = report.steps.find((step) => step.id === entry.stepId && step.cacheKey === cacheKey);
    if (report.status !== "passed" || !source || source.status !== "passed" || source.exitCode !== 0) {
      return { entry: null, reason: "source-not-passed" };
    }
    const log = readFileSync(logPath);
    if (sha256(log) !== entry.logSha256 || source.logSha256 !== entry.logSha256) {
      return { entry: null, reason: "source-log-missing-or-changed" };
    }
    if (Array.isArray(cacheOutputs) && cacheOutputs.length > 0) {
      if (!root || !outputsMatch(entry.cacheOutputs, cacheOutputs, root)) {
        return { entry: null, reason: "cache-outputs-changed-or-missing" };
      }
    }
    return {
      entry: {
        reportPath,
        runId: report.runId,
        stepId: source.id,
        command: source.command,
        inputFingerprint: source.inputFingerprint,
        logPath,
        logSha256: entry.logSha256,
        endedAt: source.endedAt,
        durationMs: source.durationMs,
        outputTail: source.outputTail,
      },
      reason: "matched",
    };
  } catch {
    return { entry: null, reason: "source-evidence-unavailable" };
  }
}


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

function saveIndex(evidenceDirectory, mutate) {
  const indexPath = join(evidenceDirectory, "cache.json");
  const current = readIndex(indexPath) ?? { schemaVersion: 1, entries: {} };
  mutate(current);
  const temporaryPath = `${indexPath}.tmp-${process.pid}`;
  writeFileSync(temporaryPath, `${JSON.stringify(current, null, 2)}\n`);
  renameSyncWithRetry(temporaryPath, indexPath);
}

export function writeCacheEntry({ evidenceDirectory, cacheKey, step, cacheOutputs = [], root }) {
  const outputsState = Array.isArray(cacheOutputs) && cacheOutputs.length > 0 && root
    ? collectCacheOutputsState(cacheOutputs, root)
    : undefined;
  saveIndex(evidenceDirectory, (index) => {
    index.entries[cacheKey] = {
      reportPath: step.evidence.reportPath,
      stepId: step.id,
      logPath: step.logPath,
      logSha256: step.logSha256,
      ...(outputsState ? { cacheOutputs: outputsState } : {}),
    };
  });
}

export function invalidateCacheEntry({ evidenceDirectory, cacheKey }) {
  if (!existsSync(join(evidenceDirectory, "cache.json"))) return;
  saveIndex(evidenceDirectory, (index) => {
    delete index.entries[cacheKey];
  });
}
