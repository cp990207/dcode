#!/usr/bin/env node
/**
 * Phase 12 Provider E2E: first launch with no Provider must still connect,
 * then the UI creates a template-less custom Provider (protocol + URL + key +
 * model + thinking), sends a message, tests connectivity and edits models;
 * finally a template Provider is created with only an API key to prove the
 * template flow stays minimal and its protocol is read-only.
 *
 * Run: bash scripts/e2e-provider.sh
 */
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildDcodeRuntimeEnv } from "../workbench/apps/dcode-desktop/src/dcode-runtime-env.mjs";
import { desktopTestEnv } from "./lib/desktop-test-env.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
const DIST = join(WC, "apps", "dcode-ui", "dist");
const RUN_ROOT = join(ROOT, "workbench", ".work", "e2e-provider");
const RUN_DIR = join(RUN_ROOT, `run-${Date.now()}`);
const DATA_DIR = join(RUN_DIR, "data");
const WORKSPACE_DIR = join(RUN_DIR, "workspace");
const ARTIFACT_DIR = join(ROOT, "artifacts", "p12", "provider-e2e");
const LOG_PATH = join(ARTIFACT_DIR, "e2e-provider.log");
const MOCK_PORT = 18060;
const SERVER_PORT = 18061;
const MOCK_BASE = `http://127.0.0.1:${MOCK_PORT}`;
const SERVER_BASE = `http://127.0.0.1:${SERVER_PORT}`;
const PROVIDER_CONFIG = join(DATA_DIR, ".zcode", "v2", "provider_config.json");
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

async function readProviderConfig() {
  const raw = JSON.parse(await readFile(PROVIDER_CONFIG, "utf8"));
  return raw?.config ?? raw;
}

function findProvider(config, name) {
  const rules = config?.providerConfigRules?.providerRules ?? [];
  return rules.find((rule) => rule.providerName === name);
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
  await mkdir(ARTIFACT_DIR, { recursive: true });
  await writeFile(join(WORKSPACE_DIR, "README.md"), "# Provider workspace\n");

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
        "Provider E2E reply.",
      ],
      { cwd: ROOT, env: process.env },
    );
    await new Promise((resolve) => setTimeout(resolve, 1500));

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

    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.setDefaultTimeout(12000);
    await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });

    log("无 Provider 首次启动：必须直接进入已连接状态");
    const started = Date.now();
    await page.waitForSelector(".conn-state.connected", { timeout: 15000 });
    const connectMs = Date.now() - started;
    if (connectMs > 12000) throw new Error(`无 Provider 首次连接耗时 ${connectMs}ms，超过 12s`);
    const initialState = await page.evaluate(() => ({
      state: document.querySelector(".conn-state")?.textContent ?? "",
      topbar: document.querySelector(".subtitle")?.textContent ?? "",
      cta: document.querySelector(".session-cta")?.textContent ?? "",
      reconnect: document.querySelector(".reconnect-banner")?.textContent ?? "",
    }));
    if (!initialState.state.includes("已连接")) {
      throw new Error(`空 Provider 未进入已连接：${JSON.stringify(initialState)}`);
    }
    if (!initialState.cta.includes("还没有可用的模型 Provider")) {
      throw new Error(`缺少无 Provider 引导：${JSON.stringify(initialState)}`);
    }
    if (initialState.reconnect) throw new Error(`空 Provider 出现重连横幅：${initialState.reconnect}`);
    log(`首次连接 ${connectMs}ms，等待 3s 确认不再重连`);
    await page.waitForTimeout(3000);
    const afterWait = await page.evaluate(() => ({
      state: document.querySelector(".conn-state")?.textContent ?? "",
      reconnect: document.querySelector(".reconnect-banner")?.textContent ?? "",
    }));
    if (!afterWait.state.includes("已连接") || afterWait.reconnect) {
      throw new Error(`空 Provider 连接不稳定：${JSON.stringify(afterWait)}`);
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "empty-provider.png") });

    log("设置页加载内置模板（不依赖会话）");
    await page.locator(".footer-button", { hasText: "设置" }).click();
    await page.waitForSelector(".settings-layout", { timeout: 10000 });
    await page.locator(".settings-nav-item", { hasText: "模型" }).click();
    await page.getByRole("button", { name: "添加 Provider", exact: true }).click();
    await page.waitForFunction(
      () => document.querySelectorAll(".provider-template-select select option").length >= 30,
      null,
      { timeout: 20000 },
    );
    const templateCount = await page.locator(".provider-template-select select option").count();
    const templateSummary = await page.locator(".provider-template-summary").innerText();
    if (templateCount < 30) throw new Error(`模板数量不足：${templateCount}`);
    if (!templateSummary.includes("获取 API Key")) {
      throw new Error(`模板摘要缺少获取 Key 链接：${templateSummary}`);
    }
    log(`模板加载：${templateCount} 个，摘要 ${templateSummary.split("\n")[0]}`);

    log("自定义 Provider：协议 / URL / Key / 模型 / 思考");
    await page.waitForSelector(".provider-create-mode", { timeout: 10000 });
    await page.locator(".provider-mode", { hasText: "自定义 API" }).click();
    await page.waitForSelector('.provider-create-panel[data-mode="custom"] .provider-form', {
      state: "visible",
      timeout: 5000,
    });

    const draft = page.locator('.provider-create-panel[data-mode="custom"] .provider-form');
    await draft.locator("label", { hasText: "显示名称" }).locator("input").fill("E2E 自定义");
    await draft.locator("label", { hasText: "API 协议" }).locator("select").selectOption("anthropic-messages");
    await draft.locator("label", { hasText: "Base URL" }).locator("input").fill(MOCK_BASE);
    await draft.locator("label", { hasText: "API Key（可留空暂存）" }).locator("input").fill("mock-key");
    const modelDraft = draft.locator(".provider-model-draft").first();
    await modelDraft.locator("label", { hasText: "模型 ID" }).locator("input").fill("probe-model");
    await modelDraft.locator(".model-thinking-switch input").check();
    await modelDraft.locator("label", { hasText: "思考等级" }).locator("input").fill("low, high");
    await modelDraft.locator("details.model-draft-advanced summary").click();
    await modelDraft
      .locator("label", { hasText: "请求映射" })
      .locator("select")
      .selectOption("anthropic-effort");
    await modelDraft.locator("label", { hasText: "上下文窗口" }).locator("input").fill("256000");
    await modelDraft.locator("label", { hasText: "最大输出 tokens" }).locator("input").fill("64000");
    await page.screenshot({ path: join(ARTIFACT_DIR, "custom-provider-draft.png") });

    await page.getByRole("button", { name: "创建自定义 Provider", exact: true }).click();
    await page.waitForFunction(
      () => !document.querySelector(".provider-create"),
      null,
      { timeout: 30000 },
    );
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll(".provider-name")].some(
          (node) => node.textContent?.trim() === "E2E 自定义",
        ),
      null,
      { timeout: 20000 },
    );
    log("Provider 已创建，回到对话并等待会话就绪");
    await page.getByRole("button", { name: "返回对话", exact: true }).click();
    await page.waitForSelector('.app[data-session-state="ready"]', { timeout: 30000 });

    log("发送消息，验证自定义端点真实可用");
    await page.locator(".composer textarea").fill("你好，Provider E2E");
    await page.locator("button.send-button").click();
    await page.waitForFunction(
      (text) => document.body.innerText.includes(text),
      "Provider E2E reply.",
      { timeout: 30000 },
    );
    await page.screenshot({ path: join(ARTIFACT_DIR, "custom-provider-reply.png") });

    log("落盘校验：协议 / URL / 模型 / 思考等级");
    const persisted = await readProviderConfig();
    const providerRule = findProvider(persisted, "E2E 自定义");
    if (!providerRule) {
      throw new Error(`Provider 未落盘：${JSON.stringify(persisted?.providerConfigRules ?? {})}`);
    }
    if (providerRule.config?.api?.type !== "anthropic-messages") {
      throw new Error(`协议未落盘：${JSON.stringify(providerRule.config?.api)}`);
    }
    if (providerRule.config?.api?.baseUrl !== MOCK_BASE) {
      throw new Error(`Base URL 未落盘：${providerRule.config?.api?.baseUrl}`);
    }
    if (!providerRule.config?.personalModelIds?.includes("probe-model")) {
      throw new Error(`模型成员未落盘：${JSON.stringify(providerRule.config?.personalModelIds)}`);
    }
    const modelRules = persisted?.modelConfigRules?.providerModelRules ?? [];
    const modelRule = modelRules.find(
      (rule) => rule.providerId === providerRule.providerId && rule.modelId === "probe-model",
    );
    if (!modelRule) throw new Error("模型规则未落盘");
    const levels = modelRule.config?.optionSpecs?.reasoningLevel?.values ?? [];
    if (!levels.includes("low") || !levels.includes("high")) {
      throw new Error(`思考等级未落盘：${JSON.stringify(levels)}`);
    }
    if (modelRule.config?.properties?.contextWindow !== 256000) {
      throw new Error(`上下文窗口未落盘：${JSON.stringify(modelRule.config?.properties)}`);
    }
    if (modelRule.config?.optionSpecs?.maxOutputTokens?.max !== 64000) {
      throw new Error(`输出上限未落盘：${JSON.stringify(modelRule.config?.optionSpecs)}`);
    }

    log("Provider 编辑：测试连接、改思考等级、加删模型");
    await page.locator(".footer-button", { hasText: "设置" }).click();
    await page.waitForSelector(".settings-layout", { timeout: 10000 });
    await page.locator(".settings-nav-item", { hasText: "模型" }).click();
    await page.locator(".provider-summary", { hasText: "E2E 自定义" }).click();
    await page.waitForSelector(".provider-editor", { timeout: 10000 });
    const editorLayout = await page.evaluate(() => {
      const content = document.querySelector(".settings-content");
      const checkbox = document.querySelector(".provider-model-summary input[type=checkbox]");
      return {
        scrollWidth: content?.scrollWidth ?? 0,
        clientWidth: content?.clientWidth ?? 0,
        checkboxWidth: checkbox?.getBoundingClientRect().width ?? 0,
      };
    });
    if (editorLayout.scrollWidth > editorLayout.clientWidth + 2) {
      throw new Error(`Provider 编辑器横向溢出：${JSON.stringify(editorLayout)}`);
    }
    if (editorLayout.checkboxWidth > 24) {
      throw new Error(`模型启用复选框被拉伸：${editorLayout.checkboxWidth}px`);
    }
    const modelRow = page.locator(".provider-model-row", { hasText: "probe-model" });
    await modelRow.getByRole("button", { name: "测试", exact: true }).click();
    await page.waitForFunction(
      () => document.querySelector(".provider-form-notice")?.textContent?.includes("连接成功"),
      null,
      { timeout: 35000 },
    );

    await modelRow.getByRole("button", { name: "模型选项 probe-model" }).click();
    await modelRow.locator("label", { hasText: "思考等级" }).locator("input").fill("low, high, max");
    await modelRow.getByRole("button", { name: "保存模型", exact: true }).click();
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll(".provider-model-row")].some(
          (row) =>
            row.textContent?.includes("probe-model") &&
            row.textContent?.includes("low · high · max"),
        ),
      null,
      { timeout: 15000 },
    );

    await page.getByRole("button", { name: "添加模型", exact: true }).click();
    const newModel = page.locator(".provider-model-new");
    await newModel.locator("label", { hasText: "模型 ID" }).locator("input").fill("probe-model-2");
    await newModel.getByRole("button", { name: "添加", exact: true }).click();
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll(".provider-model-toggle code")].some(
          (node) => node.textContent?.trim() === "probe-model-2",
        ),
      null,
      { timeout: 15000 },
    );
    await page.getByRole("button", { name: "删除模型 probe-model-2" }).click();
    await page.waitForFunction(
      () =>
        ![...document.querySelectorAll(".provider-model-toggle code")].some(
          (node) => node.textContent?.trim() === "probe-model-2",
        ),
      null,
      { timeout: 15000 },
    );

    log("测试连接失败必须给出可读原因");
    const baseUrlInput = page
      .locator(".provider-editor-basic label", { hasText: "Base URL" })
      .locator("input");
    await baseUrlInput.fill("http://127.0.0.1:9");
    await page.getByRole("button", { name: "保存 Provider", exact: true }).click();
    await page.waitForFunction(
      () => document.querySelector(".provider-form-notice")?.textContent?.includes("已保存"),
      null,
      { timeout: 15000 },
    );
    const failedRow = page.locator(".provider-model-row", { hasText: "probe-model" });
    await failedRow.getByRole("button", { name: "测试", exact: true }).click();
    await page.waitForFunction(
      () => {
        const errors = [...document.querySelectorAll(".provider-form-error")];
        return errors.some((node) => node.textContent?.includes("连接失败"));
      },
      null,
      { timeout: 35000 },
    );
    await page.screenshot({ path: join(ARTIFACT_DIR, "connectivity-failure.png") });

    await baseUrlInput.fill(MOCK_BASE);
    await page.getByRole("button", { name: "保存 Provider", exact: true }).click();
    await page.waitForFunction(
      () => document.querySelector(".provider-form-notice")?.textContent?.includes("已保存"),
      null,
      { timeout: 15000 },
    );
    await page.screenshot({ path: join(ARTIFACT_DIR, "provider-editor.png") });

    const restored = await readProviderConfig();
    const restoredProvider = findProvider(restored, "E2E 自定义");
    if (restoredProvider?.config?.api?.baseUrl !== MOCK_BASE) {
      throw new Error(`Base URL 未恢复：${JSON.stringify(restoredProvider?.config?.api)}`);
    }

    log("模板创建：只填 API Key，协议只读");
    await page.getByRole("button", { name: "添加 Provider", exact: true }).click();
    await page.waitForSelector(".provider-create", { timeout: 10000 });
    const createCard = page.locator(".provider-create");
    if (await createCard.locator("details.provider-advanced").evaluate((node) => node.open)) {
      throw new Error("模板高级设置不应默认展开");
    }
    await createCard.locator(".provider-template-select select").selectOption("deepseek");
    const templateCard = await createCard.locator(".provider-template-summary").innerText();
    if (!templateCard.includes("api.deepseek.com/anthropic")) {
      throw new Error(`模板摘要缺少端点：${templateCard}`);
    }
    if (
      await createCard
        .locator('.provider-create-panel[data-mode="template"] label', { hasText: "显示名称" })
        .isVisible()
    ) {
      throw new Error("模板模式不应在首屏暴露显示名称");
    }
    const createKeyInput = createCard.locator(".provider-key-label input");
    await createKeyInput.fill("sk-template-e2e");
    await createCard.locator(".secret-toggle").click();
    if ((await createKeyInput.getAttribute("type")) !== "text") {
      throw new Error("API Key 显示切换失败");
    }
    await createCard.locator(".provider-template-select select").selectOption("kimi-code-cn");
    if ((await createKeyInput.inputValue()) !== "") {
      throw new Error("切换模板后 API Key 未清空，可能串用厂商 Key");
    }
    if ((await createKeyInput.getAttribute("type")) !== "password") {
      throw new Error("切换模板后 API Key 未恢复隐藏状态");
    }
    await createCard.locator(".provider-template-select select").selectOption("deepseek");
    await createKeyInput.fill("sk-template-e2e");
    await page.getByRole("button", { name: "添加 Provider", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector(".provider-create"), null, {
      timeout: 30000,
    });
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll(".provider-name")].some(
          (node) => node.textContent?.trim() === "DeepSeek",
        ),
      null,
      { timeout: 20000 },
    );
    await page.locator(".provider-summary", { hasText: "DeepSeek" }).click();
    await page.waitForSelector(".provider-editor", { timeout: 10000 });
    const templateEditor = await page.locator(".provider-editor").innerText();
    if (!templateEditor.includes("协议 · Anthropic 协议")) {
      throw new Error(`模板编辑器缺少只读协议说明：${templateEditor}`);
    }
    if (
      await page
        .locator(".provider-editor-basic label", { hasText: "API 协议" })
        .locator("select")
        .count()
    ) {
      throw new Error("模板 Provider 不应暴露协议选择");
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "template-provider-editor.png") });

    log("模板 Provider：Key 更换 / 撤销清除 / 清除落盘");
    const replacementKey = "sk-template-e2e-replaced";
    await page.getByRole("button", { name: "更换 API Key", exact: true }).click();
    const editorKeyInput = page.locator(".provider-key-field input");
    await editorKeyInput.fill(replacementKey);
    await page.getByRole("button", { name: "保存 Provider", exact: true }).click();
    await page.waitForFunction(
      () => document.querySelector(".provider-form-notice")?.textContent?.includes("已保存"),
      null,
      { timeout: 15000 },
    );
    await page.getByLabel("已保存的 API Key").waitFor({ state: "visible", timeout: 10000 });
    const replacedConfig = findProvider(await readProviderConfig(), "DeepSeek");
    if (replacedConfig?.config?.access?.apiKey !== replacementKey) {
      throw new Error("更换后的 API Key 未正确落盘");
    }
    if (
      await page.evaluate(
        (secret) => [...document.querySelectorAll("input")].some((input) => input.value === secret),
        replacementKey,
      )
    ) {
      throw new Error("完整 API Key 仍留在 DOM 输入框中");
    }

    await page.getByRole("button", { name: "清除 API Key", exact: true }).click();
    await page.getByRole("button", { name: "撤销", exact: true }).click();
    await page.getByLabel("已保存的 API Key").waitFor({ state: "visible", timeout: 10000 });
    const undoClearConfig = findProvider(await readProviderConfig(), "DeepSeek");
    if (undoClearConfig?.config?.access?.apiKey !== replacementKey) {
      throw new Error("撤销清除后 API Key 不应变化");
    }

    await page.getByRole("button", { name: "清除 API Key", exact: true }).click();
    await page.getByRole("button", { name: "保存 Provider", exact: true }).click();
    await page.waitForFunction(
      () => document.querySelector(".provider-form-notice")?.textContent?.includes("已保存"),
      null,
      { timeout: 15000 },
    );
    const clearedConfig = findProvider(await readProviderConfig(), "DeepSeek");
    if (clearedConfig?.config?.access?.apiKey !== undefined) {
      throw new Error("清除后的 API Key 仍留在 provider_config.json");
    }

    await page.locator(".provider-editor-danger summary").click();
    await page.getByRole("button", { name: "删除 Provider", exact: true }).click();
    await page.getByRole("button", { name: "确认删除", exact: true }).click();
    await page.waitForFunction(
      () =>
        ![...document.querySelectorAll(".provider-name")].some(
          (node) => node.textContent?.trim() === "DeepSeek",
        ),
      null,
      { timeout: 20000 },
    );

    log("PASS：Phase 12 Provider E2E 全部通过");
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
