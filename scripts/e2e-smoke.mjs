#!/usr/bin/env node
/**
 * Phase 2 跨进程冒烟：mock LLM + 独立 dcode server + Edge/Chromium。
 * 覆盖：连接、发送/流式回复、轮次统计、新建会话、能力页、Provider 设置页、上下文面板。
 *
 * 运行：bash scripts/e2e-smoke.sh
 */
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildDcodeRuntimeEnv } from "../workbench/apps/dcode-desktop/src/dcode-runtime-env.mjs";
import { desktopTestEnv } from "./lib/desktop-test-env.mjs";
import { launchE2EBrowser } from "./lib/launch-browser.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
// 环境变量仅用于升级演练等隔离场景；未设置时保持原有路径与端口。
const envPath = (name) => (process.env[name] ? resolve(process.env[name]) : "");
const envPort = (name, fallback) => {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`${name} 不是有效端口：${raw}`);
  }
  return value;
};

const WC = envPath("DCODE_WC") || join(ROOT, "workbench", ".work", "zcode");
const DIST = join(WC, "apps", "dcode-ui", "dist");
const E2E_ROOT = process.env.DCODE_E2E_DIR
  ? dirname(resolve(process.env.DCODE_E2E_DIR))
  : join(ROOT, "workbench", ".work", "e2e");
const E2E_DIR = process.env.DCODE_E2E_DIR
  ? resolve(process.env.DCODE_E2E_DIR)
  : join(E2E_ROOT, `run-${Date.now()}`);
const DATA_DIR = join(E2E_DIR, "data");
const WORKSPACE_DIR = join(E2E_DIR, "workspace");
const ARTIFACT_DIR = envPath("DCODE_ARTIFACT_DIR") || join(ROOT, "artifacts", "e2e");
const LOG_PATH = join(ARTIFACT_DIR, "phase2-smoke.log");
const MOCK_PORT = envPort("DCODE_MOCK_PORT", 18000);
const SERVER_PORT = envPort("DCODE_SERVER_PORT", 18030);
const MOCK_BASE = `http://127.0.0.1:${MOCK_PORT}`;
const SERVER_BASE = `http://127.0.0.1:${SERVER_PORT}`;
const MOCK_TEXT = "E2E mock reply.";
const LONG_CODE = Array.from({ length: 45 }, (_, index) => `const value${index} = ${index};`).join(
  "\n",
);
const MOCK_REPLY = [
  "**E2E mock reply.**",
  "",
  "- markdown list",
  "- second item",
  "",
  "```ts",
  "const ok = true;",
  "```",
  "",
  "```ts",
  LONG_CODE,
  "```",
].join("\n");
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

const logs = [];
function log(line) {
  const text = `[${new Date().toISOString()}] ${line}`;
  logs.push(text);
  console.log(text);
}

function required(path, hint) {
  if (!existsSync(path)) throw new Error(`缺少 ${path}${hint ? `（${hint}）` : ""}`);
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

function startProcess(label, command, args, options) {
  log(`启动 ${label}: ${command} ${args.join(" ")}`);
  const child = spawn(command, args, {
    stdio: ["ignore", "pipe", "pipe"],
    ...options,
  });
  child.stdout.on("data", (chunk) => {
    const text = chunk.toString();
    for (const line of text.split(/\r?\n/).filter(Boolean)) log(`[${label}] ${line}`);
  });
  child.stderr.on("data", (chunk) => {
    const text = chunk.toString();
    for (const line of text.split(/\r?\n/).filter(Boolean)) log(`[${label}:err] ${line}`);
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
      /* 服务尚未就绪 */
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`${label} 在 ${timeoutMs}ms 内未就绪：${url}`);
}

async function launchBrowser() {
  const requireFromWc = createRequire(pathToFileURL(join(WC, "package.json")));
  const { chromium } = requireFromWc("playwright-core");
  return launchE2EBrowser({ chromium, log });
}

async function run() {
  required(join(DIST, "index.html"), "先运行 bash scripts/build-dcode-ui.sh");
  required(join(WC, "packages", "server", "dist", "entry-http.js"), "先构建 ZCode Server");
  required(TSX_CLI, "ZCode 工作副本缺少 tsx");
  required(MOCK_BIN, "references/dsh 未就绪");

  // 每次使用独立数据目录；上一轮残留（Windows 可能仍被 agent 进程占用）不参与本轮。
  // 自定义 DCODE_E2E_DIR 时不清理兄弟目录，避免误删调用方的其他运行。
  if (!process.env.DCODE_E2E_DIR) {
    for (const entry of await readdir(E2E_ROOT).catch(() => [])) {
      if (entry.startsWith("run-")) {
        await rm(join(E2E_ROOT, entry), { recursive: true, force: true }).catch(() => undefined);
      }
    }
  }
  await rm(E2E_DIR, { recursive: true, force: true });
  await rm(ARTIFACT_DIR, { recursive: true, force: true });
  await mkdir(join(DATA_DIR, ".zcode", "v2"), { recursive: true });
  await mkdir(WORKSPACE_DIR, { recursive: true });
  await mkdir(ARTIFACT_DIR, { recursive: true });
  await writeFile(join(WORKSPACE_DIR, "README.md"), "# E2E workspace\n\nPhase 2 smoke.\n");
  await writeFile(
    join(DATA_DIR, ".zcode", "v2", "provider_config.json"),
    `${JSON.stringify(mockProviderConfig(), null, 2)}\n`,
  );

  let mock;
  let server;
  let browser;
  try {
    mock = startProcess(
      "mock",
      process.execPath,
      [
        TSX_CLI,
        MOCK_BIN,
        "--port",
        String(MOCK_PORT),
        "--api-key",
        "mock-key",
        "--sequence",
        "tool_call_success,success",
        "--repeat-last",
        "--tool-name",
        "Write",
        "--tool-arguments",
        JSON.stringify({
          file_path: "diff-demo.txt",
          content: "line one\nline two\nline three\n",
        }),
        "--success-text",
        MOCK_REPLY,
        "--chunk-size",
        "8",
        "--chunk-delay-ms",
        "5",
      ],
      { cwd: ROOT, env: process.env },
    );

    server = startProcess("server", process.execPath, [join(WC, "packages", "server", "dist", "entry-http.js")], {
      cwd: WC,
      env: desktopTestEnv({
        ...buildDcodeRuntimeEnv({ dataDir: DATA_DIR, env: process.env, realHome: DATA_DIR }).env,
        PORT: String(SERVER_PORT),
        ZCODE_SERVER_WORKSPACE: WORKSPACE_DIR,
        ZCODE_WEB_STATIC_ROOT: DIST,
        ZCODE_RUNTIME_HOST_PATH:
          process.env.ZCODE_RUNTIME_HOST_PATH ??
          "D:/Program Files/ZCode/resources/tools/runtime-host/zcode-runtime-host.exe",
      }),
    });

    await waitForHttp(`${SERVER_BASE}/api/server-info`, 30000, "dcode server");
    log("dcode server 就绪");

    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(10000);

    log("打开页面并等待连接");
    await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await page.waitForSelector('.app[data-session-state="ready"]', { timeout: 30000 });
    log("连接成功，会话已就绪");

    log("发送消息并等待 mock 回复");
    await page.locator(".composer textarea").fill("你好，E2E");
    await page.locator("button.send-button").click();

    const approval = page.locator(".approval");
    const needsApproval = await approval
      .waitFor({ state: "visible", timeout: 8000 })
      .then(() => true)
      .catch(() => false);
    if (needsApproval) {
      const riskText = await page.locator(".approval-risk").innerText();
      if (!riskText.includes("文件")) throw new Error(`审批风险说明异常：${riskText}`);
      if (!(await page.locator(".approval-hint").innerText()).includes("Shift+A")) {
        throw new Error("审批快捷键提示缺失");
      }
      const focused = await page
        .locator(".approval-option.allowOnce")
        .evaluate((element) => element === document.activeElement);
      if (!focused) throw new Error("审批默认焦点未落在允许一次");
      await page.screenshot({ path: join(ARTIFACT_DIR, "approval.png") });
      await page.keyboard.press("a");
      await page.waitForFunction(() => !document.querySelector(".approval"), null, {
        timeout: 10000,
      });
      log("审批键盘 A（允许一次）通过");
    }

    await page.waitForFunction(
      (text) => document.body.innerText.includes(text),
      MOCK_TEXT,
      { timeout: 30000 },
    );
    await page.waitForSelector(".stat-pill.live", { timeout: 10_000 });
    const statusbar = await page.locator(".statusbar").innerText();
    if (!/\d+\s*轮/.test(statusbar)) throw new Error(`轮次统计缺失：${statusbar}`);
    if (!statusbar.includes("token")) throw new Error(`实时 Token 读数缺失：${statusbar}`);
    log(`收到回复，状态栏：${statusbar.replace(/\s+/g, " ")}`);

    log("检查轮次分组与工具组");
    await page.waitForSelector(".turn", { timeout: 10000 });
    await page.waitForSelector(".tool-group", { timeout: 10000 });
    const activeGroupHead = await page.locator(".tool-group-head").first().innerText();
    if (!activeGroupHead.includes("1 个工具调用") || !activeGroupHead.includes("Write")) {
      throw new Error(`工具组摘要异常：${activeGroupHead}`);
    }
    if ((await page.locator(".tool-group-body").count()) !== 1) {
      throw new Error("当前轮工具组未自动展开");
    }

    log("刷新后历史轮工具组应默认折叠");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await page.waitForSelector(".turn", { timeout: 15000 });
    await page.waitForSelector(".tool-group", { timeout: 10000 });
    if ((await page.locator(".tool-group-body").count()) !== 0) {
      throw new Error("历史轮工具组未默认折叠");
    }
    const historicalConclusion = page.locator(".message.assistant").filter({ hasText: MOCK_TEXT });
    if (!(await historicalConclusion.isVisible())) {
      throw new Error("历史轮工具组收起后最终结论不可见");
    }

    const toolGroupHead = page.locator(".tool-group-head").first();
    await toolGroupHead.click();
    await page.waitForSelector(".tool-group-body", { timeout: 5000 });
    const toolHead = page.locator(".tool-group-body .tool-head").first();
    const toolHeadText = await toolHead.innerText();
    if (!toolHeadText.includes("Write") || !toolHeadText.includes("成功")) {
      throw new Error(`工具卡摘要异常：${toolHeadText}`);
    }
    if (!toolHeadText.includes("diff-demo.txt")) {
      throw new Error("工具卡摘要缺少文件路径");
    }
    if ((await page.locator(".tool-group-body .tool-body").count()) !== 0) {
      throw new Error("工具卡默认未折叠");
    }
    await page.locator(".tool-group").first().screenshot({
      path: join(ARTIFACT_DIR, "tool-group-expanded.png"),
    });

    await toolHead.click();
    await page.waitForSelector(".tool-group-body .tool-result", { timeout: 5000 });
    const toolResult = await page.locator(".tool-group-body .tool-result").first().innerText();
    if (!toolResult.includes("File created successfully")) {
      throw new Error(`工具结果异常：${toolResult.slice(0, 80)}`);
    }
    await page.locator(".tool-card").first().screenshot({
      path: join(ARTIFACT_DIR, "tool-card-expanded.png"),
    });
    await toolHead.click();
    await page.waitForFunction(
      () => !document.querySelector(".tool-group-body .tool-body"),
      null,
      { timeout: 5000 },
    );

    await toolGroupHead.click();
    await page.waitForFunction(() => !document.querySelector(".tool-group-body"), null, {
      timeout: 5000,
    });
    await page.locator(".tool-group").first().screenshot({
      path: join(ARTIFACT_DIR, "tool-group-collapsed.png"),
    });

    log("检查单轮折叠与恢复");
    const turnToggle = page.locator(".turn-toggle").first();
    await turnToggle.click();
    await page.waitForSelector(".turn-collapsed", { timeout: 5000 });
    if ((await page.locator(".turn-body").count()) !== 0) throw new Error("轮次折叠后仍有正文");
    await page.locator(".turn").first().screenshot({
      path: join(ARTIFACT_DIR, "turn-collapsed.png"),
    });
    await turnToggle.click();
    await page.waitForSelector(".turn-body", { timeout: 5000 });

    log("检查全局工具折叠与最终结论保留");
    const finalConclusion = page.locator(".message.assistant").filter({ hasText: MOCK_TEXT });
    await page.getByRole("button", { name: "收起全部工具", exact: true }).click();
    await page.waitForFunction(
      () => {
        const heads = [...document.querySelectorAll(".tool-group-head")];
        return heads.length > 0 && heads.every((head) => head.getAttribute("aria-expanded") === "false");
      },
      null,
      { timeout: 5000 },
    );
    if ((await page.locator(".turn.is-collapsed").count()) !== 0) {
      throw new Error("收起全部工具错误地折叠了轮次正文");
    }
    if ((await page.locator(".tool-group-body").count()) !== 0) {
      throw new Error("收起全部工具后仍有工具正文");
    }
    if (!(await finalConclusion.isVisible())) {
      throw new Error("收起全部工具后最终结论不可见");
    }

    await page.getByRole("button", { name: "展开全部工具", exact: true }).click();
    await page.waitForFunction(
      () => {
        const heads = [...document.querySelectorAll(".tool-group-head")];
        return heads.length > 0 && heads.every((head) => head.getAttribute("aria-expanded") === "true");
      },
      null,
      { timeout: 5000 },
    );
    const groupCount = await page.locator(".tool-group").count();
    if ((await page.locator(".tool-group-body").count()) !== groupCount) {
      throw new Error("展开全部工具后工具正文数量不匹配");
    }
    if (!(await finalConclusion.isVisible())) {
      throw new Error("展开全部工具后最终结论不可见");
    }
    await turnToggle.click();
    await page.waitForSelector(".turn-collapsed", { timeout: 5000 });
    await page.getByRole("button", { name: "展开全部工具", exact: true }).click();
    await page.waitForFunction(
      () => document.querySelectorAll(".turn.is-collapsed").length === 0,
      null,
      { timeout: 5000 },
    );
    if (!(await finalConclusion.isVisible())) {
      throw new Error("展开全部工具未能打开被手动折叠的轮次");
    }
    log("全局工具折叠保留消息与最终结论通过");

    log("检查 Markdown 渲染、代码块折叠与复制");
    await page.waitForSelector(".markdown strong", { timeout: 10000 });
    const strongText = await page.locator(".markdown strong").first().innerText();
    if (!strongText.includes(MOCK_TEXT)) throw new Error(`加粗文本异常：${strongText}`);
    if ((await page.locator(".markdown li").count()) < 2) {
      throw new Error("Markdown 列表未渲染");
    }
    await page.waitForSelector(".md-code.is-collapsed", { timeout: 10000 });
    if ((await page.locator(".md-code-banner").count()) < 2) {
      throw new Error("代码块 banner 数量不足");
    }
    const bannerText = await page.locator(".md-code-banner").first().innerText();
    if (!bannerText.includes("ts")) throw new Error(`代码块语言标签异常：${bannerText}`);
    const codeText = await page.locator(".md-code-body code").first().innerText();
    if (!codeText.includes("const ok = true;")) {
      throw new Error(`代码块内容异常：${codeText}`);
    }
    if ((await page.locator(".md-code .tok-keyword").count()) < 1) {
      throw new Error("代码块缺少关键字高亮");
    }
    if ((await page.locator(".md-code .tok-literal").count()) < 1) {
      throw new Error("代码块缺少字面量高亮");
    }
    if ((await page.locator(".md-code .tok-number").count()) < 1) {
      throw new Error("代码块缺少数字高亮");
    }
    const collapsedText = await page.locator(".md-code.is-collapsed .md-code-body").innerText();
    if (collapsedText.includes("value44")) throw new Error("长代码块未折叠");
    const toggle = page.locator(".md-code-toggle").first();
    if (!(await toggle.innerText()).includes("45 行")) {
      throw new Error(`折叠提示异常：${await toggle.innerText()}`);
    }
    await toggle.click();
    await page.waitForFunction(() => document.body.innerText.includes("value44"), null, {
      timeout: 5000,
    });
    if (!(await toggle.innerText()).includes("收起代码")) throw new Error("展开后按钮未变化");
    await toggle.click();
    await page.waitForFunction(() => !document.body.innerText.includes("value44"), null, {
      timeout: 5000,
    });
    await page.locator(".md-code").nth(1).screenshot({
      path: join(ARTIFACT_DIR, "codeblock-collapsed.png"),
    });

    await page.waitForSelector(".md-code-copy:not([disabled])", { timeout: 10000 });
    await page.locator(".md-code-copy").first().click();
    await page.waitForFunction(
      () => document.querySelector(".md-code-copy")?.textContent?.includes("已复制"),
      null,
      { timeout: 5000 },
    );

    await page.locator(".message.assistant").first().hover();
    await page.locator(".message-actions button").first().click();
    await page.waitForFunction(
      () => document.querySelector(".message-actions button")?.textContent?.includes("已复制"),
      null,
      { timeout: 5000 },
    );
    log("Markdown / 代码块折叠 / 复制通过");

    log("采集明暗主题截图");
    await page.locator(".conversation").evaluate((element) => {
      element.scrollTop = 0;
    });
    await page.waitForTimeout(120);
    const toggleTheme = async (expected) => {
      await page.keyboard.press("Control+K");
      await page.locator(".palette-input").waitFor({ state: "visible" });
      await page.locator(".palette-input").fill("切换主题");
      await page.locator(".palette-item.active", { hasText: "切换主题" }).waitFor({ state: "visible" });
      await page.keyboard.press("Enter");
      await page.locator(".command-palette").waitFor({ state: "hidden" });
      await page.waitForFunction(
        (theme) => document.documentElement.dataset.theme === theme,
        expected,
        { timeout: 5000 },
      );
    };
    if ((await page.evaluate(() => document.documentElement.dataset.theme)) === "dark") {
      await toggleTheme("light");
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "chat-light.png") });
    await toggleTheme("dark");
    await page.waitForTimeout(120);
    await page.screenshot({ path: join(ARTIFACT_DIR, "chat-dark.png") });
    await toggleTheme("light");
    await page.waitForTimeout(120);
    log("检查窄屏布局");
    await page.setViewportSize({ width: 820, height: 900 });
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    if (overflow) throw new Error("窄屏出现横向滚动");
    await page.screenshot({ path: join(ARTIFACT_DIR, "chat-narrow.png") });
    await page.getByRole("button", { name: "展开侧边栏" }).click();
    await page.waitForFunction(
      () => document.querySelector(".app")?.classList.contains("mobile-sidebar-open"),
      null,
      { timeout: 5000 },
    );
    await page.waitForTimeout(250);
    await page.screenshot({ path: join(ARTIFACT_DIR, "chat-narrow-drawer.png") });
    await page.locator(".mobile-sidebar-backdrop").click({ position: { x: 700, y: 400 } });
    await page.waitForFunction(
      () => !document.querySelector(".app")?.classList.contains("mobile-sidebar-open"),
      null,
      { timeout: 5000 },
    );
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(100);

    log("打开上下文浮层并读取真实会话洞察");
    await page.locator(".context-meter").click();
    await page.waitForSelector(".session-insights-popover", { timeout: 10000 });
    if ((await page.locator(".context-meter").getAttribute("aria-expanded")) !== "true") {
      throw new Error("上下文浮层未打开");
    }
    try {
      await page.waitForFunction(
        () => {
          const stats = document.querySelector(".insights-stats")?.textContent ?? "";
          return stats.includes("工具") && !stats.includes("—");
        },
        null,
        { timeout: 10000 },
      );
    } catch {
      const panelText = await page.locator(".session-insights-popover").innerText();
      throw new Error(`真实会话洞察未加载：${panelText}`);
    }
    if (await page.locator(".si-context-error").count()) {
      throw new Error("真实会话洞察读取失败");
    }
    const contextSummary = page.locator("[data-si-context-summary]");
    if ((await contextSummary.count()) !== 1) {
      throw new Error("真实会话上下文摘要缺失");
    }
    if (!(await contextSummary.innerText()).includes("上下文已用")) {
      throw new Error("真实会话上下文摘要读数缺失");
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "phase2-smoke.png") });
    await page.keyboard.press("Escape");

    log("新建会话");
    await page.locator(".new-session").click();
    await page.waitForFunction(
      () => document.querySelector(".title-block h1")?.textContent?.includes("新会话"),
      null,
      { timeout: 10000 },
    );

    log("打开能力页");
    await page.getByRole("button", { name: "打开详情面板" }).click();
    await page.getByRole("tab", { name: "能力", exact: true }).click();
    await page.waitForSelector(".capabilities-view", { timeout: 10000 });
    for (const text of ["MCP 服务器", "Skills", "Commands", "已观察到的 MCP 调用"]) {
      if (!(await page.getByText(text, { exact: true }).count())) {
        throw new Error(`能力页缺少：${text}`);
      }
    }

    log("打开设置页并等待模板加载");
    await page.locator('.mode-rail-footer-button[aria-label="设置"]').click();
    await page.waitForSelector(".settings-view", { timeout: 10000 });
    await page.getByRole("button", { name: "添加 Provider", exact: true }).click();
    await page.waitForFunction(
      () => document.querySelectorAll(".provider-create select option").length > 0,
      null,
      { timeout: 15000 },
    );
    if (!(await page.getByText("添加 Provider", { exact: true }).count())) {
      throw new Error("设置页缺少 Provider 创建表单");
    }

    log("检查关于/运行版本清单");
    await page.locator(".settings-nav-item", { hasText: "关于" }).click();
    await page.waitForSelector(".about-card .about-row", { timeout: 10000 });
    const versionInfo = await fetch(`${SERVER_BASE}/version.json`, { cache: "no-store" }).then(
      (response) => {
        if (!response.ok) throw new Error(`version.json ${response.status}`);
        return response.json();
      },
    );
    if (!versionInfo.version || !versionInfo.gitCommit) {
      throw new Error("version.json 缺少 version/gitCommit");
    }
    const aboutText = await page.locator(".about-card").innerText();
    if (!aboutText.includes(versionInfo.version)) {
      throw new Error(`关于面板缺少 UI 版本 ${versionInfo.version}`);
    }
    if (!aboutText.includes(versionInfo.gitCommit.slice(0, 12))) {
      throw new Error("关于面板缺少构建 commit");
    }
    await page.locator(".about-card").screenshot({
      path: join(ARTIFACT_DIR, "settings-about.png"),
    });
    await page.getByRole("button", { name: "返回", exact: true }).click();

    log("检查多工具组独立折叠与消息保留");
    await page.goto(`${SERVER_BASE}/?visual=tools`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(
      () => document.querySelectorAll(".tool-group").length === 2,
      null,
      { timeout: 10000 },
    );
    const processGroups = page.locator(".tool-group-head");
    if ((await processGroups.count()) !== 2) throw new Error("多工具组夹具未完整渲染");
    await page.setViewportSize({ width: 600, height: 900 });
    await page.waitForTimeout(100);
    const narrowOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    if (narrowOverflow > 1) throw new Error(`600px 工具布局横向溢出 ${narrowOverflow}px`);
    await page.setViewportSize({ width: 1280, height: 800 });
    await processGroups.nth(0).click();
    await page.waitForFunction(
      () => document.querySelectorAll(".tool-group-body").length === 1,
      null,
      { timeout: 5000 },
    );
    if ((await processGroups.nth(1).getAttribute("aria-expanded")) !== "true") {
      throw new Error("收起第一个工具组联动影响了第二个工具组");
    }
    const processMessages = page.locator(".message.assistant");
    if ((await processMessages.count()) < 2) throw new Error("工具过程中的助手消息缺失");
    for (let index = 0; index < (await processMessages.count()); index += 1) {
      if (!(await processMessages.nth(index).isVisible())) {
        throw new Error("工具组收起后助手消息不可见");
      }
    }
    await page.getByRole("button", { name: "收起全部工具", exact: true }).click();
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll(".tool-group-head")].every(
          (head) => head.getAttribute("aria-expanded") === "false",
        ),
      null,
      { timeout: 5000 },
    );
    if ((await page.locator(".turn.is-collapsed").count()) !== 0) {
      throw new Error("多工具组场景错误地折叠了轮次");
    }
    await page.getByRole("button", { name: "展开全部工具", exact: true }).click();
    await page.waitForFunction(
      () => document.querySelectorAll(".tool-group-body").length === 2,
      null,
      { timeout: 5000 },
    );
    log("多工具组独立折叠通过");

    log("检查错误工具卡与结论保留");
    await page.goto(`${SERVER_BASE}/?visual=tool-error`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".tool-group-head", { timeout: 10000 });
    await page.locator(".tool-group-head").click();
    await page.waitForSelector(".tool-card[data-status=\"error\"] .tool-body", { timeout: 5000 });
    if ((await page.locator(".tool-card[data-status=\"error\"] .tool-head").getAttribute("aria-expanded")) !== "true") {
      throw new Error("错误工具卡未自动展开");
    }
    if (!(await page.locator(".tool-result.is-error").innerText()).includes("permission denied")) {
      throw new Error("错误工具卡未显示失败原因");
    }
    await page.getByRole("button", { name: "收起全部工具", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector(".tool-group-body"), null, {
      timeout: 5000,
    });
    if (!(await page.locator(".message.assistant").isVisible())) {
      throw new Error("错误态收起工具后最终说明不可见");
    }
    log("错误工具卡与结论保留通过");

    log("检查无轮次头工具组");
    await page.goto(`${SERVER_BASE}/?visual=leading-tools`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".tool-group-head", { timeout: 10000 });
    if ((await page.locator(".turn").count()) !== 0) throw new Error("尾部夹具意外生成轮次");
    await page.getByRole("button", { name: "收起全部工具", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector(".tool-group-body"), null, {
      timeout: 5000,
    });
    if (!(await page.locator(".message.assistant").isVisible())) {
      throw new Error("无轮次头工具组收起后结论不可见");
    }
    await page.getByRole("button", { name: "展开全部工具", exact: true }).click();
    await page.waitForSelector(".tool-group-body", { timeout: 5000 });
    log("无轮次头工具组控制通过");

    log("检查 Diff 统一/并排切换");
    await page.goto(`${SERVER_BASE}/?diff=1`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".diff", { timeout: 10000 });
    if ((await page.locator(".diff-line.add").count()) < 1) throw new Error("统一 diff 未渲染");
    await page.locator(".diff-mode button", { hasText: "并排" }).click();
    await page.waitForSelector(".diff-split-row", { timeout: 5000 });
    await page.locator(".diff").screenshot({
      path: join(ARTIFACT_DIR, "diff-split.png"),
    });
    await page.locator(".diff-mode button", { hasText: "统一" }).click();
    await page.waitForSelector(".diff-line.add", { timeout: 5000 });
    await page.locator(".diff").screenshot({
      path: join(ARTIFACT_DIR, "diff-unified.png"),
    });
    log("Diff 统一/并排通过");

    log("检查大 diff 保护");
    await page.goto(`${SERVER_BASE}/?diff=large`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".diff-guard", { timeout: 10000 });
    const guardText = await page.locator(".diff-guard").innerText();
    if (!guardText.includes("1600 行") || !guardText.includes("展开全部")) {
      throw new Error(`大 diff 提示异常：${guardText}`);
    }
    if ((await page.locator(".diff-line").count()) !== 600) {
      throw new Error("大 diff 默认渲染行数异常");
    }
    if ((await page.locator(".diff-line", { hasText: "value1599" }).count()) !== 0) {
      throw new Error("大 diff 未截断");
    }
    await page.locator(".diff-guard button").click();
    await page.waitForFunction(() => document.body.innerText.includes("value1599"), null, {
      timeout: 10000,
    });
    if (!(await page.locator(".diff-guard button").innerText()).includes("收起")) {
      throw new Error("大 diff 展开按钮未变化");
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "diff-large-expanded.png") });
    await page.locator(".diff-guard button").click();
    await page.waitForFunction(
      () => document.querySelectorAll(".diff-line").length === 600,
      null,
      { timeout: 10000 },
    );
    log("大 diff 保护通过");

    log("检查计划/上下文浮层");
    await page.goto(`${SERVER_BASE}/?panels=1`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".plan-panel", { timeout: 10000 });
    await page.waitForSelector(".context-popover", { timeout: 10000 });
    if (!(await page.locator(".plan-progress").innerText()).includes("2/4")) {
      throw new Error("计划进度异常");
    }
    if (!(await page.locator(".cp-rows").innerText()).includes("工具定义")) {
      throw new Error("上下文组成未渲染");
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "panels-light.png") });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "dark";
    });
    await page.waitForTimeout(120);
    await page.screenshot({ path: join(ARTIFACT_DIR, "panels-dark.png") });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "light";
    });
    log("计划/上下文浮层通过");

    log("检查命令面板与快捷键");
    await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await page.keyboard.press("Control+K");
    await page.waitForSelector(".command-palette", { timeout: 5000 });
    const paletteInput = page.locator(".palette-input");
    if (!(await paletteInput.evaluate((element) => element === document.activeElement))) {
      throw new Error("命令面板输入框未聚焦");
    }
    const paletteCountBefore = await page.locator(".palette-item").count();
    if (paletteCountBefore < 5) throw new Error("命令面板命令过少");
    await page.screenshot({ path: join(ARTIFACT_DIR, "palette.png") });
    await paletteInput.fill("设置");
    const paletteCountAfter = await page.locator(".palette-item").count();
    if (paletteCountAfter < 1 || paletteCountAfter >= paletteCountBefore) {
      throw new Error("命令面板过滤异常");
    }
    await page.keyboard.press("Enter");
    await page.waitForSelector(".settings-view", { timeout: 5000 });

    await page.keyboard.press("Control+K");
    await page.waitForSelector(".command-palette", { timeout: 5000 });
    await page.locator(".palette-input").fill("回到对话");
    await page.keyboard.press("Enter");
    await page.waitForSelector(".home-view", { timeout: 5000 });

    await page.locator(".home-title").click();
    await page.keyboard.press("Shift+/");
    await page.waitForSelector(".shortcut-help", { timeout: 5000 });
    await page.screenshot({ path: join(ARTIFACT_DIR, "shortcuts.png") });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector(".shortcut-help"), null, {
      timeout: 5000,
    });

    await page.keyboard.press("Control+K");
    await page.waitForSelector(".command-palette", { timeout: 5000 });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector(".command-palette"), null, {
      timeout: 5000,
    });
    log("命令面板/快捷键通过");

    log("检查布局记忆");
    await page.getByRole("button", { name: "收起侧边栏" }).click();
    await page.waitForFunction(
      () => document.querySelector(".app")?.classList.contains("sidebar-collapsed"),
      null,
      { timeout: 5000 },
    );
    await page.getByRole("button", { name: "打开详情面板" }).click();
    await page.getByRole("tab", { name: "轨迹", exact: true }).click();
    await page.waitForSelector(".detail-panel .trace", { timeout: 5000 });
    await page.getByRole("button", { name: "关闭详情面板" }).click();
    await page.locator(".context-meter").click();
    await page.waitForSelector(".session-insights-popover", { timeout: 5000 });
    await page.waitForTimeout(150);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await page.waitForSelector(".home-view", { timeout: 10000 });
    if (!(await page.locator(".app").evaluate((element) => element.classList.contains("sidebar-collapsed")))) {
      throw new Error("刷新后侧栏折叠状态丢失");
    }
    if ((await page.locator(".session-insights-popover").count()) !== 0) {
      throw new Error("刷新后上下文浮层不应保持打开");
    }
    await page.getByRole("button", { name: "展开侧边栏" }).click();
    log("布局记忆通过");

    log("长会话性能基准（500 轮）");
    const perfStarted = Date.now();
    await page.goto(`${SERVER_BASE}/?perf=500`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelectorAll(".turn").length >= 500, null, {
      timeout: 60000,
    });
    const loadMs = Date.now() - perfStarted;

    const firstFold = page.locator(".message-fold").first();
    await firstFold.scrollIntoViewIfNeeded();
    // ChatView follows the tail on load; the first fold sits under
    // `content-visibility: auto`, so wait for visible text after scrolling.
    await page.waitForFunction(
      () => document.querySelector(".message-fold")?.innerText?.includes("展开全文"),
      null,
      { timeout: 10000 },
    );
    if (!(await firstFold.innerText())?.includes("展开全文")) {
      throw new Error("长消息折叠按钮缺失");
    }
    await mkdir(join(ROOT, "artifacts", "perf"), { recursive: true });
    await page.screenshot({ path: join(ROOT, "artifacts", "perf", "long-session-fold.png") });
    await firstFold.click();
    await page.waitForFunction(
      () => document.querySelector(".message-fold")?.textContent?.includes("收起全文"),
      null,
      { timeout: 10000 },
    );
    await page.locator(".message-fold").first().click();

    const metrics = await page.evaluate(async () => {
      const conversation = document.querySelector(".conversation");
      if (!(conversation instanceof HTMLElement)) throw new Error("找不到会话滚动容器");
      const nodes = document.querySelectorAll("*").length;
      const foldCount = document.querySelectorAll(".message-fold").length;
      const contentVisibility = getComputedStyle(
        document.querySelector(".turn") ?? document.body,
      ).contentVisibility;
      const maxScroll = Math.max(0, conversation.scrollHeight - conversation.clientHeight);
      let frames = 0;
      let last = 0;
      const deltas = [];
      const started = performance.now();

      await new Promise((resolve) => {
        const step = (now) => {
          if (last > 0) deltas.push(now - last);
          last = now;
          frames += 1;
          conversation.scrollTop = maxScroll * Math.min(1, (now - started) / 1500);
          if (now - started < 1500) requestAnimationFrame(step);
          else resolve(undefined);
        };
        requestAnimationFrame(step);
      });

      const elapsed = performance.now() - started;
      const avgFrameMs =
        deltas.length > 0 ? deltas.reduce((sum, value) => sum + value, 0) / deltas.length : elapsed;
      conversation.scrollTop = 0;
      return {
        nodes,
        foldCount,
        contentVisibility,
        frames,
        elapsedMs: Math.round(elapsed),
        avgFrameMs: Number(avgFrameMs.toFixed(2)),
        fps: Number((1000 / Math.max(avgFrameMs, 0.01)).toFixed(1)),
        scrollHeight: conversation.scrollHeight,
      };
    });

    const perf = {
      turns: 500,
      loadMs,
      ...metrics,
      recordedAt: new Date().toISOString(),
    };
    await mkdir(join(ROOT, "artifacts", "perf"), { recursive: true });
    await writeFile(
      join(ROOT, "artifacts", "perf", "long-session.json"),
      `${JSON.stringify(perf, null, 2)}\n`,
    );
    await page.waitForTimeout(120);
    await page.screenshot({ path: join(ROOT, "artifacts", "perf", "long-session.png") });
    log(
      `perf: load=${loadMs}ms nodes=${perf.nodes} folds=${perf.foldCount} cv=${perf.contentVisibility} frames=${perf.frames} fps=${perf.fps} scrollHeight=${perf.scrollHeight}`,
    );
    if (perf.nodes > 120000) throw new Error(`DOM 节点过多：${perf.nodes}`);
    if (perf.foldCount < 10) throw new Error(`长消息未折叠：${perf.foldCount}`);
    if (perf.contentVisibility !== "auto") throw new Error("轮次未启用 content-visibility");
    if (perf.fps < 30) throw new Error(`滚动帧率过低：${perf.fps}`);
    if (loadMs > 20000) throw new Error(`长会话首屏过慢：${loadMs}ms`);

    log("PASS：Phase 2 冒烟全部通过");
  } catch (error) {
    log(`FAIL：${error instanceof Error ? error.stack ?? error.message : String(error)}`);
    if (browser) {
      const pages = browser.contexts().flatMap((context) => context.pages());
      if (pages[0]) {
        await pages[0].screenshot({ path: join(ARTIFACT_DIR, "phase2-smoke-failure.png") }).catch(() => undefined);
      }
    }
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => undefined);
    killTree(server);
    killTree(mock);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        await rm(E2E_DIR, { recursive: true, force: true });
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 800));
      }
    }
    await writeFile(LOG_PATH, `${logs.join("\n")}\n`).catch(() => undefined);
    log(`日志：${LOG_PATH}`);
  }
}

await run();
