#!/usr/bin/env node
/**
 * Auditable reuse for the expensive ZCode Server/CLI desktop runtime build.
 *
 * A release build may reuse dist only when the complete runtime source tree,
 * core patch set, lockfile and toolchain still match the successful build
 * stamp. UI-only changes therefore do not trigger a Server/CLI rebuild, while
 * core or dependency changes invalidate the cache automatically.
 *
 * Scope is dcode's actual runtime dependency closure plus all staged official
 * plugin and bundled-skill source assets (ADR-016). Upstream packages/ui,
 * packages/web and packages/desktop/{src,test} are never built into dcode.
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");

export const SKIP_DIRECTORIES = new Set([
  ".git",
  ".turbo",
  "bundled-agents",
  "coverage",
  "dist",
  "node_modules",
  "release",
  "stage",
]);

export const RUNTIME_ROOTS = [
  "apps/zcode-cli",
  "packages/client",
  "packages/formal-proof",
  "packages/model-option-map",
  "packages/provider",
  "packages/provider-node",
  "packages/rpc",
  "packages/server",
  "packages/services",
  "packages/session-control",
  "packages/shared",
  "packages/zcode-cua",
  "packages/bundled-skills",
  "packages/desktop/scripts",
  "packages/desktop/package.json",
  "scripts",
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "mise.toml",
  ".nvmrc",
  ".npmrc",
  "tsconfig.json",
  "turbo.json",
  ".dcode-source.json",
];

function walkTree(absolutePath, logicalPath, visit) {
  if (!existsSync(absolutePath)) return;
  const stat = lstatSync(absolutePath);
  if (stat.isSymbolicLink()) return;
  if (stat.isDirectory()) {
    if (SKIP_DIRECTORIES.has(absolutePath.split(/[\\/]/).at(-1))) return;
    for (const entry of readdirSync(absolutePath).sort()) {
      walkTree(join(absolutePath, entry), `${logicalPath}/${entry}`, visit);
    }
    return;
  }
  if (!stat.isFile() || absolutePath.endsWith(".tsbuildinfo")) return;
  visit(absolutePath, logicalPath, stat);
}

/** Single traversal shared by stat token and content fingerprint (exact parity). */
export function walkRuntimeInputs({ root = ROOT, wc = WC } = {}, visit) {
  for (const runtimeRoot of RUNTIME_ROOTS) {
    walkTree(join(wc, runtimeRoot), `zcode/${runtimeRoot}`, visit);
  }
  walkTree(join(root, "workbench", "patches"), "workbench/patches", visit);
}

/**
 * Stat-only token over EVERY non-skipped file (including .md Skill and .sh asset
 * files, not just code extensions). Token equality implies same stat metadata;
 * verification runners recompute content hashes whenever token changes.
 */
export function computeRuntimeSourceToken({ root = ROOT, wc = WC } = {}) {
  const hash = createHash("sha256");
  walkRuntimeInputs({ root, wc }, (_absolutePath, logicalPath, stat) => {
    hash.update(JSON.stringify([logicalPath, stat.mode, stat.size, stat.mtimeMs, stat.ctimeMs]));
    hash.update("\0");
  });
  return hash.digest("hex");
}

function hashFile(hash, absolutePath, logicalPath) {
  hash.update(logicalPath.replaceAll("\\", "/"));
  hash.update("\0");
  hash.update(readFileSync(absolutePath));
  hash.update("\0");
}

export function requiredOutputs(wc) {
  const bundled = join(
    wc,
    "packages",
    "desktop",
    "bundled-agents",
    `${process.platform}-${process.arch}`,
    "glm",
  );
  return [
    join(wc, "packages", "server", "dist", "entry-http.js"),
    join(wc, "apps", "zcode-cli", "packages", "cli", "dist", "zcode.cjs"),
    join(bundled, "zcode.cjs"),
    join(bundled, "packages", "bundled-skills", "skills", "dynamic-workflows", "SKILL.md"),
    join(bundled, "packages", "zcode-guide-plugin", ".zcode-plugin", "plugin.json"),
    join(bundled, "packages", "node-repl-host", "dist", "mcp", "server.js"),
    join(bundled, "packages", "browser-use-plugin", "scripts", "browser-client.mjs"),
  ];
}

export function computeRuntimeFingerprint({ root = ROOT, wc = WC } = {}) {
  const hash = createHash("sha256");
  hash.update(`node=${process.version}\nplatform=${process.platform}\narch=${process.arch}\n`);
  walkRuntimeInputs({ root, wc }, (absolutePath, logicalPath) => hashFile(hash, absolutePath, logicalPath));
  return hash.digest("hex");
}

function outputRecord(wc, output) {
  return {
    path: relative(wc, output).replaceAll("\\", "/"),
    bytes: statSync(output).size,
    sha256: createHash("sha256").update(readFileSync(output)).digest("hex"),
  };
}

export function isRuntimeBuildCurrent({ root = ROOT, wc = WC } = {}) {
  const stampPath = join(wc, ".dcode-runtime-build.json");
  if (!existsSync(stampPath)) return false;
  try {
    const stamp = JSON.parse(readFileSync(stampPath, "utf8"));
    if (stamp.schemaVersion !== 1 || stamp.fingerprint !== computeRuntimeFingerprint({ root, wc })) {
      return false;
    }
    const outputs = requiredOutputs(wc);
    if (!Array.isArray(stamp.outputs) || stamp.outputs.length !== outputs.length) return false;
    return outputs.every((output, index) => {
      const record = outputRecord(wc, output);
      const expected = stamp.outputs[index];
      return expected?.path === record.path && expected.bytes === record.bytes && expected.sha256 === record.sha256;
    });
  } catch {
    return false;
  }
}

export function writeRuntimeBuildStamp({ root = ROOT, wc = WC } = {}) {
  const missing = requiredOutputs(wc).filter((output) => !existsSync(output));
  if (missing.length > 0) throw new Error(`runtime build outputs missing: ${missing.join(", ")}`);
  const stampPath = join(wc, ".dcode-runtime-build.json");
  const stamp = {
    schemaVersion: 1,
    fingerprint: computeRuntimeFingerprint({ root, wc }),
    builtAt: new Date().toISOString(),
    nodeVersion: process.version,
    platform: process.platform,
    arch: process.arch,
    outputs: requiredOutputs(wc).map((output) => outputRecord(wc, output)),
  };
  mkdirSync(dirname(stampPath), { recursive: true });
  const temporaryPath = `${stampPath}.tmp-${process.pid}`;
  writeFileSync(temporaryPath, `${JSON.stringify(stamp, null, 2)}\n`);
  renameSync(temporaryPath, stampPath);
  return stamp;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const command = process.argv[2];
    if (command === "check") {
      const current = isRuntimeBuildCurrent();
      console.log(JSON.stringify({ current, fingerprint: computeRuntimeFingerprint() }));
      process.exitCode = current ? 0 : 1;
    } else if (command === "stamp") {
      const stamp = writeRuntimeBuildStamp();
      console.log(JSON.stringify({ stamped: true, fingerprint: stamp.fingerprint }));
    } else {
      console.error("usage: node scripts/runtime-build-cache.mjs [check|stamp]");
      process.exitCode = 2;
    }
  } catch (error) {
    console.error(`[runtime-build-cache] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
