#!/usr/bin/env node
/** Focused A08 acceptance: no-project, non-Git workspace, and no-model startup. */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildDcodeRuntimeEnv } from "../workbench/apps/dcode-desktop/src/dcode-runtime-env.mjs";
import { desktopTestEnv } from "./lib/desktop-test-env.mjs";
import { launchE2EBrowser } from "./lib/launch-browser.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
const DIST = join(WC, "apps", "dcode-ui", "dist");
const ARTIFACT_DIR = join(ROOT, "artifacts", "phase26-ui-redesign");
const LOG_PATH = join(ARTIFACT_DIR, "e2e-a08.log");
const logs = [];
const log = (line) => {
  const text = `[${new Date().toISOString()}] ${line}`;
  logs.push(text);
  console.log(text);
};

async function freePort() {
  const { createServer: create } = await import("node:net");
  return new Promise((resolvePort, reject) => {
    const server = create();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close((error) => (error ? reject(error) : resolvePort(port)));
    });
  });
}

async function waitForHttp(url, timeoutMs = 30000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (response.ok) return;
    } catch {
      /* not ready */
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 250));
  }
  throw new Error(`server not ready: ${url}`);
}

function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
  } else {
    child.kill("SIGTERM");
  }
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
};

async function startStaticNoProjectServer(port) {
  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);
    if (url.pathname === "/api/server-info") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ workspaces: [] }));
      return;
    }
    const relative = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
    const file = resolve(DIST, relative);
    if (!file.startsWith(`${resolve(DIST)}${process.platform === "win32" ? "\\" : "/"}`) || !existsSync(file)) {
      response.writeHead(404);
      response.end("not found");
      return;
    }
    response.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
    response.end(await readFile(file));
  });
  await new Promise((resolveListen) => server.listen(port, "127.0.0.1", resolveListen));
  return server;
}

async function run() {
  if (!existsSync(join(DIST, "index.html"))) throw new Error("UI dist missing");
  await mkdir(ARTIFACT_DIR, { recursive: true });
  const requireWc = createRequire(pathToFileURL(join(WC, "package.json")));
  const { chromium } = requireWc("playwright-core");
  const browser = await launchE2EBrowser({ chromium, log });
  let staticServer;
  let server;
  let runDir;
  try {
    const staticPort = await freePort();
    staticServer = await startStaticNoProjectServer(staticPort);
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.goto(`http://127.0.0.1:${staticPort}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".home-view", { timeout: 15000 });
    const noProjectTitle = await page.locator(".home-title").innerText();
    if (!noProjectTitle.includes("今天想做点什么？")) throw new Error(`no-project title mismatch: ${noProjectTitle}`);
    if (!(await page.getByRole("button", { name: "打开文件夹" }).isVisible())) throw new Error("no-project open-folder action missing");
    if (await page.locator('[title^="当前分支"]').count()) throw new Error("no-project state invented a branch");
    log("PASS no-project: honest home title, open-folder action, no fake branch");

    runDir = await mkdtemp(join(tmpdir(), "dcode-a08-nongit-"));
    const dataDir = join(runDir, "data");
    const workspaceDir = join(runDir, "workspace");
    await mkdir(join(dataDir, ".zcode", "v2"), { recursive: true });
    await mkdir(workspaceDir, { recursive: true });
    await writeFile(join(workspaceDir, "README.md"), "# non-Git workspace\n");
    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, [join(WC, "packages", "server", "dist", "entry-http.js")], {
      cwd: WC,
      env: desktopTestEnv({
        ...buildDcodeRuntimeEnv({ dataDir, env: process.env, realHome: dataDir }).env,
        PORT: String(port),
        ZCODE_SERVER_WORKSPACE: workspaceDir,
        ZCODE_WEB_STATIC_ROOT: DIST,
        ZCODE_RUNTIME_HOST_PATH:
          process.env.ZCODE_RUNTIME_HOST_PATH ??
          "D:/Program Files/ZCode/resources/tools/runtime-host/zcode-runtime-host.exe",
      }),
      stdio: ["ignore", "ignore", "pipe"],
      windowsHide: true,
    });
    await waitForHttp(`${base}/api/server-info`);
    const nonGitPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await nonGitPage.goto(`${base}/`, { waitUntil: "domcontentloaded" });
    await nonGitPage.waitForSelector(".home-view", { timeout: 30000 });
    await nonGitPage.waitForSelector(".session-cta", { timeout: 30000 });
    if (await nonGitPage.locator('[title^="当前分支"]').count()) throw new Error("non-Git workspace invented a branch");
    const cta = await nonGitPage.locator(".session-cta").innerText();
    if (!cta.includes("还没有可用的模型 Provider")) throw new Error(`no-model CTA mismatch: ${cta}`);
    let draftFrames = 0;
    nonGitPage.on("websocket", (webSocket) => {
      webSocket.on("framesent", (frame) => {
        const payload = typeof frame.payload === "string" ? frame.payload : frame.payload.toString();
        if (payload.includes("无模型时保留草稿")) draftFrames += 1;
      });
    });
    await nonGitPage.locator(".composer textarea").fill("无模型时保留草稿");
    if (!(await nonGitPage.locator("button.send-button").isDisabled())) throw new Error("no-model send button should be disabled");
    await nonGitPage.locator(".composer textarea").press("Enter");
    await nonGitPage.waitForTimeout(250);
    if (draftFrames !== 0) throw new Error(`no-model Enter 绕过了发送守卫：${draftFrames}`);
    if ((await nonGitPage.locator(".composer textarea").inputValue()) !== "无模型时保留草稿") throw new Error("no-model draft was lost");
    await nonGitPage.locator('.mode-rail-footer-button[aria-label="设置"]').click();
    await nonGitPage.waitForSelector(".settings-view", { timeout: 10000 });
    log("PASS non-Git/no-model: branch hidden, honest CTA, draft retained, settings reachable");
    log("PASS：UI 改版 A08 专项全部通过");
  } finally {
    if (server) killTree(server);
    if (staticServer) await new Promise((resolveClose) => staticServer.close(resolveClose));
    await browser.close().catch(() => undefined);
    if (runDir) await rm(runDir, { recursive: true, force: true }).catch(() => undefined);
    await writeFile(LOG_PATH, `${logs.join("\n")}\n`).catch(() => undefined);
    log(`日志：${LOG_PATH}`);
  }
}

run().catch((error) => {
  log(`FAIL：${error instanceof Error ? error.stack ?? error.message : String(error)}`);
  process.exitCode = 1;
});
