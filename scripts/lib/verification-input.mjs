import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync, readlinkSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { computeRuntimeFingerprint, computeRuntimeSourceToken } from "../runtime-build-cache.mjs";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

function git(root, args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
}

function isWithin(path, directory) {
  const difference = relative(directory, path);
  return difference === "" || (!difference.startsWith(`..${sep}`) && difference !== ".." && !isAbsolute(difference));
}

// Shared stat-only token (same traversal set as computeRuntimeFingerprint) lets
// us reuse the content hash between commands when no runtime input was touched.
const runtimeToken = ({ root, wc }) => computeRuntimeSourceToken({ root, wc });

/** Capture tracked, staged and untracked inputs without hashing generated evidence. */
export function collectRepositorySnapshot({ root, wc, evidenceDirectory, runtimeState }) {
  const excluded = evidenceDirectory && isWithin(evidenceDirectory, root)
    ? relative(root, evidenceDirectory).replaceAll("\\", "/")
    : null;
  const pathspec = [".", ...(excluded ? [`:(exclude)${excluded}`] : [])];
  const status = git(root, ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--", ...pathspec]);
  const commit = git(root, ["rev-parse", "HEAD"]).trim();
  const treeHash = git(root, ["rev-parse", "HEAD^{tree}"]).trim();
  const diff = execFileSync("git", ["diff", "--binary", "--no-ext-diff", "--no-color", "HEAD", "--", ...pathspec], {
    cwd: root, windowsHide: true, maxBuffer: 128 * 1024 * 1024,
  });
  const untracked = createHash("sha256");
  const rawStatusEntries = status.split("\0").filter(Boolean);
  const statusEntries = [];
  for (let index = 0; index < rawStatusEntries.length; index += 1) {
    const entry = rawStatusEntries[index];
    const path = entry.slice(3).replaceAll("\\", "/");
    const generated = excluded && (path === excluded || path.startsWith(`${excluded}/`));
    const renamed = /^R[CD]|^C[CD]/.test(entry);
    if (renamed) index += 1;
    if (!generated) statusEntries.push(entry, ...(renamed ? [rawStatusEntries[index]] : []));
  }
  for (let index = 0; index < statusEntries.length; index += 1) {
    const entry = statusEntries[index];
    if (!entry.startsWith("?? ")) {
      if (/^R[CD]|^C[CD]/.test(entry)) index += 1;
      continue;
    }
    const file = entry.slice(3);
    const absolutePath = resolve(root, file);
    untracked.update(file.replaceAll("\\", "/"));
    untracked.update("\0");
    try {
      const stat = lstatSync(absolutePath);
      if (stat.isSymbolicLink()) untracked.update(`link\0${readlinkSync(absolutePath)}`);
      else if (stat.isFile()) untracked.update(`file\0${stat.mode}\0${readFileSync(absolutePath)}`);
      else untracked.update(`other\0${stat.mode}`);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      untracked.update("missing\0");
    }
    untracked.update("\0");
  }
  const token = runtimeToken({ root, wc });
  const runtimeFingerprint = runtimeState?.token === token
    ? runtimeState.fingerprint
    : computeRuntimeFingerprint({ root, wc });
  const nextRuntimeState = { token, fingerprint: runtimeFingerprint };
  const untrackedSha256 = untracked.digest("hex");
  const inputFingerprint = sha256(JSON.stringify({
    commit, treeHash, diff: sha256(diff), untracked: untrackedSha256, runtimeFingerprint,
    node: process.version, platform: process.platform, arch: process.arch,
  }));
  return {
    commit, treeHash, dirty: statusEntries.length > 0, diffSha256: sha256(diff), untrackedSha256,
    runtimeFingerprint, inputFingerprint, runtimeState: nextRuntimeState,
  };
}
