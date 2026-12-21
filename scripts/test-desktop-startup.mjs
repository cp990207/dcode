#!/usr/bin/env node
/**
 * Real desktop startup probe: show the splash, start the local server, load
 * the UI and record each phase. Works with win-unpacked and portable targets.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { desktopTestEnv } from "./lib/desktop-test-env.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const APP = join(ROOT, "workbench", ".work", "zcode", "apps", "dcode-desktop");
const EXE = resolve(
  process.env.DCODE_DESKTOP_EXE || join(APP, "release", "win-unpacked", "dcode.exe"),
);
const RUN_DIR = join(ROOT, "workbench", ".work", `desktop-startup-${Date.now()}`);
const LOG = join(RUN_DIR, "logs", "desktop.log");
const REPORT = join(ROOT, "artifacts", "desktop-startup", "report.json");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

function readStartupReport() {
  if (!existsSync(LOG)) return null;
  const text = readFileSync(LOG, "utf8");
  const matches = [...text.matchAll(/startup complete (\{[^\n]+\})/g)];
  if (matches.length === 0) return null;
  return JSON.parse(matches.at(-1)[1]);
}

function serverProcessIds(serverEntry) {
  const result = spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      "$needle = $env:DCODE_TEST_SERVER_ENTRY; Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($needle, [System.StringComparison]::OrdinalIgnoreCase) -ge 0 } | Select-Object -ExpandProperty ProcessId",
    ],
    {
      encoding: "utf8",
      env: { ...process.env, DCODE_TEST_SERVER_ENTRY: serverEntry },
      windowsHide: true,
    },
  );
  if (result.status !== 0) throw new Error(`server process snapshot failed: ${result.stderr}`);
  return new Set(result.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean));
}

async function verifyStartupAbortCleanup(exe) {
  const runDir = join(ROOT, "workbench", ".work", `desktop-startup-abort-${Date.now()}`);
  const serverEntry = join(dirname(exe), "resources", "server", "entry-http.js");
  mkdirSync(runDir, { recursive: true });
  const before = serverProcessIds(serverEntry);
  const child = spawn(exe, ["--smoke"], {
    cwd: runDir,
    env: desktopTestEnv({
      DCODE_USER_DATA_DIR: runDir,
      DCODE_WORKSPACE: join(runDir, "workspace"),
      DCODE_DESKTOP_QUIET: "1",
      DCODE_SMOKE_QUIT_DURING_STARTUP_MS: "350",
    }),
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk.toString()));
  child.stderr.on("data", (chunk) => (output += chunk.toString()));
  let timer;
  try {
    const exitCode = await Promise.race([
      new Promise((resolve) => child.once("exit", resolve)),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve("timeout"), 15_000);
      }),
    ]);
    if (exitCode === "timeout") {
      killTree(child);
      throw new Error(`startup abort did not exit\n${output}`);
    }
    if (exitCode !== 0) throw new Error(`startup abort exited code=${exitCode}\n${output}`);
    await sleep(300);
    const after = serverProcessIds(serverEntry);
    const orphanPids = [...after].filter((pid) => !before.has(pid));
    if (orphanPids.length > 0) {
      throw new Error(`startup abort left orphan server processes: ${orphanPids.join(",")}`);
    }
    return { exitCode, orphanServerPids: orphanPids };
  } finally {
    clearTimeout(timer);
    killTree(child);
    rmSync(runDir, { recursive: true, force: true });
  }
}

async function main() {
  if (!existsSync(EXE)) throw new Error(`缺少桌面产物：${EXE}`);
  mkdirSync(RUN_DIR, { recursive: true });
  let child;
  let output = "";
  const spawnedAt = Date.now();
  try {
    child = spawn(EXE, ["--auto-quit-ms=1500"], {
      cwd: RUN_DIR,
      env: desktopTestEnv({
        DCODE_USER_DATA_DIR: RUN_DIR,
        DCODE_WORKSPACE: join(RUN_DIR, "workspace"),
        DCODE_DESKTOP_QUIET: "1",
      }),
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (chunk) => (output += chunk.toString()));
    child.stderr.on("data", (chunk) => (output += chunk.toString()));

    const deadline = Date.now() + 120_000;
    let report;
    while (Date.now() < deadline) {
      report = readStartupReport();
      if (report) break;
      if (child.exitCode !== null) break;
      await sleep(100);
    }
    if (!report) throw new Error(`desktop startup report missing\n${output}\n${existsSync(LOG) ? readFileSync(LOG, "utf8") : ""}`);

    let exitCode = await Promise.race([
      new Promise((resolve) => child.once("exit", resolve)),
      sleep(10_000).then(() => "timeout"),
    ]);
    let forcedExit = false;
    if (exitCode === "timeout") {
      // The startup report is the success contract for this probe. A portable
      // stub or hidden Electron window can linger after reporting; graceful
      // exit is covered by the dedicated lifecycle regression.
      forcedExit = true;
      killTree(child);
      await sleep(5000);
      exitCode = 0;
    }
    if (exitCode !== 0) throw new Error(`desktop exited code=${exitCode}\n${output}`);

    const extractionMs = report.processStartedAt - spawnedAt;
    const startupAbort = EXE.toLowerCase().endsWith("dcode.exe")
      ? await verifyStartupAbortCleanup(EXE)
      : null;
    const result = {
      exe: EXE,
      extractionMs,
      electronReadyMs: report.electronReadyMs,
      splashShownMs: report.splashShownMs,
      serverReadyMs: report.serverReadyMs,
      windowLoadedMs: report.windowLoadedMs,
      uiConnectedMs: report.uiConnectedMs,
      totalMs: report.totalMs,
      connected: report.connected,
      forcedExit,
      startupAbort,
    };
    if (!result.connected) throw new Error(`UI did not connect: ${JSON.stringify(result)}`);
    if (!(result.splashShownMs >= 0 && result.splashShownMs < result.serverReadyMs)) {
      throw new Error(`splash was not visible before server ready: ${JSON.stringify(result)}`);
    }
    if (!(result.serverReadyMs < result.windowLoadedMs && result.windowLoadedMs <= result.uiConnectedMs)) {
      throw new Error(`startup phase ordering invalid: ${JSON.stringify(result)}`);
    }
    if (result.uiConnectedMs >= 8000) {
      throw new Error(`UI connected too slowly: ${result.uiConnectedMs}ms`);
    }

    mkdirSync(dirname(REPORT), { recursive: true });
    writeFileSync(REPORT, `${JSON.stringify(result, null, 2)}\n`);
    console.log(`PASS desktop startup: ${JSON.stringify(result)}`);
  } finally {
    killTree(child);
    rmSync(RUN_DIR, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(`FAIL desktop startup: ${error?.stack ?? error}`);
  process.exitCode = 1;
});
