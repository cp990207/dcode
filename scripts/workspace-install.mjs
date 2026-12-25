#!/usr/bin/env node
/**
 * Skip redundant `pnpm install --frozen-lockfile` runs when lockfile, package
 * manifests and the current node_modules state are unchanged (ADR-016).
 *
 * Stamp lives inside node_modules/ so deleting node_modules automatically
 * invalidates it, and core-boundary checks never see it.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseCommand, repositoryEnvironment, resolveCommand } from "./lib/verification-command.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const STAMP_RELATIVE = join("node_modules", ".dcode-frozen-install.json");
const INPUT_FILES = [
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "package.json",
  ".npmrc",
  "apps/dcode-ui/package.json",
  "apps/dcode-desktop/package.json",
  "node_modules/.modules.yaml",
];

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

export function computeInstallFingerprint({ wc, nodeVersion = process.version } = {}) {
  const hash = createHash("sha256");
  const pkg = JSON.parse(readFileSync(join(wc, "package.json"), "utf8"));
  hash.update(`node=${nodeVersion}\npackageManager=${pkg.packageManager ?? "unknown"}\nplatform=${process.platform}-${process.arch}\n`);
  for (const relative of INPUT_FILES) {
    const file = join(wc, ...relative.split("/"));
    if (!existsSync(file)) {
      if (relative === ".npmrc") continue;
      return null; // node_modules/.modules.yaml missing -> never current
    }
    hash.update(`${relative}\0${sha256(readFileSync(file))}\0`);
  }
  return hash.digest("hex");
}

export function isFrozenInstallCurrent({ wc, nodeVersion = process.version } = {}) {
  const stampPath = join(wc, STAMP_RELATIVE);
  if (!existsSync(stampPath) || !existsSync(join(wc, "node_modules", ".pnpm"))) return false;
  const fingerprint = computeInstallFingerprint({ wc, nodeVersion });
  if (!fingerprint) return false;
  try {
    const stamp = JSON.parse(readFileSync(stampPath, "utf8"));
    return stamp.schemaVersion === 1 && stamp.fingerprint === fingerprint;
  } catch {
    return false;
  }
}

export function ensureFrozenInstall({ wc, root = ROOT, force = false } = {}) {
  wc = resolve(wc);
  if (!force && isFrozenInstallCurrent({ wc })) {
    console.log("[workspace-install] frozen install cache hit (lockfile & manifests unchanged)");
    return { installed: false, reason: "cache-hit" };
  }

  const parsed = parseCommand("pnpm install --frozen-lockfile");
  const { environment } = repositoryEnvironment({ root, environment: process.env, platform: process.platform });
  const env = { ...environment, HUSKY: "0", CI: "1" };
  const invocation = resolveCommand(parsed, { environment: env, platform: process.platform, root });
  console.log(`[workspace-install] ${invocation.executable} ${invocation.args.join(" ")} (cwd=${wc})`);
  const result = spawnSync(invocation.executable, invocation.args, {
    cwd: wc,
    env,
    stdio: "inherit",
    shell: false,
    windowsHide: true,
  });
  if (result.status !== 0 || result.error) {
    throw new Error(`pnpm install --frozen-lockfile failed (exit=${result.status ?? "spawn-error"})`);
  }

  const fingerprint = computeInstallFingerprint({ wc });
  if (!fingerprint) throw new Error("pnpm install succeeded but node_modules/.modules.yaml is missing");
  const stampPath = join(wc, STAMP_RELATIVE);
  mkdirSync(dirname(stampPath), { recursive: true });
  const temporary = `${stampPath}.tmp-${process.pid}`;
  writeFileSync(temporary, `${JSON.stringify({ schemaVersion: 1, fingerprint, installedAt: new Date().toISOString() }, null, 2)}\n`);
  renameSyncWithRetry(temporary, stampPath);
  return { installed: true, fingerprint };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const argv = process.argv.slice(2);
    const command = argv[0];
    let wc = join(ROOT, "workbench", ".work", "zcode");
    let force = false;
    for (let index = 1; index < argv.length; index += 1) {
      if (argv[index] === "--work") wc = resolve(argv[++index]);
      else if (argv[index] === "--force") force = true;
      else if (argv[index] === "--help" || argv[index] === "-h") {
        console.log("usage: node scripts/workspace-install.mjs ensure [--work DIR] [--force]");
        process.exit(0);
      } else throw new Error(`unknown argument: ${argv[index]}`);
    }
    if (command !== "ensure") {
      console.error("usage: node scripts/workspace-install.mjs ensure [--work DIR] [--force]");
      process.exitCode = 2;
    } else {
      ensureFrozenInstall({ wc, force });
    }
  } catch (error) {
    console.error(`[workspace-install] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
