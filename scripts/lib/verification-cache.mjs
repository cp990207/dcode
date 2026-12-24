import { createHash } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

export function isReleaseCritical(entry) {
  return /build|desktop|package|publish|artifact/i.test(entry.id) || /\b(?:build-desktop|build-dcode-ui|test-desktop|publish-desktop)\b/.test(entry.command);
}

function within(path, directory) {
  const difference = relative(directory, path);
  return difference === "" || (!difference.startsWith(`..${sep}`) && difference !== "..");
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

export function findCachedEvidence({ evidenceDirectory, cacheKey, releaseCritical, cacheRelease }) {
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

function saveIndex(evidenceDirectory, mutate) {
  const indexPath = join(evidenceDirectory, "cache.json");
  const current = readIndex(indexPath) ?? { schemaVersion: 1, entries: {} };
  mutate(current);
  const temporaryPath = `${indexPath}.tmp-${process.pid}`;
  writeFileSync(temporaryPath, `${JSON.stringify(current, null, 2)}\n`);
  renameSync(temporaryPath, indexPath);
}

export function writeCacheEntry({ evidenceDirectory, cacheKey, step }) {
  saveIndex(evidenceDirectory, (index) => {
    index.entries[cacheKey] = {
      reportPath: step.evidence.reportPath,
      stepId: step.id,
      logPath: step.logPath,
      logSha256: step.logSha256,
    };
  });
}

export function invalidateCacheEntry({ evidenceDirectory, cacheKey }) {
  if (!existsSync(join(evidenceDirectory, "cache.json"))) return;
  saveIndex(evidenceDirectory, (index) => {
    delete index.entries[cacheKey];
  });
}
