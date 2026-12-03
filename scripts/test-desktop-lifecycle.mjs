#!/usr/bin/env node
/**
 * Desktop lifecycle smoke: start the Electron shell with an isolated userData,
 * wait for the local server, quit through the app's own before-quit path, then
 * prove the server port is closed.
 */
import { spawn } from "node:child_process";
import { createConnection } from "node:net";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
const APP = join(WC, "apps", "dcode-desktop");
const ELECTRON = join(WC, "node_modules", "electron", "dist", "electron.exe");
const RUN_DIR = join(ROOT, "workbench", ".work", `desktop-lifecycle-${Date.now()}`);
const LOG = join(RUN_DIR, "logs", "desktop.log");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function canConnect(port) {
  return new Promise((resolve) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    const done = (value) => {
      socket.destroy();
      resolve(value);
    };
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
    setTimeout(() => done(false), 800);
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
  const child = spawn(ELECTRON, [APP, "--no-sandbox", "--disable-gpu", "--auto-quit-ms=6000"], {
    env: {
      ...process.env,
      DCODE_USER_DATA_DIR: RUN_DIR,
      DCODE_DESKTOP_QUIET: "1",
    },
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk.toString()));
  child.stderr.on("data", (chunk) => (output += chunk.toString()));

  const port = await readPort();
  const up = await canConnect(port);
  if (!up) throw new Error(`server port ${port} is not listening`);

  const exitCode = await new Promise((resolve) => child.once("exit", resolve));
  await sleep(1500);
  const still = await canConnect(port);
  if (still) throw new Error(`server port ${port} still listening after quit`);
  if (exitCode !== 0) throw new Error(`desktop exited with code ${exitCode}\n${output}`);

  console.log(`PASS desktop lifecycle: port=${port} exited=0 no-residual`);
  rmSync(RUN_DIR, { recursive: true, force: true });
}

main().catch((error) => {
  console.error(`FAIL desktop lifecycle: ${error?.stack ?? error}`);
  process.exitCode = 1;
});
