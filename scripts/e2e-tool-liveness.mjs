#!/usr/bin/env node
/**
 * Real long-running Bash acceptance for Phase 23 tool liveness.
 * Runs an isolated dcode server and a scripted Anthropic Messages provider.
 */
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildDcodeRuntimeEnv } from "../workbench/apps/dcode-desktop/src/dcode-runtime-env.mjs";
import { desktopTestEnv } from "./lib/desktop-test-env.mjs";
import { launchE2EBrowser } from "./lib/launch-browser.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
const DIST = join(WC, "apps", "dcode-ui", "dist");
const RUN_ROOT = process.env.DCODE_TOOL_LIVENESS_RUN_ROOT
  ? resolve(process.env.DCODE_TOOL_LIVENESS_RUN_ROOT)
  : join(ROOT, "workbench", ".work", "e2e-tool-liveness");
const RUN_DIR = join(RUN_ROOT, `run-${Date.now()}`);
const ARTIFACT_DIR = process.env.DCODE_TOOL_LIVENESS_ARTIFACT_DIR
  ? resolve(process.env.DCODE_TOOL_LIVENESS_ARTIFACT_DIR)
  : join(ROOT, "artifacts", "phase23-tool-liveness");
const LOG_PATH = join(ARTIFACT_DIR, "e2e-tool-liveness.log");
const logs = [];

function log(line) {
  const text = `[${new Date().toISOString()}] ${line}`;
  logs.push(text);
  console.log(text);
}

function required(path, hint) {
  if (!existsSync(path)) throw new Error(`缺少 ${path}（${hint}）`);
}

function mockProviderConfig(baseUrl) {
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
              api: { type: "anthropic-messages", baseUrl },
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
            providerId: "mock",
            modelId: "mock-model",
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
              optionSpecs: {
                reasoningLevel: { values: ["low", "max"], map: "{}" },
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

function sendSse(response, payload) {
  if (!response.destroyed) {
    response.write(`event: ${payload.type}\ndata: ${JSON.stringify(payload)}\n\n`);
  }
}

function startMessage(response) {
  sendSse(response, {
    type: "message_start",
    message: {
      id: "msg_liveness",
      type: "message",
      role: "assistant",
      model: "mock-model",
      content: [],
      usage: { input_tokens: 3, output_tokens: 0 },
    },
  });
}

function finishMessage(response, stopReason, outputTokens) {
  sendSse(response, {
    type: "message_delta",
    delta: { stop_reason: stopReason, stop_sequence: null },
    usage: { output_tokens: outputTokens },
  });
  sendSse(response, { type: "message_stop" });
  response.end();
}

async function startToolMock(port, toolArguments) {
  let requestCount = 0;
  const server = createServer(async (request, response) => {
    if (request.method !== "POST" || !request.url?.endsWith("/v1/messages")) {
      response.writeHead(404).end("{}");
      return;
    }
    if (request.headers["x-api-key"] !== "mock-key") {
      response.writeHead(401).end("{}");
      return;
    }
    let raw = "";
    for await (const chunk of request) raw += chunk;
    JSON.parse(raw);
    requestCount += 1;
    response.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache",
      connection: "keep-alive",
    });
    response.flushHeaders();
    startMessage(response);
    if (requestCount === 1) {
      sendSse(response, {
        type: "content_block_start",
        index: 0,
        content_block: { type: "tool_use", id: "toolu_liveness", name: "Bash", input: {} },
      });
      const json = JSON.stringify(toolArguments);
      const midpoint = Math.max(1, Math.floor(json.length / 2));
      sendSse(response, {
        type: "content_block_delta",
        index: 0,
        delta: { type: "input_json_delta", partial_json: json.slice(0, midpoint) },
      });
      sendSse(response, {
        type: "content_block_delta",
        index: 0,
        delta: { type: "input_json_delta", partial_json: json.slice(midpoint) },
      });
      sendSse(response, { type: "content_block_stop", index: 0 });
      finishMessage(response, "tool_use", 2);
      return;
    }
    sendSse(response, {
      type: "content_block_start",
      index: 0,
      content_block: { type: "text", text: "" },
    });
    sendSse(response, {
      type: "content_block_delta",
      index: 0,
      delta: { type: "text_delta", text: "Tool liveness E2E complete." },
    });
    sendSse(response, { type: "content_block_stop", index: 0 });
    finishMessage(response, "end_turn", 6);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  return server;
}

function startProcess(label, command, args, options) {
  log(`启动 ${label}: ${command} ${args.join(" ")}`);
  const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"], ...options });
  child.stdout.on("data", (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/u).filter(Boolean)) log(`[${label}] ${line}`);
  });
  child.stderr.on("data", (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/u).filter(Boolean)) log(`[${label}:err] ${line}`);
  });
  child.on("exit", (code) => log(`${label} exited code=${code}`));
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
      /* not ready */
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`${label} 在 ${timeoutMs}ms 内未就绪：${url}`);
}

async function launchBrowser() {
  const requireWc = createRequire(pathToFileURL(join(WC, "package.json")));
  const { chromium } = requireWc("playwright-core");
  return launchE2EBrowser({ chromium, log });
}

async function enableFullAccess(page) {
  await page.locator(".mode-trigger").click();
  await page.waitForSelector(".mode-menu", { timeout: 10_000 });
  await page.locator(".mode-menu-item", { hasText: "完全访问" }).click();
  await page.waitForSelector(".dialog-confirm", { timeout: 10_000 });
  await page.locator(".dialog-ack input").check();
  await page.getByRole("button", { name: "确认启用", exact: true }).click();
  await page.waitForFunction(
    () => document.querySelector(".mode-trigger-label")?.textContent === "完全访问",
    null,
    { timeout: 10_000 },
  );
}

async function openSession(page, baseUrl) {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".conn-state.connected", { timeout: 30_000 });
  await page.waitForSelector('.app[data-session-state="ready"]', { timeout: 30_000 });
  await enableFullAccess(page);
}

async function runCase(browser, config) {
  const caseDir = join(RUN_DIR, config.name);
  const dataDir = join(caseDir, "data");
  const workspaceDir = join(caseDir, "workspace");
  await rm(caseDir, { recursive: true, force: true });
  await mkdir(join(dataDir, ".zcode", "v2"), { recursive: true });
  await mkdir(workspaceDir, { recursive: true });
  await writeFile(join(workspaceDir, "README.md"), `# ${config.name}\n`);
  await writeFile(
    join(dataDir, ".zcode", "v2", "provider_config.json"),
    `${JSON.stringify(mockProviderConfig(`http://127.0.0.1:${config.mockPort}`), null, 2)}\n`,
  );

  let mock;
  let server;
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(10_000);
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  try {
    mock = await startToolMock(config.mockPort, config.toolArguments);
    server = startProcess(
      `${config.name}-server`,
      process.execPath,
      [join(WC, "packages", "server", "dist", "entry-http.js")],
      {
        cwd: WC,
        env: desktopTestEnv({
          ...buildDcodeRuntimeEnv({ dataDir, env: process.env, realHome: dataDir }).env,
          PORT: String(config.serverPort),
          ZCODE_SERVER_WORKSPACE: workspaceDir,
          ZCODE_WEB_STATIC_ROOT: DIST,
          ZCODE_RUNTIME_HOST_PATH:
            process.env.ZCODE_RUNTIME_HOST_PATH ??
            "D:/Program Files/ZCode/resources/tools/runtime-host/zcode-runtime-host.exe",
        }),
      },
    );
    const baseUrl = `http://127.0.0.1:${config.serverPort}`;
    await waitForHttp(`${baseUrl}/api/server-info`, 30_000, `${config.name} server`);
    await openSession(page, baseUrl);
    await page.locator(".composer textarea").fill(config.prompt);
    await page.locator("button.send-button").click();
    await config.assert(page);
    if (pageErrors.length > 0) {
      throw new Error(`${config.name} page errors: ${pageErrors.join(" | ")}`);
    }
    log(`${config.name} 通过`);
  } finally {
    await page.close().catch(() => undefined);
    killTree(server);
    if (mock) await new Promise((resolve) => mock.close(resolve)).catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 800));
  }
}

async function assertForeground(page) {
  await page.waitForSelector('.tool-card[data-stage="running"]', { timeout: 10_000 });
  const groupText = await page.locator(".tool-group-head").first().innerText();
  if (!groupText.includes("1 执行中") || !groupText.includes("0/1 已返回")) {
    throw new Error(`前台工具组状态不准确：${groupText}`);
  }
  if (groupText.includes("1 运行中")) throw new Error(`前台工具组仍使用旧状态文案：${groupText}`);
  const firstDuration = await page.locator(".tool-card .tool-duration").first().innerText();
  await page.waitForTimeout(1300);
  const secondDuration = await page.locator(".tool-card .tool-duration").first().innerText();
  if (firstDuration === secondDuration) {
    throw new Error(`活跃计时没有更新：${firstDuration} -> ${secondDuration}`);
  }
  await page.waitForFunction(
    () => document.querySelector(".tool-live-output")?.textContent?.includes("LIVENESS_START"),
    null,
    { timeout: 8000 },
  );
  await page.screenshot({ path: join(ARTIFACT_DIR, "foreground-running.png") });
  await page.waitForSelector('.tool-card[data-stage="success"]', { timeout: 20_000 });
  if ((await page.locator(".tool-live-strip").count()) !== 0) {
    throw new Error("前台工具完成后仍有 live strip");
  }
  const result = await page.locator(".tool-card .tool-head").first().innerText();
  if (!result.includes("成功") || !result.includes("耗时")) {
    throw new Error(`前台工具终态缺少成功/耗时：${result}`);
  }
  await page.locator(".tool-card .tool-head").first().click();
  await page.waitForSelector(".tool-card .tool-result", { timeout: 5000 });
  const output = await page.locator(".tool-card .tool-result").first().innerText();
  if (!output.includes("LIVENESS_DONE")) throw new Error(`前台最终输出缺失：${output}`);
  await page.screenshot({ path: join(ARTIFACT_DIR, "foreground-complete.png") });
}

async function assertBackground(page) {
  await page.waitForSelector('.tool-background-task[data-work-status="running"]', {
    timeout: 10_000,
  });
  const groupText = await page.locator(".tool-group-head").first().innerText();
  if (!groupText.includes("1/1 已返回")) {
    throw new Error(`前台调用返回状态不准确：${groupText}`);
  }
  const backgroundTitle = await page.locator(".tool-background-title-row").first().innerText();
  if (!backgroundTitle.includes("后台 Bash")) {
    throw new Error(`后台任务区缺失：${backgroundTitle}`);
  }
  await page.locator(".tool-background-head").first().click();
  await page.waitForFunction(
    () => document.querySelector(".tool-background-output-text")?.textContent?.includes("BACKGROUND_START"),
    null,
    { timeout: 8000 },
  );
  await page.screenshot({ path: join(ARTIFACT_DIR, "background-running.png") });
  const stop = page.locator(".tool-background-stop .tool-live-stop").first();
  await stop.click();
  if (!(await stop.innerText()).includes("确认停止")) throw new Error("后台停止缺少二次确认");
  await page.waitForTimeout(300);
  if ((await page.locator('.tool-background-task[data-work-status="running"]').count()) !== 1) {
    throw new Error("第一次点击后台停止时任务已被取消");
  }
  await stop.click();
  await page.waitForSelector('.tool-background-task[data-work-status="cancelled"]', {
    timeout: 10_000,
  });
  const status = await page.locator(".tool-background-status").first().innerText();
  if (!status.includes("已取消")) throw new Error(`后台停止终态不准确：${status}`);
  await page.screenshot({ path: join(ARTIFACT_DIR, "background-cancelled.png") });
}

async function run() {
  required(join(DIST, "index.html"), "先运行 bash scripts/build-dcode-ui.sh");
  required(join(WC, "packages", "server", "dist", "entry-http.js"), "先构建 ZCode Server");
  await rm(RUN_DIR, { recursive: true, force: true });
  await rm(ARTIFACT_DIR, { recursive: true, force: true });
  await mkdir(RUN_DIR, { recursive: true });
  await mkdir(ARTIFACT_DIR, { recursive: true });
  let browser;
  try {
    browser = await launchBrowser();
    await runCase(browser, {
      name: "foreground",
      mockPort: 18050,
      serverPort: 18051,
      prompt: "运行一个真实的长 Bash 命令，确认运行态反馈。",
      toolArguments: {
        description: "Run a real long foreground command",
        command: `node -e "console.log('LIVENESS_START'); setTimeout(() => console.log('LIVENESS_DONE'), 6500)"`,
      },
      assert: assertForeground,
    });
    await runCase(browser, {
      name: "background",
      mockPort: 18052,
      serverPort: 18053,
      prompt: "运行一个会在前台超时后转后台的 Bash 命令。",
      toolArguments: {
        description: "Move a real command to background after timeout",
        command: `node -e "console.log('BACKGROUND_START'); setTimeout(() => {}, 30000)"`,
        timeout: 1000,
      },
      assert: assertBackground,
    });
  } finally {
    if (browser) await browser.close().catch(() => undefined);
    await writeFile(LOG_PATH, `${logs.join("\n")}\n`, "utf8").catch(() => undefined);
  }
}

await run();
