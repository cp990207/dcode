#!/usr/bin/env node
/**
 * Preserve one real NSIS portable extraction for desktop smoke tests.
 *
 * The portable stub remains the source of truth for the first launch and its
 * extraction timing. Once that launch has produced a complete payload, the
 * payload is copied out of NSIS's temporary directory before the stub exits.
 * Later functional smoke runs use the preserved dcode.exe directly.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { desktopTestEnv } from "./desktop-test-env.mjs";

const SCHEMA_VERSION = 1;
const STUB_AUTO_QUIT_MS = 0;
const STARTUP_TIMEOUT_MS = 120_000;
const REQUIRED_PAYLOAD_FILES = [
  "dcode.exe",
  "resources/app.asar",
  "resources/manifest.json",
  "resources/server/entry-http.js",
];

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

function sha256File(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function isFileWithoutLink(path) {
  try {
    const stat = lstatSync(path);
    return stat.isFile() && !stat.isSymbolicLink();
  } catch {
    return false;
  }
}

function assertInside(root, candidate, label) {
  const absoluteRoot = resolve(root);
  const absoluteCandidate = resolve(candidate);
  const rel = relative(absoluteRoot, absoluteCandidate);
  if (rel === "" || (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))) {
    return absoluteCandidate;
  }
  throw new Error(`${label} path escaped managed directory: ${candidate}`);
}

export function isPortableExecutable(path) {
  return /(?:^|-)portable\.exe$/i.test(basename(path));
}

export function portableWorkRoot({ tempRoot = tmpdir() } = {}) {
  return join(resolve(tempRoot), "workbench", ".work");
}

export function portableCacheRoot(options = {}) {
  return join(portableWorkRoot(options), "portable-cache");
}

export function computePortableIdentity({
  portablePath,
  version,
  platform = process.platform,
  arch = process.arch,
}) {
  if (!isFileWithoutLink(portablePath)) {
    throw new Error(`portable executable missing or unsafe: ${portablePath}`);
  }
  if (typeof version !== "string" || version.length === 0) {
    throw new Error("portable cache version is required");
  }
  const portableSha256 = sha256File(portablePath);
  const key = `${portableSha256}-${encodeURIComponent(version)}-${platform}-${arch}`;
  return {
    key,
    portableSha256,
    portableBytes: statSync(portablePath).size,
    portableName: basename(portablePath),
    version,
    platform,
    arch,
  };
}

function fingerprintTree(root) {
  const hash = createHash("sha256");
  let files = 0;
  let bytes = 0;

  function visit(directory, logicalDirectory) {
    const entries = readdirSync(directory).sort();
    for (const entry of entries) {
      const absolutePath = join(directory, entry);
      const logicalPath = `${logicalDirectory}/${entry}`;
      const stat = lstatSync(absolutePath);
      if (stat.isSymbolicLink()) {
        throw new Error(`portable cache payload contains a symbolic link: ${logicalPath}`);
      }
      if (stat.isDirectory()) {
        visit(absolutePath, logicalPath);
        continue;
      }
      if (!stat.isFile()) {
        throw new Error(`portable cache payload contains a non-file: ${logicalPath}`);
      }
      const content = readFileSync(absolutePath);
      files += 1;
      bytes += content.length;
      hash.update(`${logicalPath}\0${content.length}\0`);
      hash.update(content);
      hash.update("\0");
    }
  }

  visit(root, "");
  return { files, bytes, sha256: hash.digest("hex") };
}

function validatePayloadRoot(root) {
  for (const relativePath of REQUIRED_PAYLOAD_FILES) {
    if (!isFileWithoutLink(join(root, relativePath))) {
      throw new Error(`portable extraction is incomplete: ${relativePath}`);
    }
  }
}

function cachePaths({ cacheRoot, key, tempRoot }) {
  const root = resolve(cacheRoot ?? portableCacheRoot({ tempRoot }));
  return {
    root,
    directory: join(root, key),
    stampPath: join(root, key, "cache.json"),
    payloadPath: join(root, key, "payload"),
  };
}

export function inspectPortableCache(options) {
  try {
    const identity = computePortableIdentity(options);
    const paths = cachePaths({ cacheRoot: options.cacheRoot, key: identity.key, tempRoot: options.tempRoot });
    if (!existsSync(paths.stampPath)) return { hit: false, reason: "missing", identity, ...paths };
    const stamp = JSON.parse(readFileSync(paths.stampPath, "utf8"));
    if (stamp.schemaVersion !== SCHEMA_VERSION || stamp.key !== identity.key) {
      return { hit: false, reason: "stamp-mismatch", identity, ...paths };
    }
    if (
      stamp.portableSha256 !== identity.portableSha256 ||
      stamp.portableBytes !== identity.portableBytes ||
      stamp.version !== identity.version ||
      stamp.platform !== identity.platform ||
      stamp.arch !== identity.arch
    ) {
      return { hit: false, reason: "identity-mismatch", identity, ...paths };
    }
    if (typeof stamp.payload !== "string" || stamp.payload.length === 0 || isAbsolute(stamp.payload)) {
      return { hit: false, reason: "unsafe-payload-path", identity, ...paths };
    }
    const payloadPath = assertInside(paths.directory, join(paths.directory, stamp.payload), "payload");
    const exe = assertInside(payloadPath, join(payloadPath, "dcode.exe"), "dcode.exe");
    validatePayloadRoot(payloadPath);
    const tree = fingerprintTree(payloadPath);
    if (
      !stamp.tree ||
      stamp.tree.files !== tree.files ||
      stamp.tree.bytes !== tree.bytes ||
      stamp.tree.sha256 !== tree.sha256
    ) {
      return { hit: false, reason: "tree-integrity-mismatch", identity, ...paths, exe };
    }
    return {
      hit: true,
      reason: "hit",
      identity,
      ...paths,
      payloadPath,
      exe,
      treeSha256: tree.sha256,
      treeFiles: tree.files,
      treeBytes: tree.bytes,
      builtAt: stamp.builtAt,
    };
  } catch (error) {
    return {
      hit: false,
      reason: error instanceof Error ? error.message : String(error),
    };
  }
}

function prunePortableCaches(cacheRoot, currentKey) {
  for (const entry of readdirSync(cacheRoot)) {
    if (entry === currentKey) continue;
    const candidate = join(cacheRoot, entry);
    let stat;
    try {
      stat = lstatSync(candidate);
    } catch {
      continue;
    }
    if (!stat.isDirectory() || stat.isSymbolicLink()) continue;
    if (!existsSync(join(candidate, "cache.json"))) continue;
    removeManagedTree(candidate);
  }
}

export function publishPortableCache({ sourceDir, ...options }) {
  const identity = computePortableIdentity(options);
  const paths = cachePaths({ cacheRoot: options.cacheRoot, key: identity.key, tempRoot: options.tempRoot });
  validatePayloadRoot(sourceDir);
  mkdirSync(paths.root, { recursive: true });
  const staging = mkdtempSync(join(paths.root, `.${identity.key}.staging-`));
  try {
    const payloadPath = join(staging, "payload");
    cpSync(sourceDir, payloadPath, { recursive: true, dereference: false });
    validatePayloadRoot(payloadPath);
    const tree = fingerprintTree(payloadPath);
    const stamp = {
      schemaVersion: SCHEMA_VERSION,
      key: identity.key,
      portableSha256: identity.portableSha256,
      portableBytes: identity.portableBytes,
      portableName: identity.portableName,
      version: identity.version,
      platform: identity.platform,
      arch: identity.arch,
      payload: "payload",
      tree,
      builtAt: new Date().toISOString(),
    };
    writeFileSync(join(staging, "cache.json"), `${JSON.stringify(stamp, null, 2)}\n`);
    removeManagedTree(paths.directory);
    renameSync(staging, paths.directory);
    prunePortableCaches(paths.root, identity.key);
    return {
      cacheHit: false,
      stub: true,
      identity,
      ...paths,
      exe: join(paths.payloadPath, "dcode.exe"),
      treeSha256: tree.sha256,
      treeFiles: tree.files,
      treeBytes: tree.bytes,
    };
  } finally {
    removeManagedTree(staging);
  }
}

function scanForExtractedDesktop(root) {
  if (!existsSync(root)) return null;
  function visit(directory) {
    let entries;
    try {
      entries = readdirSync(directory).sort();
    } catch {
      return null;
    }
    for (const entry of entries) {
      const candidate = join(directory, entry);
      let stat;
      try {
        stat = lstatSync(candidate);
      } catch {
        continue;
      }
      if (stat.isSymbolicLink()) continue;
      if (stat.isDirectory()) {
        const nested = visit(candidate);
        if (nested) return nested;
      } else if (entry.toLowerCase() === "dcode.exe") {
        try {
          validatePayloadRoot(dirname(candidate));
          return candidate;
        } catch {
          // NSIS may still be writing the remaining resources; retry on poll.
        }
      }
    }
    return null;
  }
  return visit(resolve(root));
}

export async function findExtractedDesktopExe({
  root,
  timeoutMs = 30_000,
  pollIntervalMs = 100,
}) {
  const deadline = Date.now() + timeoutMs;
  let found = scanForExtractedDesktop(root);
  while (!found && Date.now() < deadline) {
    await sleep(pollIntervalMs);
    found = scanForExtractedDesktop(root);
  }
  if (!found) throw new Error(`portable stub did not produce extracted dcode.exe under ${root}`);
  return assertInside(root, found, "extracted dcode.exe");
}

function readStartupReport(runDir) {
  const logPath = join(runDir, "logs", "desktop.log");
  if (!existsSync(logPath)) return null;
  const matches = [...readFileSync(logPath, "utf8").matchAll(/startup complete (\{[^\n]+\})/g)];
  return matches.length > 0 ? JSON.parse(matches.at(-1)[1]) : null;
}

function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
      windowsHide: true,
      stdio: "ignore",
    });
  } else {
    child.kill("SIGTERM");
  }
}

function removeManagedTree(root) {
  function remove(path) {
    let stat;
    try {
      stat = lstatSync(path);
    } catch (error) {
      if (error?.code === "ENOENT") return;
      throw error;
    }
    if (stat.isSymbolicLink()) {
      rmSync(path, { force: true, maxRetries: 20, retryDelay: 250 });
      return;
    }
    if (stat.isDirectory()) {
      for (const entry of readdirSync(path)) remove(join(path, entry));
      rmdirSync(path, { maxRetries: 20, retryDelay: 250 });
      return;
    }
    rmSync(path, { force: true, maxRetries: 20, retryDelay: 250 });
  }
  remove(resolve(root));
}

async function waitForChildExit(exitPromise, timeoutMs) {
  let timer;
  try {
    await Promise.race([
      exitPromise,
      new Promise((resolveExit) => {
        timer = setTimeout(resolveExit, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function warmPortableCache({
  spawnProcess = spawn,
  killProcess = killTree,
  startupTimeoutMs = STARTUP_TIMEOUT_MS,
  ...options
}) {
  const cached = inspectPortableCache(options);
  if (cached.hit) return { ...cached, cacheHit: true, stub: false };

  const workRoot = portableWorkRoot({ tempRoot: options.tempRoot });
  mkdirSync(workRoot, { recursive: true });
  const runDir = mkdtempSync(join(workRoot, "portable-stub-"));
  const extractionDir = join(runDir, "extraction");
  const privateHome = join(runDir, "home");
  mkdirSync(extractionDir, { recursive: true });
  mkdirSync(privateHome, { recursive: true });
  const spawnedAt = Date.now();
  let child;
  let exitPromise;
  let output = "";
  let spawnError;
  try {
    child = spawnProcess(options.portablePath, [`--auto-quit-ms=${STUB_AUTO_QUIT_MS}`], {
      cwd: runDir,
      env: desktopTestEnv({
        DCODE_USER_DATA_DIR: runDir,
        DCODE_WORKSPACE: join(runDir, "workspace"),
        DCODE_DESKTOP_QUIET: "1",
        HOME: privateHome,
        USERPROFILE: privateHome,
        TMP: extractionDir,
        TEMP: extractionDir,
      }),
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    exitPromise = new Promise((resolveExit) => child.once("exit", resolveExit));
    child.stdout?.on("data", (chunk) => (output += chunk.toString()));
    child.stderr?.on("data", (chunk) => (output += chunk.toString()));
    child.once("error", (error) => (spawnError = error));

    const deadline = Date.now() + startupTimeoutMs;
    let report;
    while (Date.now() < deadline) {
      report = readStartupReport(runDir);
      if (report) break;
      if (spawnError) throw spawnError;
      if (child.exitCode !== null) {
        throw new Error(`portable stub exited before startup report (code=${child.exitCode})\n${output}`);
      }
      await sleep(options.pollIntervalMs ?? 100);
    }
    if (!report) throw new Error(`portable startup report missing\n${output}`);
    if (report.connected !== true) {
      throw new Error(`portable stub did not connect: ${JSON.stringify(report)}\n${output}`);
    }

    const extractedExe = await findExtractedDesktopExe({
      root: extractionDir,
      timeoutMs: options.extractionTimeoutMs,
      pollIntervalMs: options.pollIntervalMs,
    });
    const published = publishPortableCache({ ...options, sourceDir: dirname(extractedExe) });
    return {
      ...published,
      extractionMs: report.processStartedAt - spawnedAt,
    };
  } finally {
    if (child) {
      killProcess(child);
      await waitForChildExit(exitPromise, 5_000);
    }
    removeManagedTree(runDir);
  }
}
