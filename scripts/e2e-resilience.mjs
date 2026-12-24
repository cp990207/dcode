#!/usr/bin/env node
/**
 * Phase 4 韧性 E2E：
 * 1) 前端崩溃兜底（?crash=1）；
 * 2) 断线自动重连（杀 Server → 重连中 → 重启 Server → 已连接）；
 * 3) 重连后会话恢复。
 *
 * 不依赖 mock LLM：只验证连接生命周期与会话订阅。
 * 运行：bash scripts/e2e-resilience.sh
 */
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildDcodeRuntimeEnv } from "../workbench/apps/dcode-desktop/src/dcode-runtime-env.mjs";
import { desktopTestEnv } from "./lib/desktop-test-env.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
const DIST = join(WC, "apps", "dcode-ui", "dist");
const TMP = join(ROOT, "workbench", ".work", `resilience-${Date.now()}`);
const DATA_DIR = join(TMP, "data");
const WORKSPACE_DIR = join(TMP, "workspace");
const ARTIFACT_DIR = join(ROOT, "artifacts", "e2e");
const LOG_PATH = join(ARTIFACT_DIR, "resilience.txt");
const SERVER_LOG = join(ARTIFACT_DIR, "resilience-server.log");
const PORT = Number(process.env.RESILIENCE_PORT ?? 18040);
const BASE = `http://127.0.0.1:${PORT}`;
const MOCK_PORT = Number(process.env.RESILIENCE_MOCK_PORT ?? 18041);
const MOCK_BASE = `http://127.0.0.1:${MOCK_PORT}`;
const TSX_CLI = join(WC, "node_modules", "tsx", "dist", "cli.mjs");
const MOCK_BIN = join(
  ROOT,
  "references",
  "dsh",
  "packages",
  "test-support",
  "llm-mock-server",
  "src",
  "bin.ts",
);
const RUNTIME_HOST =
  process.env.ZCODE_RUNTIME_HOST_PATH ??
  "D:/Program Files/ZCode/resources/tools/runtime-host/zcode-runtime-host.exe";

const logs = [];
function log(line) {
  const text = `[${new Date().toISOString()}] ${line}`;
  logs.push(text);
  console.log(text);
}

function mockProviderConfig() {
  return {
    schemaVersion: 1,
    config: {
      providerOrder: ["mock"],
      providerConfigRules: {
        providerRules: [
          {
            providerId: "mock",
            providerName: "Mock",
            enabled: true,
            config: {
              group: "standard-personal",
              access: { type: "api-key", apiKey: "mock-key" },
              api: { type: "anthropic-messages", baseUrl: MOCK_BASE },
              personalModelIds: ["mock-model"],
              modelOrder: ["mock-model"],
              visibility: "visible",
            },
          },
        ],
      },
      modelConfigRules: {
        providerModelRules: [
          {
            modelId: "mock-model",
            providerId: "mock",
            config: {
              enabled: true,
              properties: {
                requiresMfjsToolSchema: false,
                contextWindow: 200000,
                inputFormat: {
                  supportsText: true,
                  supportsImage: false,
                  supportsVideo: false,
                  supportsAudio: false,
                  supportsPdf: false,
                },
                outputFormat: { supportsText: true },
                supportsToolCall: true,
                supportsJsonSchemaOutput: false,
                supportsNativeWebSearch: false,
                supportsMidConversationSystem: false,
              },
            },
          },
        ],
        manualProviderModelRules: [],
      },
      defaultModelSelection: { providerId: "mock", modelId: "mock-model" },
    },
  };
}

async function writeProviderConfig() {
  const dir = join(DATA_DIR, ".zcode", "v2");
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "provider_config.json"), `${JSON.stringify(mockProviderConfig(), null, 2)}\n`);
}

function serverEnv() {
  return desktopTestEnv({
    ...buildDcodeRuntimeEnv({ dataDir: DATA_DIR, env: process.env, realHome: DATA_DIR }).env,
    PORT: String(PORT),
    ZCODE_SERVER_WORKSPACE: WORKSPACE_DIR,
    ZCODE_WEB_STATIC_ROOT: DIST,
    ZCODE_RUNTIME_HOST_PATH: RUNTIME_HOST,
  });
}

function startMock() {
  const child = spawn(
    process.execPath,
    [
      TSX_CLI,
      MOCK_BIN,
      "--port",
      String(MOCK_PORT),
      "--api-key",
      "mock-key",
      "--sequence",
      "success",
      "--repeat-last",
      "--success-text",
      "resilience reply",
      "--chunk-size",
      "8",
      "--chunk-delay-ms",
      "5",
    ],
    { cwd: ROOT, env: process.env, stdio: ["ignore", "pipe", "pipe"] },
  );
  child.stdout.on("data", (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/).filter(Boolean)) log(`[mock] ${line}`);
  });
  child.stderr.on("data", (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/).filter(Boolean)) log(`[mock:err] ${line}`);
  });
  child.on("exit", (code) => log(`mock exited code=${code}`));
  return child;
}

function startServer() {
  const child = spawn(process.execPath, ["packages/server/dist/entry-http.js"], {
    cwd: WC,
    env: serverEnv(),
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (chunk) => {
    const text = chunk.toString();
    for (const line of text.split(/\r?\n/).filter(Boolean)) log(`[server] ${line}`);
  });
  child.stderr.on("data", (chunk) => {
    const text = chunk.toString();
    for (const line of text.split(/\r?\n/).filter(Boolean)) log(`[server:err] ${line}`);
  });
  child.on("exit", (code) => log(`server exited code=${code}`));
  return child;
}

function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    child.kill("SIGTERM");
  }
}

async function waitForHttp(url, timeoutMs, label) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (response.ok) return;
    } catch {
      /* 尚未就绪 */
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`${label} 在 ${timeoutMs}ms 内未就绪：${url}`);
}

async function waitForHttpDown(url, timeoutMs) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      await fetch(url, { cache: "no-store" });
    } catch {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`服务在 ${timeoutMs}ms 内未停止：${url}`);
}

async function launchBrowser() {
  const requireFromWc = createRequire(pathToFileURL(join(WC, "package.json")));
  const { chromium } = requireFromWc("playwright-core");
  try {
    return await chromium.launch({ channel: "msedge", headless: true });
  } catch (error) {
    log(`msedge channel 启动失败，尝试本机浏览器路径：${error.message}`);
  }
  const candidates = [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  ];
  for (const executablePath of candidates) {
    if (!existsSync(executablePath)) continue;
    try {
      return await chromium.launch({ executablePath, headless: true });
    } catch (error) {
      log(`浏览器启动失败 ${executablePath}: ${error.message}`);
    }
  }
  throw new Error("找不到可用的 Edge/Chrome");
}

if (!existsSync(join(DIST, "index.html"))) {
  console.error("缺少 dist/index.html；先运行 bash scripts/build-dcode-ui.sh");
  process.exit(2);
}

let server;
let mock;
let browser;
try {
  await mkdir(DATA_DIR, { recursive: true });
  await mkdir(WORKSPACE_DIR, { recursive: true });
  await mkdir(ARTIFACT_DIR, { recursive: true });
  await writeProviderConfig();

  if (!existsSync(TSX_CLI) || !existsSync(MOCK_BIN)) {
    throw new Error("缺少 tsx 或 DSH mock LLM；先按 docs/runbook.md 初始化 references");
  }

  log("启动 mock LLM");
  mock = startMock();
  await new Promise((resolve) => setTimeout(resolve, 1200));

  log("启动隔离 Server");
  server = startServer();
  await waitForHttp(`${BASE}/api/server-info`, 20000, "Server");

  browser = await launchBrowser();
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  log("打开 dcode 并等待连接");
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => document.querySelector(".conn-state")?.textContent?.includes("已连接"),
    null,
    { timeout: 30000 },
  );
  await page.waitForSelector(".composer", { timeout: 10000 });
  await page.waitForSelector('.app[data-session-state="ready"]', { timeout: 30000 });
  log("已连接，会话已就绪");

  log("发送一条消息，确认会话有历史");
  await page.locator(".composer textarea").fill("resilience check");
  await page.locator("button.send-button").click();
  await page.waitForFunction(
    () => document.body.innerText.includes("resilience reply"),
    null,
    { timeout: 30000 },
  );
  const titleBefore = await page.locator(".title-block h1").innerText();
  log(`已收到 mock 回复；会话标题：${titleBefore}`);
  await page.waitForTimeout(1500);

  log("杀掉 Server，等待“重连中”");
  killTree(server);
  await waitForHttpDown(`${BASE}/api/server-info`, 10000);
  await page.waitForSelector(".reconnect-banner", { timeout: 15000 });
  if (!(await page.locator(".statusbar .conn-state").innerText()).includes("重连中")) {
    throw new Error("状态栏未显示“重连中”");
  }
  await page.screenshot({ path: join(ARTIFACT_DIR, "reconnect-pending.png") });

  log("重启 Server，等待自动重连");
  server = startServer();
  await waitForHttp(`${BASE}/api/server-info`, 20000, "Server");
  await page.waitForFunction(
    () => document.querySelector(".conn-state")?.textContent?.includes("已连接"),
    null,
    { timeout: 40000 },
  );
  await page.waitForSelector('.app[data-session-state="ready"]', { timeout: 30000 });
  if ((await page.locator(".reconnect-banner").count()) > 0) {
    throw new Error("重连成功后仍显示重连横幅");
  }
  const expectedSessionTitle = titleBefore.split("/").slice(1).join("/").replace(/\s+/g, " ").trim();
  log(`重连后期望会话标题：${expectedSessionTitle || titleBefore}`);
  log(`重连后实际标题：${await page.locator(".title-block h1").innerText()}`);
  await page.waitForFunction(
    (title) => (document.querySelector(".title-block h1")?.textContent ?? "").replace(/\s+/g, " ").includes(title),
    expectedSessionTitle || titleBefore.replace(/\s+/g, " ").trim(),
    { timeout: 15000 },
  );
  const conversation = await page.locator(".conversation").innerText();
  if (!conversation.includes("resilience reply")) {
    throw new Error("重连后未恢复历史消息（可能落到了新会话）");
  }
  log("重连成功，会话与历史消息已恢复");
  await page.screenshot({ path: join(ARTIFACT_DIR, "reconnect-restored.png") });

  log("检查设置页诊断面板");
  await page.locator('.mode-rail-footer-button[aria-label="设置"]').click();
  await page.locator(".settings-nav-item", { hasText: "诊断" }).click();
  await page.waitForSelector(".diagnostics-actions", { timeout: 10000 });
  await page.waitForFunction(
    () => {
      const text = document.querySelector(".settings-content")?.textContent ?? "";
      return text.includes("诊断") && !text.includes("0 条连接/错误事件");
    },
    null,
    { timeout: 10000 },
  );
  const diagnosticsText = await page.locator(".settings-content").innerText();
  if (!diagnosticsText.includes("诊断") || diagnosticsText.includes("0 条连接/错误事件")) {
    throw new Error(`诊断面板未记录事件：${diagnosticsText.replace(/\s+/g, " ")}`);
  }
  await page.screenshot({ path: join(ARTIFACT_DIR, "diagnostics-panel.png") });

  log("打开 ?crash=1 验证错误边界");
  await page.goto(`${BASE}/?crash=1`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".crash-boundary", { timeout: 15000 });
  const crashText = await page.locator(".crash-boundary").innerText();
  if (!crashText.includes("前端错误") || !crashText.includes("复制诊断")) {
    throw new Error("崩溃兜底页缺少标题或诊断按钮");
  }
  await page.screenshot({ path: join(ARTIFACT_DIR, "crash-boundary.png") });
  log("崩溃兜底页通过");

  log("PASS：韧性 E2E 全部通过");
} catch (error) {
  log(`FAIL：${error instanceof Error ? error.stack ?? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => undefined);
  killTree(server);
  killTree(mock);
  await new Promise((resolve) => setTimeout(resolve, 800));
  await writeFile(LOG_PATH, `${logs.join("\n")}\n`).catch(() => undefined);
  await writeFile(
    SERVER_LOG,
    logs.filter((line) => line.includes("[server")).join("\n") + "\n",
  ).catch(() => undefined);
  await rm(TMP, { recursive: true, force: true }).catch(() => undefined);
  log(`日志：${LOG_PATH}`);
}
