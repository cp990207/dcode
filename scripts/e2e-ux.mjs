#!/usr/bin/env node
/**
 * Phase 5/6 UX E2E: workspace tree, active archive/restore, context menu,
 * settings navigation and narrow drawer against an isolated server.
 *
 * Run: bash scripts/e2e-ux.sh
 */
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildDcodeRuntimeEnv } from "../workbench/apps/dcode-desktop/src/dcode-runtime-env.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
const DIST = join(WC, "apps", "dcode-ui", "dist");
const RUN_ROOT = join(ROOT, "workbench", ".work", "e2e-ux");
const RUN_DIR = join(RUN_ROOT, `run-${Date.now()}`);
const DATA_DIR = join(RUN_DIR, "data");
const WORKSPACE_DIR = join(RUN_DIR, "workspace");
const WORKSPACE_TWO = join(RUN_DIR, "workspace-two");
const ARTIFACT_DIR = join(ROOT, "artifacts", "p5", "ux-e2e");
const LOG_PATH = join(ARTIFACT_DIR, "e2e-ux.log");
const MOCK_PORT = 18040;
const SERVER_PORT = 18041;
const MOCK_BASE = `http://127.0.0.1:${MOCK_PORT}`;
const SERVER_BASE = `http://127.0.0.1:${SERVER_PORT}`;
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
              personalModelIds: ["mock-model", "mock-model-2"],
              modelOrder: ["mock-model", "mock-model-2"],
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
              optionSpecs: {
                reasoningLevel: { values: ["low", "max"], map: "{}" },
              },
            },
          },
          {
            modelId: "mock-model-2",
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

function startProcess(label, command, args, options) {
  log(`启动 ${label}: ${command} ${args.join(" ")}`);
  const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"], ...options });
  child.stdout.on("data", (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/).filter(Boolean)) log(`[${label}] ${line}`);
  });
  child.stderr.on("data", (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/).filter(Boolean)) log(`[${label}:err] ${line}`);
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
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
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

async function run() {
  required(join(DIST, "index.html"), "先运行 bash scripts/build-dcode-ui.sh");
  required(join(WC, "packages", "server", "dist", "entry-http.js"), "先构建 ZCode Server");
  required(TSX_CLI, "ZCode 工作副本缺少 tsx");
  required(MOCK_BIN, "references/dsh 未就绪");

  await rm(RUN_DIR, { recursive: true, force: true });
  await rm(ARTIFACT_DIR, { recursive: true, force: true });
  await mkdir(join(DATA_DIR, ".zcode", "v2"), { recursive: true });
  await mkdir(WORKSPACE_DIR, { recursive: true });
  await mkdir(WORKSPACE_TWO, { recursive: true });
  await mkdir(ARTIFACT_DIR, { recursive: true });
  await writeFile(join(WORKSPACE_DIR, "README.md"), "# UX workspace\n");
  await writeFile(join(WORKSPACE_TWO, "README.md"), "# UX workspace two\n");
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
        "success",
        "--repeat-last",
        "--success-text",
        "UX mock reply.",
      ],
      { cwd: ROOT, env: process.env },
    );

    server = startProcess("server", process.execPath, [join(WC, "packages", "server", "dist", "entry-http.js")], {
      cwd: WC,
      env: {
        ...buildDcodeRuntimeEnv({ dataDir: DATA_DIR, env: process.env, realHome: DATA_DIR }).env,
        PORT: String(SERVER_PORT),
        ZCODE_SERVER_WORKSPACE: WORKSPACE_DIR,
        ZCODE_WEB_STATIC_ROOT: DIST,
        ZCODE_RUNTIME_HOST_PATH:
          process.env.ZCODE_RUNTIME_HOST_PATH ??
          "D:/Program Files/ZCode/resources/tools/runtime-host/zcode-runtime-host.exe",
      },
    });
    await waitForHttp(`${SERVER_BASE}/api/server-info`, 30000, "dcode server");

    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(10000);
    await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await page.waitForSelector('.app[data-session-state="ready"]', { timeout: 30000 });
    const connectedState = await page.evaluate(() => ({
      topbar: document.querySelector(".subtitle")?.textContent ?? "",
      state: document.querySelector(".conn-state")?.textContent ?? "",
      sidebarNotice: document.querySelector(".workspace-connecting")?.textContent ?? "",
    }));
    if (connectedState.topbar.includes("连接中") || connectedState.topbar.includes("正在连接")) {
      throw new Error(`连接成功后顶栏仍有检查文案：${connectedState.topbar}`);
    }
    if (!connectedState.state.includes("已连接")) {
      throw new Error(`连接状态缺少可读文本：${JSON.stringify(connectedState)}`);
    }
    if (connectedState.sidebarNotice.includes("正在连接")) {
      throw new Error("连接成功后侧栏仍有连接提示");
    }

    log("发送一条消息，得到有历史的会话");
    await page.locator(".composer textarea").fill("你好，UX E2E");
    await page.locator("button.send-button").click();
    await page.waitForFunction(
      (text) => document.body.innerText.includes(text),
      "UX mock reply.",
      { timeout: 30000 },
    );
    await page.waitForFunction(
      () => document.querySelector(".workspace-sessions .session.active .session-title")?.textContent !== "新会话",
      null,
      { timeout: 10000 },
    );
    const sessionTitle = await page.locator(".workspace-sessions .session.active .session-title").innerText();
    log(`会话标题：${sessionTitle}`);

    log("中性气泡、输入聚焦与加号几何");
    const surface = await page.evaluate(() => {
      const bubble = document.querySelector(".bubble");
      const composer = document.querySelector(".composer");
      const model = document.querySelector(".model-trigger");
      const add = document.querySelector('button[aria-label="添加工作区"]');
      const svg = add?.querySelector("svg");
      if (!bubble || !composer || !model || !add || !svg) throw new Error("缺少关键控件");
      const bubbleStyle = getComputedStyle(bubble);
      const modelStyle = getComputedStyle(model);
      const b = add.getBoundingClientRect();
      const s = svg.getBoundingClientRect();
      const rgb = bubbleStyle.backgroundColor.match(/\d+/g)?.map(Number) ?? [];
      return {
        bubbleBg: bubbleStyle.backgroundColor,
        bubbleSpread: rgb.length >= 3 ? Math.max(...rgb.slice(0, 3)) - Math.min(...rgb.slice(0, 3)) : 99,
        bubbleShadow: bubbleStyle.boxShadow,
        bubbleRadius: bubbleStyle.borderRadius,
        modelHeight: modelStyle.height,
        modelRadius: modelStyle.borderRadius,
        plusWidth: b.width,
        plusHeight: b.height,
        plusDx: Math.abs(b.x + b.width / 2 - (s.x + s.width / 2)),
        plusDy: Math.abs(b.y + b.height / 2 - (s.y + s.height / 2)),
      };
    });
    if (surface.bubbleSpread > 10) throw new Error(`用户气泡不是中性色：${surface.bubbleBg}`);
    if (!surface.bubbleShadow.includes("inset")) throw new Error("用户气泡缺少内描边");
    if (surface.bubbleRadius !== "16px") throw new Error(`用户气泡圆角异常：${surface.bubbleRadius}`);
    if (surface.modelHeight !== "28px" || surface.modelRadius !== "8px") {
      throw new Error(`模型触发器尺寸异常：${surface.modelHeight}/${surface.modelRadius}`);
    }
    if (surface.plusWidth < 24 || surface.plusHeight < 24) throw new Error("添加工作区点击区小于 24px");
    if (surface.plusDx > 0.5 || surface.plusDy > 0.5) {
      throw new Error(`添加工作区图标偏移：dx=${surface.plusDx}, dy=${surface.plusDy}`);
    }
    const composerBeforeFocus = await page.evaluate(() => {
      const style = getComputedStyle(document.querySelector(".composer"));
      return { border: style.borderColor, shadow: style.boxShadow };
    });
    await page.locator(".composer textarea").click();
    await page.waitForTimeout(300);
    const composerAfterFocus = await page.evaluate(() => {
      const style = getComputedStyle(document.querySelector(".composer"));
      return { border: style.borderColor, shadow: style.boxShadow };
    });
    if (
      composerAfterFocus.border !== composerBeforeFocus.border ||
      composerAfterFocus.shadow !== composerBeforeFocus.shadow
    ) {
      throw new Error(
        `输入区聚焦改变了表面：before=${JSON.stringify(composerBeforeFocus)} after=${JSON.stringify(composerAfterFocus)}`,
      );
    }
    await page.locator(".conversation").click({ position: { x: 20, y: 20 } });

    log("输入区斜杠命令面板");
    const composerInput = page.locator(".composer textarea");
    await composerInput.fill("/");
    await page.waitForSelector(".composer-command-menu", { timeout: 5000 });
    const slashMenuText = await page.locator(".composer-command-menu").innerText();
    if (!slashMenuText.includes("命令")) throw new Error(`斜杠面板缺少命令分组：${slashMenuText}`);
    if (!slashMenuText.includes("输入内容以搜索命令、技能或子智能体")) {
      throw new Error("斜杠面板缺少搜索提示");
    }
    await composerInput.press("ArrowDown");
    await composerInput.press("Enter");
    const firstPick = await composerInput.inputValue();
    if (!firstPick.startsWith("/")) throw new Error(`斜杠面板首次选中未填回：${firstPick}`);
    if ((await page.locator(".composer-command-menu").count()) !== 0) {
      throw new Error("斜杠面板选中后未关闭");
    }

    await composerInput.fill("/comp");
    await page.waitForSelector(".composer-command-menu", { timeout: 5000 });
    const slashOptions = await page.locator(".composer-command-item").allInnerTexts();
    if (!slashOptions.some((text) => text.includes("/compact"))) {
      throw new Error(`斜杠过滤未命中 /compact：${slashOptions.join(" | ")}`);
    }
    await composerInput.press("Enter");
    const compactPick = await composerInput.inputValue();
    if (!compactPick.startsWith("/compact ")) {
      throw new Error(`/compact 未正确填入：${compactPick}`);
    }

    await composerInput.fill("/");
    await page.waitForSelector(".composer-command-menu", { timeout: 5000 });
    await composerInput.press("Escape");
    if ((await page.locator(".composer-command-menu").count()) !== 0) {
      throw new Error("Esc 未关闭斜杠面板");
    }
    if ((await composerInput.inputValue()) !== "/") {
      throw new Error("Esc 关闭斜杠面板时改动了草稿");
    }
    await composerInput.fill("");

    log("输入框 IME Enter 与 1–8 行自适应");
    await composerInput.fill("中文输入测试");
    await page.evaluate(() => {
      const element = document.querySelector(".composer textarea");
      element.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
      element.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          code: "Enter",
          keyCode: 229,
          which: 229,
          bubbles: true,
          cancelable: true,
          isComposing: true,
        }),
      );
    });
    await page.waitForTimeout(120);
    if ((await composerInput.inputValue()) !== "中文输入测试") {
      throw new Error("IME composing 期间按 Enter 误发送了消息");
    }
    await page.evaluate(() => {
      document
        .querySelector(".composer textarea")
        .dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "" }));
    });
    await composerInput.fill("");
    const shortHeight = await composerInput.evaluate(
      (element) => element.getBoundingClientRect().height,
    );
    await composerInput.fill(
      Array.from({ length: 12 }, (_, index) => `line ${index + 1}`).join("\n"),
    );
    const tallHeight = await composerInput.evaluate(
      (element) => element.getBoundingClientRect().height,
    );
    if (tallHeight <= shortHeight + 40) {
      throw new Error(`输入框未随内容增高：${shortHeight} -> ${tallHeight}`);
    }
    if (tallHeight > 220) {
      throw new Error(`输入框未封顶在 8 行：${tallHeight}`);
    }
    await composerInput.fill("");

    log("模型两级菜单");
    await page.locator(".model-trigger").click();
    await page.waitForSelector(".model-popover", { timeout: 10000 });
    const modelRootText = await page.locator(".model-popover").innerText();
    for (const label of ["模型", "推理等级"]) {
      if (!modelRootText.includes(label)) throw new Error(`模型根面板缺少：${label}`);
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "model-menu.png") });

    await page.locator(".mp-cell", { hasText: "模型" }).first().click();
    await page.waitForSelector(".mp-pane", { timeout: 5000 });
    const modelOptions = await page.locator(".mp-option").allInnerTexts();
    if (!modelOptions.some((text) => text.includes("Mock Model 2"))) {
      throw new Error(`模型列表缺少第二模型：${modelOptions.join(", ")}`);
    }
    await page.keyboard.press("Escape");
    await page.waitForSelector(".mp-cell", { timeout: 5000 });
    if ((await page.locator(".mp-pane").count()) !== 0) {
      throw new Error("Escape 未返回模型根面板");
    }

    await page.locator(".mp-cell", { hasText: "模型" }).first().click();
    await page.waitForSelector(".mp-pane", { timeout: 5000 });
    await page.locator(".mp-option", { hasText: "Mock Model 2" }).click();
    await page.waitForFunction(
      () => document.querySelector(".model-trigger")?.textContent?.includes("Mock Model 2"),
      null,
      { timeout: 20000 },
    );
    if ((await page.locator(".model-popover").count()) !== 0) {
      throw new Error("模型切换后菜单未关闭");
    }

    await page.locator(".model-trigger").click();
    await page.waitForSelector(".model-popover", { timeout: 5000 });
    await page.locator(".mp-cell", { hasText: "推理等级" }).click();
    await page.waitForSelector(".mp-pane", { timeout: 5000 });
    await page.locator(".mp-option", { hasText: "Max" }).click();
    await page.waitForFunction(
      () => {
        const text = document.querySelector(".model-trigger")?.textContent ?? "";
        return text.includes("Mock Model 2") && text.includes("Max");
      },
      null,
      { timeout: 20000 },
    );
    log("模型切换与推理等级通过");

    log("当前会话必须有归档入口");
    const activeActions = await page
      .locator(".workspace-sessions .session.active .session-actions button")
      .evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label")));
    if (!activeActions.some((label) => label?.startsWith("归档"))) {
      throw new Error(`当前会话缺少归档入口：${activeActions.join(", ")}`);
    }

    log("会话右键菜单");
    await page.locator(".workspace-sessions .session.active").click({ button: "right" });
    await page.waitForSelector(".context-menu", { timeout: 5000 });
    const menuText = await page.locator(".context-menu").innerText();
    for (const item of ["打开会话", "重命名", "归档会话", "复制标题"]) {
      if (!menuText.includes(item)) throw new Error(`右键菜单缺少：${item}`);
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "context-menu.png") });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector(".context-menu"), null, { timeout: 5000 });

    log("归档当前会话并自动切换");
    await page.locator(".workspace-sessions .session.active .session-actions button[aria-label^='归档']").click();
    await page.waitForSelector(".toast", { timeout: 5000 });
    await page.waitForFunction(
      () => document.querySelector(".title-block h1")?.textContent === "新会话",
      null,
      { timeout: 10000 },
    );
    await page.locator(".archive-filter").click();
    await page.waitForFunction(
      (title) => document.querySelector(".archived-block")?.textContent?.includes(title),
      sessionTitle,
      { timeout: 10000 },
    );
    await page.screenshot({ path: join(ARTIFACT_DIR, "archived.png") });

    log("恢复归档会话");
    await page
      .locator(".archived-block .session", { hasText: sessionTitle })
      .getByRole("button", { name: "恢复" })
      .click();
    await page.waitForFunction(
      (title) => document.querySelector(".workspace-sessions")?.textContent?.includes(title),
      sessionTitle,
      { timeout: 10000 },
    );

    log("通过目录选择器添加第二个工作区");
    await page.getByRole("button", { name: "添加工作区" }).click();
    await page.getByRole("button", { name: "浏览…" }).click();
    await page.waitForSelector(".directory-picker", { timeout: 10000 });
    await page.waitForSelector(".dp-row", { timeout: 15000 });
    const crumbs = await page.locator(".dp-crumb").count();
    if (crumbs < 1) throw new Error("目录选择器缺少面包屑");
    const quick = page.getByRole("button", { name: "当前工作区" });
    if (!(await quick.count())) throw new Error("目录选择器缺少当前工作区快捷入口");
    await quick.click();
    await page.waitForFunction(
      (workspace) => document.querySelector(".dp-selection strong")?.textContent?.includes(workspace),
      WORKSPACE_DIR.split(/[\\/]/).at(-1),
      { timeout: 15000 },
    );
    await page.getByRole("button", { name: "编辑路径" }).click();
    const pathInput = page.getByRole("textbox", { name: "目录路径" });
    await pathInput.fill(WORKSPACE_TWO.replace(/\\/g, "/"));
    await pathInput.press("Enter");
    await page.waitForFunction(
      () => document.querySelector(".dp-selection strong")?.textContent?.includes("workspace-two"),
      null,
      { timeout: 15000 },
    );
    await page.getByRole("button", { name: "选择此目录" }).click();
    await page.waitForFunction(
      () => document.querySelector(".workspace-dialog input")?.value.includes("workspace-two"),
      null,
      { timeout: 10000 },
    );
    await page.getByPlaceholder("默认取目录名").fill("第二工作区");
    await page.getByRole("button", { name: "添加并切换" }).click();
    await page.waitForFunction(
      () => document.querySelector(".workspace-row.active .workspace-label")?.textContent === "第二工作区",
      null,
      { timeout: 20000 },
    );
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await page.screenshot({ path: join(ARTIFACT_DIR, "workspace-two.png") });

    await page.locator(".workspace-row:not(.active) .workspace-main").first().click();
    await page.waitForFunction(
      () => document.querySelector(".workspace-row.active .workspace-label")?.textContent === "workspace",
      null,
      { timeout: 20000 },
    );
    await page.waitForSelector(".workspace-sessions .session", { timeout: 15000 });

    await page.locator('button[aria-label="第二工作区 工作区操作"]').click();
    await page.getByRole("menuitem", { name: "移除工作区" }).click();
    await page.getByRole("button", { name: "移除", exact: true }).click();
    await page.waitForFunction(
      () => !document.querySelector(".workspace-label")?.textContent?.includes("第二工作区"),
      null,
      { timeout: 10000 },
    );

    log("设置页导航与返回");
    await page.locator(".footer-button", { hasText: "设置" }).click();
    await page.waitForSelector(".settings-layout", { timeout: 10000 });
    for (const label of ["模型", "关于", "诊断"]) {
      if (!(await page.locator(".settings-nav-item", { hasText: label }).count())) {
        throw new Error(`设置导航缺少：${label}`);
      }
    }
    await page.locator(".settings-nav-item", { hasText: "关于" }).click();
    await page.waitForSelector(".about-card .about-row", { timeout: 10000 });
    const aboutText = await page.locator(".about-card").innerText();
    if (!aboutText.includes("v0.13.0")) throw new Error(`关于页版本未更新：${aboutText}`);
    if (!aboutText.includes("Phase 13")) throw new Error(`关于页缺少产品阶段：${aboutText}`);

    log("Provider 模板选择与摘要");
    await page.locator(".settings-nav-item", { hasText: "模型" }).click();
    await page.getByRole("button", { name: "添加 Provider", exact: true }).click();
    await page.waitForSelector(".provider-template-select select", { timeout: 10000 });
    const templateOptions = await page
      .locator(".provider-template-select select option")
      .allInnerTexts();
    const groupLabels = await page
      .locator(".provider-template-select optgroup")
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("label") ?? ""));
    for (const vendor of ["Kimi", "MiniMax", "GLM", "DeepSeek"]) {
      if (!groupLabels.includes(vendor)) throw new Error(`常用模板缺少厂商：${vendor}`);
    }
    if (templateOptions.length < 30) {
      throw new Error(`模板选项不足：${templateOptions.length}`);
    }
    await page.locator(".provider-template-select select").selectOption("bigmodel-api");
    const selectedPreset = await page.locator(".provider-template-summary").innerText();
    if (!selectedPreset.includes("open.bigmodel.cn/api/anthropic")) {
      throw new Error(`GLM 套餐端点未展示：${selectedPreset}`);
    }
    if (!selectedPreset.includes("获取 API Key")) {
      throw new Error(`模板摘要缺少获取 Key 链接：${selectedPreset}`);
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "provider-presets.png") });
    await page.getByRole("button", { name: "关闭添加表单" }).click();
    const providerRows = await page.locator(".provider-item").count();
    if (providerRows !== 1) {
      throw new Error(`Provider 列表应只显示用户添加的 1 项，实际 ${providerRows}`);
    }
    const providerText = await page.locator(".provider-list").innerText();
    if (providerText.includes("账户") || providerText.includes("内置")) {
      throw new Error(`Provider 列表仍包含账户/内置条目：${providerText}`);
    }

    await page.locator(".settings-nav-item", { hasText: "诊断" }).click();
    await page.waitForSelector(".diagnostics-actions", { timeout: 10000 });
    await page.screenshot({ path: join(ARTIFACT_DIR, "settings-diagnostics.png") });
    await page.getByRole("button", { name: "返回对话", exact: true }).click();
    await page.waitForSelector(".view-tabs", { timeout: 10000 });

    log("上下文浮层结构与锚定");
    await page.goto(`${SERVER_BASE}/?popover=context`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".context-popover", { timeout: 30000 });
    const contextPopover = await page.evaluate(() => {
      const panel = document.querySelector(".context-popover");
      const meter = document.querySelector(".context-meter");
      if (!panel || !meter) throw new Error("缺少上下文浮层或触发器");
      const panelRect = panel.getBoundingClientRect();
      const meterRect = meter.getBoundingClientRect();
      return {
        rows: [...panel.querySelectorAll(".cp-row dt")].map((node) => node.textContent?.trim()),
        segments: panel.querySelectorAll(".cp-bar .cp-segment").length,
        width: Math.round(panelRect.width),
        radius: getComputedStyle(panel).borderRadius,
        gap: Math.round(meterRect.top - panelRect.bottom),
        header: panel.querySelector(".cp-head")?.textContent ?? "",
      };
    });
    for (const label of ["系统提示词", "工具定义", "对话消息"]) {
      if (!contextPopover.rows.includes(label)) {
        throw new Error(`上下文浮层缺少图例：${label}（${contextPopover.rows.join(", ")}）`);
      }
    }
    if (contextPopover.segments !== 3) {
      throw new Error(`上下文分段条数量异常：${contextPopover.segments}`);
    }
    if (contextPopover.width !== 264 || contextPopover.radius !== "16px") {
      throw new Error(`上下文浮层尺寸异常：${contextPopover.width}/${contextPopover.radius}`);
    }
    if (contextPopover.gap < 4 || contextPopover.gap > 16) {
      throw new Error(`上下文浮层未锚定在触发器上方：gap=${contextPopover.gap}`);
    }
    if (!contextPopover.header.includes("上下文已用") || !contextPopover.header.includes("68.4K")) {
      throw new Error(`上下文头部读数异常：${contextPopover.header}`);
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "context-popover.png") });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector(".context-popover"), null, {
      timeout: 5000,
    });

    log("快捷键 Ctrl+B 折叠侧边栏");
    await page.keyboard.press("Control+b");
    await page.waitForFunction(
      () => document.querySelector(".app")?.classList.contains("sidebar-collapsed"),
      null,
      { timeout: 5000 },
    );
    await page.keyboard.press("Control+b");

    log("窄屏抽屉");
    await page.setViewportSize({ width: 768, height: 800 });
    await page.getByRole("button", { name: "展开侧边栏" }).click();
    await page.waitForFunction(
      () => document.querySelector(".app")?.classList.contains("mobile-sidebar-open"),
      null,
      { timeout: 5000 },
    );
    await page.locator(".mobile-sidebar-backdrop").click({ position: { x: 600, y: 400 } });
    await page.waitForFunction(
      () => !document.querySelector(".app")?.classList.contains("mobile-sidebar-open"),
      null,
      { timeout: 5000 },
    );
    await page.setViewportSize({ width: 1280, height: 800 });

    log("四档模式菜单与完全访问确认");
    await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await page.locator(".mode-trigger").click();
    await page.waitForSelector(".mode-menu", { timeout: 10000 });
    const modeMenuText = await page.locator(".mode-menu").innerText();
    for (const label of ["计划模式", "变更前确认", "自主模式", "完全访问"]) {
      if (!modeMenuText.includes(label)) throw new Error(`模式菜单缺少：${label}`);
    }
    if (!modeMenuText.includes("在有风险时询问")) throw new Error("模式菜单缺少说明文案");
    await page.locator(".mode-menu-item", { hasText: "自主模式" }).click();
    await page.waitForFunction(
      () => document.querySelector(".mode-trigger-label")?.textContent === "自主模式",
      null,
      { timeout: 10000 },
    );
    if (await page.locator(".mode-menu").count()) throw new Error("选择模式后菜单未关闭");

    log("模式持久化：刷新后仍是自主模式");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await page.waitForFunction(
      () => document.querySelector(".mode-trigger-label")?.textContent === "自主模式",
      null,
      { timeout: 15000 },
    );

    log("完全访问必须二次确认，取消不改变模式");
    await page.locator(".mode-trigger").click();
    await page.waitForSelector(".mode-menu", { timeout: 10000 });
    await page.locator(".mode-menu-item", { hasText: "完全访问" }).click();
    await page.waitForSelector(".dialog-confirm", { timeout: 10000 });
    const fullAccessTitle = await page.locator(".dialog-confirm .dialog-head h2").innerText();
    if (!fullAccessTitle.includes("完全访问")) {
      throw new Error(`完全访问确认标题异常：${fullAccessTitle}`);
    }
    await page.getByRole("button", { name: "取消", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector(".dialog-confirm"), null, {
      timeout: 5000,
    });
    if ((await page.locator(".mode-trigger-label").innerText()) !== "自主模式") {
      throw new Error("取消完全访问后模式被改动");
    }

    log("确认后进入完全访问");
    await page.locator(".mode-trigger").click();
    await page.waitForSelector(".mode-menu", { timeout: 10000 });
    await page.locator(".mode-menu-item", { hasText: "完全访问" }).click();
    await page.waitForSelector(".dialog-confirm", { timeout: 10000 });
    const confirmButton = page.getByRole("button", { name: "确认启用", exact: true });
    if (!(await confirmButton.isDisabled())) throw new Error("未勾选风险确认时按钮应禁用");
    await page.locator(".dialog-ack input").check();
    await confirmButton.click();
    await page.waitForFunction(
      () => document.querySelector(".mode-trigger-label")?.textContent === "完全访问",
      null,
      { timeout: 10000 },
    );

    log("新会话继承工作区最近模式");
    await page.locator(".mode-trigger").click();
    await page.waitForSelector(".mode-menu", { timeout: 10000 });
    await page.locator(".mode-menu-item", { hasText: "自主模式" }).click();
    await page.waitForFunction(
      () => document.querySelector(".mode-trigger-label")?.textContent === "自主模式",
      null,
      { timeout: 10000 },
    );
    await page.keyboard.press("Control+n");
    await page.waitForFunction(
      () => document.querySelector(".mode-trigger-label")?.textContent === "自主模式",
      null,
      { timeout: 15000 },
    );
    await page.locator(".mode-trigger").click();
    await page.waitForSelector(".mode-menu", { timeout: 10000 });
    await page.locator(".mode-menu-item", { hasText: "变更前确认" }).click();
    await page.waitForFunction(
      () => document.querySelector(".mode-trigger-label")?.textContent === "变更前确认",
      null,
      { timeout: 10000 },
    );
    await page.screenshot({ path: join(ARTIFACT_DIR, "mode-menu.png") });

    log("计划面板默认收起并可展开");
    await page.goto(`${SERVER_BASE}/?panels=1`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".plan-panel", { timeout: 30000 });
    const collapsed = await page.evaluate(() => {
      const panel = document.querySelector(".plan-panel");
      if (!panel) throw new Error("缺少计划面板");
      return {
        height: Math.round(panel.getBoundingClientRect().height),
        text: panel.innerText,
        hasList: Boolean(panel.querySelector(".plan-list")),
        expanded: panel.querySelector(".plan-head")?.getAttribute("aria-expanded"),
      };
    });
    if (collapsed.height > 60) throw new Error(`计划收起高度过大：${collapsed.height}`);
    if (collapsed.hasList) throw new Error("计划默认收起时仍渲染完整列表");
    if (collapsed.expanded !== "false") throw new Error("计划 aria-expanded 未反映收起状态");
    if (!collapsed.text.includes("2/4") || !collapsed.text.includes("验证长会话性能")) {
      throw new Error(`计划收起摘要异常：${collapsed.text}`);
    }
    await page.locator(".plan-head").click();
    await page.waitForSelector(".plan-panel .plan-meter", { timeout: 5000 });
    const expanded = await page.evaluate(() => {
      const panel = document.querySelector(".plan-panel");
      return {
        height: Math.round(panel.getBoundingClientRect().height),
        items: panel.querySelectorAll(".plan-item").length,
      };
    });
    if (expanded.height <= collapsed.height) throw new Error("展开后计划面板没有变高");
    if (expanded.items !== 4) throw new Error(`展开后计划条目数异常：${expanded.items}`);
    await page.screenshot({ path: join(ARTIFACT_DIR, "plan-expanded.png") });

    log("DSH 四段式状态栏读数与明细");
    await page.goto(`${SERVER_BASE}/?visual=1`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".statusbar .stat-pill", { timeout: 30000 });
    // The recent-turn pill is fed by a later view update than the static
    // fixture skeleton; wait for the full reading instead of sampling once.
    const statusReadings = ["2 轮 2 步", "102 tok/s", "1.7M tok", "缓存命中 93%", "310 tok", "2%"];
    await page.waitForFunction(
      (readings) => {
        const text = document.querySelector(".statusbar")?.innerText ?? "";
        return readings.every((reading) => text.includes(reading));
      },
      statusReadings,
      { timeout: 15000 },
    );
    const statusbar = await page.locator(".statusbar").innerText();
    for (const reading of statusReadings) {
      if (!statusbar.includes(reading)) {
        throw new Error(`状态栏缺少读数：${reading}（实际：${statusbar.replace(/\n/g, " | ")}）`);
      }
    }
    await page.locator(".stat-pill.activity").click();
    await page.waitForSelector(".stat-popover", { timeout: 5000 });
    const statDetails = await page.locator(".stat-popover").innerText();
    if (!statDetails.includes("模型用时") || !statDetails.includes("工具调用用时")) {
      throw new Error(`会话明细缺少工时：${statDetails}`);
    }
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector(".stat-popover"), null, {
      timeout: 5000,
    });
    await page.locator(".stat-pill.usage").click();
    await page.waitForSelector(".stat-popover", { timeout: 5000 });
    const usageDetails = await page.locator(".stat-popover").innerText();
    for (const label of ["缓存命中", "未缓存输入", "缓存读", "缓存写", "输出", "总计"]) {
      if (!usageDetails.includes(label)) throw new Error(`用量明细缺少：${label}`);
    }
    await page.keyboard.press("Escape");
    await page.screenshot({ path: join(ARTIFACT_DIR, "statusbar-stats.png") });

    log("会话跟随底部与回到底部");
    await page.goto(`${SERVER_BASE}/?perf=40`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conversation .turn-divider", { timeout: 30000 });
    // Fixture rows grow after first paint (content-visibility + async view
    // updates), so wait until the tail-follow intent has settled at the floor.
    await page.waitForFunction(
      () => {
        const element = document.querySelector(".conversation");
        if (!element) return false;
        const floor = element.scrollHeight - element.clientHeight;
        return floor >= 100 && floor - element.scrollTop <= 30;
      },
      null,
      { timeout: 10000 },
    );
    const initialScroll = await page.evaluate(() => {
      const element = document.querySelector(".conversation");
      return { top: element.scrollTop, floor: element.scrollHeight - element.clientHeight };
    });
    if (initialScroll.top < initialScroll.floor - 30) {
      throw new Error(`会话未默认跟随底部：${JSON.stringify(initialScroll)}`);
    }
    await page.evaluate(() => {
      const element = document.querySelector(".conversation");
      element.scrollTop = 0;
      element.dispatchEvent(new Event("scroll", { bubbles: true }));
    });
    await page.waitForSelector(".jump-to-bottom", { timeout: 5000 });
    await page.locator(".jump-to-bottom").click();
    await page.waitForFunction(
      () => {
        const element = document.querySelector(".conversation");
        return element && element.scrollHeight - element.clientHeight - element.scrollTop <= 30;
      },
      null,
      { timeout: 5000 },
    );
    if ((await page.locator(".jump-to-bottom").count()) !== 0) {
      throw new Error("回到底部后按钮未消失");
    }

    await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await page.screenshot({ path: join(ARTIFACT_DIR, "final.png") });
    log("PASS：Phase 12 UX E2E 全部通过");
  } catch (error) {
    log(`FAIL：${error?.stack ?? error}`);
    const pages = browser?.contexts().flatMap((context) => context.pages()) ?? [];
    if (pages[0]) {
      await pages[0].screenshot({ path: join(ARTIFACT_DIR, "failure.png") }).catch(() => undefined);
    }
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => undefined);
    killTree(server);
    killTree(mock);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        await rm(RUN_DIR, { recursive: true, force: true });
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
