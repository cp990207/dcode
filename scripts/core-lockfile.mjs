#!/usr/bin/env node
/**
 * Reproducible pnpm lockfile bridge for dcode's apps inside a ZCode work copy.
 *
 * The reference pnpm-lock.yaml is never edited. A saved lockfile in
 * workbench/lockfile/ is reused offline only when BOTH the reference lockfile
 * hash and the dcode package manifests hash match. Otherwise we merge dcode's
 * importers on top of the CURRENT reference lockfile — never an old work copy's
 * lockfile from a different ZCode version (ADR-015).
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseCommand, repositoryEnvironment, resolveCommand } from "./lib/verification-command.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SAVED_DIR = join("workbench", "lockfile");
const SAVED_LOCK_NAME = "pnpm-lock.yaml";
const SAVED_MANIFEST_NAME = "manifest.json";
const DCODE_IMPORTERS = ["apps/dcode-ui", "apps/dcode-desktop"];

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const readText = (path) => (existsSync(path) ? readFileSync(path, "utf8").replace(/\r\n/g, "\n") : null);
const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
};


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

function atomicWrite(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${process.pid}`;
  writeFileSync(temporary, content);
  renameSyncWithRetry(temporary, path);
}

export function hasDcodeImporters(lockContent) {
  if (typeof lockContent !== "string") return false;
  return DCODE_IMPORTERS.every((importer) => {
    const escaped = importer.replaceAll("/", "\\/");
    return new RegExp(`^  ${escaped}:\\s*$`, "m").test(lockContent);
  });
}

export function ensureWorkspaceEntries(workDir) {
  const wsPath = join(workDir, "pnpm-workspace.yaml");
  const original = readText(wsPath);
  if (original === null) throw new Error(`missing pnpm-workspace.yaml in ${workDir}`);
  if (!/^packages:\s*$/m.test(original)) throw new Error(`pnpm-workspace.yaml has no packages: section in ${workDir}`);
  const lines = original.split("\n");
  const missing = DCODE_IMPORTERS.map((name) => `  - ${name}`).filter((line) => !lines.includes(line));
  if (missing.length === 0) return false;
  const out = [];
  let inserted = false;
  for (const line of lines) {
    out.push(line);
    if (!inserted && /^packages:\s*$/.test(line)) {
      out.push(...missing);
      inserted = true;
    }
  }
  atomicWrite(wsPath, out.join("\n"));
  return true;
}

const DEPENDENCY_FIELDS = [
  "packageManager",
  "pnpm",
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
];

// Hash ONLY fields that influence dependency resolution. Package version or
// dcode.phase metadata must NOT invalidate the lockfile (and dirty git mid-build).
function dependencyProjection(manifestJson, label) {
  let parsed;
  try {
    parsed = JSON.parse(manifestJson);
  } catch {
    throw new Error(`invalid JSON in package manifest: ${label}`);
  }
  const picked = {};
  for (const key of DEPENDENCY_FIELDS) {
    if (parsed[key] !== undefined) picked[key] = parsed[key];
  }
  return canonicalJson(picked);
}

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function computeDcodePackageSha256(workDir) {
  const manifestFiles = [
    "package.json",
    "apps/dcode-ui/package.json",
    "apps/dcode-desktop/package.json",
  ];
  const hash = createHash("sha256");
  for (const relative of manifestFiles) {
    const content = readText(join(workDir, ...relative.split("/")));
    if (content === null) throw new Error(`missing package manifest for lockfile fingerprint: ${relative}`);
    hash.update(`${relative}\0${sha256(dependencyProjection(content, relative))}\0`);
  }
  const npmrc = readText(join(workDir, ".npmrc"));
  if (npmrc !== null) hash.update(`.npmrc\0${sha256(npmrc.trim())}\0`);
  return hash.digest("hex");
}

export function computeReferenceLockSha256(referenceDir) {
  const content = readText(join(referenceDir, "pnpm-lock.yaml"));
  if (content === null) throw new Error(`reference pnpm-lock.yaml missing in ${referenceDir}`);
  return sha256(content);
}

export function isSavedLockReusable({ savedLock, manifest, referenceLockSha256, dcodePackageSha256 }) {
  if (typeof savedLock !== "string" || !manifest || manifest.schemaVersion !== 1) return false;
  return (
    manifest.referenceLockSha256 === referenceLockSha256 &&
    manifest.dcodePackageSha256 === dcodePackageSha256 &&
    manifest.lockSha256 === sha256(savedLock) &&
    hasDcodeImporters(savedLock)
  );
}

function runPnpmLockOnly(workDir, extraArgs, root) {
  const parsed = parseCommand(`pnpm install --lockfile-only --ignore-scripts ${extraArgs.join(" ")}`);
  const { environment } = repositoryEnvironment({ root, environment: process.env, platform: process.platform });
  const env = { ...environment, HUSKY: "0", CI: "1" };
  const invocation = resolveCommand(parsed, { environment: env, platform: process.platform, root });
  console.log(`[core-lockfile] ${invocation.executable} ${invocation.args.join(" ")} (cwd=${workDir})`);
  const result = spawnSync(invocation.executable, invocation.args, {
    cwd: workDir,
    env,
    stdio: "inherit",
    shell: false,
    windowsHide: true,
  });
  return result.status === 0 && !result.error;
}

export function prepareWorkspaceLockfile({
  root = ROOT,
  workDir,
  referenceDir = join(root, "references", "zcode"),
  offline = false,
  updateSaved = true,
  resolveLockfile = null,
} = {}) {
  if (!workDir) throw new Error("workDir is required");
  workDir = resolve(workDir);
  referenceDir = resolve(referenceDir);
  ensureWorkspaceEntries(workDir);

  for (const importer of DCODE_IMPORTERS) {
    if (!existsSync(join(workDir, ...importer.split("/"), "package.json"))) {
      throw new Error(`missing ${importer}/package.json in ${workDir}; sync dcode apps before resolving lockfile`);
    }
  }

  const referenceLockSha = computeReferenceLockSha256(referenceDir);
  const dcodePackageSha = computeDcodePackageSha256(workDir);
  const savedDir = join(root, ...SAVED_DIR.split("/"));
  const savedLockPath = join(savedDir, SAVED_LOCK_NAME);
  const savedManifestPath = join(savedDir, SAVED_MANIFEST_NAME);
  const savedLock = readText(savedLockPath);
  const savedManifest = readJson(savedManifestPath);
  const targetLockPath = join(workDir, "pnpm-lock.yaml");

  if (
    isSavedLockReusable({
      savedLock,
      manifest: savedManifest,
      referenceLockSha256: referenceLockSha,
      dcodePackageSha256: dcodePackageSha,
    })
  ) {
    if (readText(targetLockPath) !== savedLock) atomicWrite(targetLockPath, savedLock);
    console.log("[core-lockfile] reuse saved workbench/lockfile/pnpm-lock.yaml (reference + manifests match)");
    return { mode: "reuse-saved", referenceLockSha256: referenceLockSha, lockSha256: sha256(savedLock) };
  }

  // Cross-version safety: always seed from the CURRENT reference lockfile, never
  // from a previous ZCode work copy's lockfile.
  const referenceLockContent = readText(join(referenceDir, "pnpm-lock.yaml"));
  atomicWrite(targetLockPath, referenceLockContent);

  const attempts = offline ? [["--offline"]] : [["--prefer-offline"], []];
  let resolved = false;
  if (typeof resolveLockfile === "function") {
    resolved = Boolean(resolveLockfile({ workDir, offline, referenceLockContent }));
  } else {
    for (const extra of attempts) {
      if (runPnpmLockOnly(workDir, extra, root)) {
        resolved = true;
        break;
      }
      console.warn(`[core-lockfile] lockfile resolution attempt failed (${extra.join(" ") || "online"}), trying fallback`);
    }
  }
  if (!resolved) {
    throw new Error(
      `pnpm --lockfile-only failed in ${workDir} (offline=${offline}); ` +
        "reference lockfile was left in place — inspect registry/network or pnpm store",
    );
  }

  const newLock = readText(targetLockPath);
  if (!hasDcodeImporters(newLock)) {
    throw new Error(`resolved lockfile still lacks dcode importers: ${targetLockPath}`);
  }

  const normalizedLock = newLock;
  atomicWrite(targetLockPath, normalizedLock);
  const source = readJson(join(referenceDir, ".dcode-source.json")) ?? {};
  const lockSha = sha256(normalizedLock);
  const manifest = {
    schemaVersion: 1,
    coreCommit: source.commit ?? null,
    referenceLockSha256: referenceLockSha,
    dcodePackageSha256: dcodePackageSha,
    lockSha256: lockSha,
  };
  if (updateSaved) {
    atomicWrite(savedLockPath, normalizedLock);
    atomicWrite(savedManifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(`[core-lockfile] updated saved lockfile in ${savedDir}`);
  }
  return { mode: offline ? "resolved-offline" : "resolved", referenceLockSha256: referenceLockSha, lockSha256: lockSha };
}

function parseArgs(argv) {
  const options = { command: argv[0], root: ROOT, offline: false, updateSaved: true };
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--work") options.workDir = argv[++index];
    else if (arg === "--reference") options.referenceDir = argv[++index];
    else if (arg === "--root") options.root = resolve(argv[++index]);
    else if (arg === "--offline") options.offline = true;
    else if (arg === "--no-save") options.updateSaved = false;
    else if (arg === "--help" || arg === "-h") return null;
    else throw new Error(`unknown argument: ${arg}`);
  }
  return options;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (!options || options.command !== "prepare") {
      console.log("usage: node scripts/core-lockfile.mjs prepare --work DIR [--reference DIR] [--offline] [--no-save]");
      process.exitCode = options ? 2 : 0;
    } else {
      prepareWorkspaceLockfile(options);
    }
  } catch (error) {
    console.error(`[core-lockfile] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
