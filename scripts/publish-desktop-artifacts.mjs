#!/usr/bin/env node
/**
 * Publish electron-builder output to the repository-level release directory.
 * The internal app release stays canonical for tests; this is the stable daily
 * entry point for launching and distributing dcode.
 */
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DEFAULT_SOURCE = join(
  ROOT,
  "workbench",
  ".work",
  "zcode",
  "apps",
  "dcode-desktop",
  "release",
);
const DEFAULT_OUTPUT = join(ROOT, "release");
const TARGETS = new Set(["dir", "zip", "nsis", "portable"]);

function sha256File(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function treeHash(root) {
  const hash = createHash("sha256");
  const visit = (absolute, relativePath) => {
    const stat = statSync(absolute);
    if (stat.isDirectory()) {
      for (const entry of readdirSync(absolute).sort()) {
        visit(join(absolute, entry), `${relativePath}/${entry}`);
      }
      return;
    }
    if (!stat.isFile()) return;
    hash.update(relativePath.replace(/\\/g, "/"));
    hash.update("\0");
    hash.update(readFileSync(absolute));
    hash.update("\0");
  };
  visit(root, ".");
  return hash.digest("hex");
}

function assertInside(root, candidate, label) {
  const rel = relative(root, candidate);
  if (rel === ".." || rel.startsWith(`..${sep}`)) {
    throw new Error(`${label} escaped release directory: ${candidate}`);
  }
}

function targetPath(source, version, target) {
  switch (target) {
    case "dir":
      return join(source, "win-unpacked");
    case "zip":
      return join(source, `dcode-${version}-win-x64.zip`);
    case "nsis":
      return join(source, `dcode-${version}-win-x64.exe`);
    case "portable":
      return join(source, `dcode-${version}-portable.exe`);
    default:
      throw new Error(`unknown desktop target: ${target}`);
  }
}

export function publishDesktopArtifacts({
  version,
  targets = ["zip", "nsis", "portable"],
  source = DEFAULT_SOURCE,
  output = DEFAULT_OUTPUT,
  now = () => new Date(),
} = {}) {
  if (!/^[0-9A-Za-z._+-]+$/.test(version ?? "")) {
    throw new Error("version must be a safe non-empty package version");
  }
  const requested = [...new Set(targets)];
  if (requested.length === 0) throw new Error("at least one desktop target is required");
  for (const target of requested) {
    if (!TARGETS.has(target)) throw new Error(`unknown desktop target: ${target}`);
  }

  const sourceRoot = resolve(source);
  const outputRoot = resolve(output);
  mkdirSync(outputRoot, { recursive: true });
  // Never leave an older manifest claiming that a failed partial publish is current.
  rmSync(join(outputRoot, "manifest.json"), { force: true });
  const files = [];
  const publishedTargets = [];

  const publishOne = (target, sourcePath) => {
    if (!existsSync(sourcePath)) {
      throw new Error(`missing desktop artifact: ${sourcePath}`);
    }
    const destination =
      target === "dir"
        ? join(outputRoot, "win-unpacked")
        : join(outputRoot, sourcePath.slice(sourceRoot.length + 1));
    assertInside(outputRoot, destination, "desktop artifact");
    mkdirSync(dirname(destination), { recursive: true });
    const stat = statSync(sourcePath);
    if (stat.isDirectory()) {
      rmSync(destination, { recursive: true, force: true });
      cpSync(sourcePath, destination, { recursive: true, dereference: true });
      const entry = join(destination, "dcode.exe");
      if (!existsSync(entry)) throw new Error(`win-unpacked/dcode.exe missing: ${sourcePath}`);
      files.push({
        path: "win-unpacked",
        target,
        bytes: stat.size,
        treeHash: treeHash(destination),
        entry: "win-unpacked/dcode.exe",
        entryBytes: statSync(entry).size,
        entrySha256: sha256File(entry),
      });
    } else {
      cpSync(sourcePath, destination);
      files.push({
        path: relative(outputRoot, destination).replace(/\\/g, "/"),
        target,
        bytes: stat.size,
        sha256: sha256File(destination),
      });
    }
    publishedTargets.push(target);
    console.log(`[publish-desktop] ${target} -> ${destination}`);
  };

  for (const target of requested) {
    publishOne(target, targetPath(sourceRoot, version, target));
  }
  // Installer targets usually materialize win-unpacked as an intermediate. Keep
  // it available in the root release even when the caller only requested zip.
  if (!publishedTargets.includes("dir")) {
    const unpacked = join(sourceRoot, "win-unpacked");
    if (existsSync(unpacked)) publishOne("dir", unpacked);
  }

  const manifest = {
    schemaVersion: 1,
    product: "dcode",
    version,
    publishedAt: now().toISOString(),
    source: relative(ROOT, sourceRoot).replace(/\\/g, "/"),
    requestedTargets: requested,
    publishedTargets,
    files,
  };
  const manifestPath = join(outputRoot, "manifest.json");
  const temporaryPath = `${manifestPath}.tmp-${process.pid}`;
  writeFileSync(temporaryPath, `${JSON.stringify(manifest, null, 2)}\n`);
  renameSync(temporaryPath, manifestPath);
  console.log(`[publish-desktop] manifest -> ${manifestPath}`);
  return manifest;
}

function parseArgs(argv) {
  let version;
  let source = DEFAULT_SOURCE;
  let output = DEFAULT_OUTPUT;
  const targets = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--version") version = argv[++index];
    else if (arg === "--source") source = argv[++index];
    else if (arg === "--out") output = argv[++index];
    else if (arg === "--target") targets.push(argv[++index]);
    else throw new Error(`unknown argument: ${arg}`);
  }
  return { version, targets: targets.length > 0 ? targets : ["zip", "nsis", "portable"], source, output };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const options = parseArgs(process.argv.slice(2));
    publishDesktopArtifacts(options);
  } catch (error) {
    console.error(`[publish-desktop] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
