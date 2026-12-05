#!/usr/bin/env node
/**
 * Desktop lifecycle smoke: start the Electron shell with an isolated userData,
 * wait for the local server, quit through the app's own before-quit path, then
 * prove the server port is closed.
 */
import { spawn, spawnSync } from "node:child_process";
import { createConnection } from "node:net";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { desktopTestEnv } from "./lib/desktop-test-env.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
const APP = join(WC, "apps", "dcode-desktop");
const requireFromApp = createRequire(pathToFileURL(join(APP, "package.json")));
const ELECTRON = join(dirname(requireFromApp.resolve("electron/package.json")), "dist", "electron.exe");
const RUN_DIR = join(ROOT, "workbench", ".work", `desktop-lifecycle-${Date.now()}`);
const LOG = join(RUN_DIR, "logs", "desktop.log");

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

function canConnect(port) {
  return new Promise((resolve) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    let timer;
    const done = (value) => {
      clearTimeout(timer);
      socket.destroy();
      resolve(value);
    };
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
    timer = setTimeout(() => done(false), 800);
  });
}

async function readPort() {
  const deadline = Date.now() + 40_000;
  while (Date.now() < deadline) {
    if (existsSync(LOG)) {
      const text = readFileSync(LOG, "utf8");
      const match = text.match(/server ready \{"port":(\d+)/);
      if (match) return Number(match[1]);
      if (text.includes("startup failed")) throw new Error(`desktop startup failed\n${text}`);
    }
    await sleep(300);
  }
  throw new Error(`desktop log did not report a server port: ${LOG}`);
}

async function main() {
  mkdirSync(RUN_DIR, { recursive: true });
  let child;
  let output = "";
  try {
    child = spawn(ELECTRON, [APP, "--no-sandbox", "--disable-gpu", "--auto-quit-ms=6000"], {
      env: desktopTestEnv({
        DCODE_USER_DATA_DIR: RUN_DIR,
        DCODE_DESKTOP_QUIET: "1",
      }),
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (chunk) => (output += chunk.toString()));
    child.stderr.on("data", (chunk) => (output += chunk.toString()));

    const port = await readPort();
    const up = await canConnect(port);
    if (!up) throw new Error(`server port ${port} is not listening`);

    const exitCode = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`desktop exit timed out\n${output}`)), 20_000);
      child.once("exit", (code) => {
        clearTimeout(timer);
        resolve(code);
      });
    });
    await sleep(1500);
    const still = await canConnect(port);
    if (still) throw new Error(`server port ${port} still listening after quit`);
    if (exitCode !== 0) throw new Error(`desktop exited with code ${exitCode}\n${output}`);

    console.log(`PASS desktop lifecycle: port=${port} exited=0 no-residual`);
  } finally {
    killTree(child);
    rmSync(RUN_DIR, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(`FAIL desktop lifecycle: ${error?.stack ?? error}`);
  process.exitCode = 1;
});
