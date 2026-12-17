#!/usr/bin/env node
/**
 * Verify the staged desktop server can start without the work copy:
 * spawn `stage/server/entry-http.js` with plain Node, authenticate, fetch
 * server-info + UI index + version.json, then kill the process tree.
 */
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { cpSync, createWriteStream, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { verifyStagedManifest } from "./stage-desktop-resources.mjs";
import { buildDcodeRuntimeEnv } from "../workbench/apps/dcode-desktop/src/dcode-runtime-env.mjs";
import { desktopTestEnv } from "./lib/desktop-test-env.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const APP = join(ROOT, "workbench", ".work", "zcode", "apps", "dcode-desktop");
const STAGE = process.env.DCODE_STAGE_DIR || join(APP, "stage");
// Staging is produced from the build working copy, which may intentionally
// carry a preview version while the source package stays on the release version.
const UI_PKG = join(APP, "..", "dcode-ui", "package.json");
const ARTIFACT_DIR = join(ROOT, "artifacts", "p9");
const RUN_DIR = join(ROOT, "workbench", ".work", `desktop-resource-test-${Date.now()}`);
const TOKEN = "staging-token";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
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

async function waitForExit(child, timeoutMs = 5_000) {
  if (!child || child.exitCode !== null) return;
  await new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.off("exit", finish);
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    child.once("exit", finish);
  });
}

async function removeRunDirWithRetry() {
  let lastError;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      rmSync(RUN_DIR, { recursive: true, force: true });
      return;
    } catch (error) {
      lastError = error;
      if (attempt < 5) await sleep(200);
    }
  }
  throw lastError;
}

async function main() {
  const manifest = verifyStagedManifest(STAGE);
  for (const required of [
    join(STAGE, "server", "entry-http.js"),
    join(STAGE, "server", "zcode.cjs"),
    join(STAGE, "ui", "index.html"),
    join(STAGE, "tools", "runtime-host", "zcode-runtime-host.exe"),
    join(STAGE, "node", "node.exe"),
  ]) {
    if (!existsSync(required)) throw new Error(`缺少 staging 资源：${required}`);
  }
  mkdirSync(ARTIFACT_DIR, { recursive: true });
  mkdirSync(join(RUN_DIR, "data"), { recursive: true });
  mkdirSync(join(RUN_DIR, "workspace"), { recursive: true });
  let child;
  let log;
  try {
    // Copy outside the work copy so parent node_modules cannot mask missing deps.
    const isolated = join(RUN_DIR, "stage");
    cpSync(STAGE, isolated, { recursive: true, dereference: true });
    const logFile = join(ARTIFACT_DIR, "staging-server.log");
    log = createWriteStream(logFile, { flags: "w" });

    const port = await freePort();
    const origin = `http://127.0.0.1:${port}`;
    child = spawn(join(isolated, "node", "node.exe"), [
      join(isolated, "server", "entry-http.js"),
    ], {
      cwd: join(isolated, "server"),
      env: desktopTestEnv({
        ...buildDcodeRuntimeEnv({
          dataDir: join(RUN_DIR, "data"),
          env: process.env,
          realHome: join(RUN_DIR, "data"),
        }).env,
        PORT: String(port),
        ZCODE_SERVER_HOST: "127.0.0.1",
        ZCODE_SERVER_AUTH_TOKEN: TOKEN,
        ZCODE_WEB_STATIC_ROOT: join(isolated, "ui"),
        ZCODE_SERVER_WORKSPACE: join(RUN_DIR, "workspace"),
        ZCODE_RUNTIME_HOST_PATH: join(isolated, "tools", "runtime-host", "zcode-runtime-host.exe"),
      }),
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.pipe(log);
    child.stderr.pipe(log);

    const deadline = Date.now() + 30_000;
    let info;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw new Error(`staging server exited code=${child.exitCode}`);
      try {
        const response = await fetch(`${origin}/api/server-info`, {
          headers: { Authorization: `Bearer ${TOKEN}` },
          cache: "no-store",
        });
        if (response.ok) {
          info = await response.json();
          break;
        }
      } catch {
        /* not ready */
      }
      await sleep(300);
    }
    if (!info) throw new Error(`staging server 未就绪：${logFile}`);

    const index = await fetch(`${origin}/`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
      cache: "no-store",
    }).then((response) => response.text());
    if (!index.includes("dcode") || !index.includes("<div id=\"root\">")) {
      throw new Error("staging UI index.html 内容异常");
    }
    const version = await fetch(`${origin}/version.json`, { cache: "no-store" }).then((response) =>
      response.json(),
    );
    const uiVersion = JSON.parse(readFileSync(UI_PKG, "utf8")).version;
    if (version?.version !== uiVersion || manifest.ui !== uiVersion) {
      throw new Error(`staging UI version mismatch: served=${version?.version} manifest=${manifest.ui} source=${uiVersion}`);
    }

    const nativeCheck = spawnSync(join(isolated, "node", "node.exe"), [
      "-e",
      "for (const name of ['node-pty','ssh2','@napi-rs/keyring']) require(name); console.log('native ok')",
    ], {
      cwd: join(isolated, "server"),
      env: process.env,
      windowsHide: true,
      encoding: "utf8",
    });
    if (nativeCheck.status !== 0) {
      throw new Error(`staging native require failed: ${nativeCheck.stderr || nativeCheck.stdout}`);
    }

    killTree(child);
    await sleep(1000);
    console.log(
      `PASS desktop staging server: core=${info.version ?? "?"} ui=${version.version} port=${port} tree=${manifest.treeHash.slice(0, 12)} native=ok`,
    );
  } finally {
    killTree(child);
    await waitForExit(child);
    if (log) log.end();
    await removeRunDirWithRetry();
  }
}

main().catch((error) => {
  console.error(`FAIL desktop staging server: ${error?.stack ?? error}`);
  process.exitCode = 1;
});
