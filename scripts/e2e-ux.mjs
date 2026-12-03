#!/usr/bin/env node
/**
 * Phase 5 UX E2E: workspace tree, active archive/restore, context menu,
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
        ...process.env,
        PORT: String(SERVER_PORT),
        ZCODE_SERVER_WORKSPACE: WORKSPACE_DIR,
        ZCODE_DATA_BASE_DIR: DATA_DIR,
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

    log("添加、切换、移除第二个工作区");
    await page.getByRole("button", { name: "添加工作区" }).click();
    await page.getByPlaceholder("D:/projects/demo").fill(WORKSPACE_TWO.replace(/\\/g, "/"));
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
    for (const label of ["模型与 Provider", "关于", "诊断"]) {
      if (!(await page.locator(".settings-nav-item", { hasText: label }).count())) {
        throw new Error(`设置导航缺少：${label}`);
      }
    }
    await page.locator(".settings-nav-item", { hasText: "关于" }).click();
    await page.waitForSelector(".about-card .about-row", { timeout: 10000 });
    await page.locator(".settings-nav-item", { hasText: "诊断" }).click();
    await page.waitForSelector(".diagnostics-actions", { timeout: 10000 });
    await page.screenshot({ path: join(ARTIFACT_DIR, "settings-diagnostics.png") });
    await page.getByRole("button", { name: "返回对话", exact: true }).click();
    await page.waitForSelector(".view-tabs", { timeout: 10000 });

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

    await page.screenshot({ path: join(ARTIFACT_DIR, "final.png") });
    log("PASS：Phase 5 UX E2E 全部通过");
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
