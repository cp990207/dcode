#!/usr/bin/env node
/**
 * Phase 3 visual baseline: isolated dcode server + fixtures, deterministic
 * screenshots, SHA-256 comparison.
 *
 * Update: bash scripts/e2e-visual.sh --update
 * Check:  bash scripts/e2e-visual.sh
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildDcodeRuntimeEnv } from "../workbench/apps/dcode-desktop/src/dcode-runtime-env.mjs";
import { desktopTestEnv } from "./lib/desktop-test-env.mjs";
import { launchE2EBrowser } from "./lib/launch-browser.mjs";
import { installMockChatClient } from "./e2e-ux/chat-fixture.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
const DIST = join(WC, "apps", "dcode-ui", "dist");
const VISUAL_ROOT = process.env.DCODE_VISUAL_RUN_ROOT
  ? resolve(process.env.DCODE_VISUAL_RUN_ROOT)
  : join(ROOT, "workbench", ".work", "visual");
const RUN_DIR = join(VISUAL_ROOT, `run-${Date.now()}`);
const DATA_DIR = join(RUN_DIR, "data");
const WORKSPACE_DIR = join(RUN_DIR, "workspace");
const ARTIFACT_ROOT = process.env.DCODE_VISUAL_ARTIFACT_ROOT
  ? resolve(process.env.DCODE_VISUAL_ARTIFACT_ROOT)
  : join(ROOT, "artifacts", "visual");
const BASELINE_DIR = process.env.DCODE_VISUAL_BASELINE_DIR
  ? resolve(process.env.DCODE_VISUAL_BASELINE_DIR)
  : join(ARTIFACT_ROOT, "baseline");
const CURRENT_DIR = process.env.DCODE_VISUAL_CURRENT_DIR
  ? resolve(process.env.DCODE_VISUAL_CURRENT_DIR)
  : join(ARTIFACT_ROOT, "current");
const MANIFEST_PATH = join(ROOT, "docs", "visual-baseline.json");
const SERVER_PORT = 18031;
const SERVER_BASE = `http://127.0.0.1:${SERVER_PORT}`;
const UPDATE = process.argv.includes("--update");
const requireWc = createRequire(pathToFileURL(join(WC, "package.json")));
const { PNG } = requireWc("pngjs");

const VIEWPORTS = [
  { label: "desktop", width: 1280, height: 800 },
  { label: "narrow", width: 768, height: 900 },
];
const THEMES = ["light", "dark"];
const TARGETS = [
  { name: "modern-shell", path: "/", selector: ".app", connected: true },
  { name: "composer-focus", path: "/", selector: ".composer", connected: true, focusComposer: true },
  { name: "chat", path: "/?visual=1", selector: ".conversation", readyText: "请检查 README", scrollTop: 0 },
  { name: "tool-process", path: "/?visual=tools", selector: ".conversation", readyText: "测试正在运行", scrollTop: 0 },
  { name: "tool-liveness", path: "/?visual=tool-liveness", selector: ".conversation", readyText: "并行检查发布状态", scrollTop: 0, expandFirstTool: true },
  { name: "tool-background", path: "/?visual=tool-background", selector: ".conversation", readyText: "后台 Bash", scrollTop: 0, expandFirstTool: true, expandFirstBackground: true },
  { name: "tool-error", path: "/?visual=tool-error", selector: ".conversation", readyText: "写入失败", scrollTop: 0, expandTools: true },
  { name: "reasoning", path: "/?visual=reasoning", selector: ".conversation", readyText: "为什么思考过程会突然出现", scrollTop: 0, expandReasoning: true },
  { name: "panels", path: "/?panels=1", selector: ".main" },
  { name: "diff-unified", path: "/?diff=1", selector: ".diff", mode: "unified" },
  { name: "diff-split", path: "/?diff=1", selector: ".diff", mode: "split" },
  { name: "diff-large", path: "/?diff=large", selector: ".diff" },
  { name: "palette", path: "/", selector: ".command-palette", palette: true },
  { name: "context-popover", path: "/?popover=context", selector: ".session-insights-popover" },
  { name: "subagents-panel", path: "/?popover=subagents", selector: ".session-insights-popover" },
  { name: "context-timeline", path: "/?visual=timeline", selector: ".context-timeline-view" },
  { name: "task-dock", path: "/?visual=tasks", selector: ".task-dock" },
  { name: "model-menu", path: "/?popover=model", selector: ".model-popover", connected: true },
  { name: "slash-menu", path: "/", selector: ".composer-command-menu", slash: true, connected: true },
  { name: "mode-menu", path: "/?popover=mode", selector: ".mode-menu", connected: true },
  { name: "plan-collapsed", path: "/?panels=1", selector: ".plan-panel" },
  { name: "plan-expanded", path: "/?panels=1&expanded=1", selector: ".plan-panel" },
  { name: "statusbar-stats", path: "/?visual=statusbar", selector: ".statusbar" },
  { name: "statusbar-runtime", path: "/?visual=statusbar-running", selector: ".statusbar" },
  { name: "chat-home", path: "/?chatVisual=home", selector: ".chat-home", chatMock: true },
  { name: "chat-thread", path: "/?chatVisual=thread", selector: ".chat-thread", chatMock: true, readyText: "云城美术馆", suppressComposerHalo: true },
  { name: "chat-sources", path: "/?chatVisual=thread", selector: ".chat-source-drawer", waitSelector: ".chat-citation", chatMock: true, readyText: "云城美术馆", openSources: true },
];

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
  return launchE2EBrowser({ chromium, log });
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
              api: { type: "anthropic-messages", baseUrl: "http://127.0.0.1:18000" },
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
          {
            providerId: "mock",
            modelId: "mock-model-2",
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

async function capture(page, target, theme, viewport, directory) {
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  await page.evaluate((nextTheme) => {
    document.documentElement.dataset.theme = nextTheme;
  }, theme);
  await page.evaluate(() => document.fonts.ready);
  // Machine-local identity and Git metadata are intentionally verified by UX
  // tests, but must not make visual baselines depend on the runner account or
  // on whether the temporary workspace lives inside a Git repository.
  await page.addStyleTag({
    content: ".mode-rail-avatar,.home-context-row [data-context=\"branch\"]{visibility:hidden!important}",
  });
  await page.waitForTimeout(300);
  if (target.focusComposer) {
    await page.locator(".composer textarea").focus();
    await page.waitForTimeout(220);
  }
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  if (target.suppressComposerHalo) {
    await page.addStyleTag({ content: ".chat-composer{box-shadow:none!important;border-color:var(--border-subtle)!important}" });
  }
  if (target.scrollTop === 0) {
    await page.addStyleTag({ content: ".jump-to-bottom{display:none!important}" });
    await page.evaluate(() => {
      const conversation = document.querySelector(".conversation");
      if (conversation) conversation.scrollTop = 0;
    });
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
  }
  const buffer = await page.locator(target.selector).screenshot({
    animations: "disabled",
    caret: "hide",
  });
  const name = `${target.name}-${theme}-${viewport.label}.png`;
  await writeFile(join(directory, name), buffer);
  // Hash decoded RGBA pixels: Chromium's PNG encoder can emit different
  // compression for identical pixels, which made byte hashes flaky.
  const png = PNG.sync.read(buffer);
  const hash = createHash("sha256");
  hash.update(`${png.width}x${png.height}:`);
  hash.update(png.data);
  return { name, sha256: hash.digest("hex") };
}

/**
 * Compare decoded RGBA pixels with a small antialiasing tolerance. Exact
 * hashes flake on rounded borders/shadows where Chromium varies the last
 * 1–2 channel values between rasterizations.
 */
function comparePng(expectedBuffer, actualBuffer, tolerance = 2, maxRatio = 0.001) {
  const expected = PNG.sync.read(expectedBuffer);
  const actual = PNG.sync.read(actualBuffer);
  if (expected.width !== actual.width || expected.height !== actual.height) {
    return {
      ok: false,
      differing: Infinity,
      maxDiff: Infinity,
      ratio: Infinity,
      reason: `size ${expected.width}x${expected.height} != ${actual.width}x${actual.height}`,
    };
  }
  let differing = 0;
  let maxDiff = 0;
  const a = expected.data;
  const b = actual.data;
  for (let i = 0; i < a.length; i += 4) {
    const diff = Math.max(
      Math.abs(a[i] - b[i]),
      Math.abs(a[i + 1] - b[i + 1]),
      Math.abs(a[i + 2] - b[i + 2]),
      Math.abs(a[i + 3] - b[i + 3]),
    );
    if (diff > tolerance) differing += 1;
    if (diff > maxDiff) maxDiff = diff;
  }
  const ratio = differing / (expected.width * expected.height);
  return { ok: ratio <= maxRatio, differing, maxDiff, ratio };
}

async function run() {
  required(join(DIST, "index.html"), "先运行 bash scripts/build-dcode-ui.sh");
  required(join(WC, "packages", "server", "dist", "entry-http.js"), "先构建 ZCode Server");

  for (const entry of await readdir(VISUAL_ROOT).catch(() => [])) {
    if (entry.startsWith("run-")) {
      await rm(join(VISUAL_ROOT, entry), { recursive: true, force: true }).catch(() => undefined);
    }
  }
  await rm(CURRENT_DIR, { recursive: true, force: true });
  if (UPDATE) await rm(BASELINE_DIR, { recursive: true, force: true });
  await mkdir(join(DATA_DIR, ".zcode", "v2"), { recursive: true });
  await mkdir(WORKSPACE_DIR, { recursive: true });
  await mkdir(CURRENT_DIR, { recursive: true });
  if (UPDATE) await mkdir(BASELINE_DIR, { recursive: true });
  await writeFile(join(WORKSPACE_DIR, "README.md"), "# dcode visual fixture\n");
  await writeFile(
    join(DATA_DIR, ".zcode", "v2", "provider_config.json"),
    `${JSON.stringify(mockProviderConfig(), null, 2)}\n`,
  );

  let server;
  let browser;
  const results = [];
  try {
    server = startProcess(
      "server",
      process.execPath,
      [join(WC, "packages", "server", "dist", "entry-http.js")],
      {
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
      },
    );
    await waitForHttp(`${SERVER_BASE}/api/server-info`, 30000, "dcode server");

    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(15000);
    let chatMockInstalled = false;

    for (const target of TARGETS) {
      log(`采集 ${target.name}: ${target.path}`);
      if (target.chatMock && !chatMockInstalled) {
        await page.addInitScript(installMockChatClient);
        chatMockInstalled = true;
      }
      await page.goto(`${SERVER_BASE}${target.path}`, { waitUntil: "domcontentloaded" });
      if (target.palette || target.connected) {
        await page.waitForSelector(".statusbar .conn-state.connected", { timeout: 30000 });
        await page.waitForSelector('.app[data-session-state="ready"]', { timeout: 30000 });
      }
      if (target.palette) {
        await page.keyboard.press("Control+K");
        await page.waitForSelector(".command-palette", { timeout: 10000 });
      } else if (target.slash) {
        await page.locator(".composer textarea").fill("/");
        await page.waitForSelector(".composer-command-menu", { timeout: 10000 });
        await page.waitForTimeout(800);
      } else {
        await page.waitForSelector(target.waitSelector ?? target.selector, { timeout: 30000 });
      }
      if (target.readyText) {
        await page.waitForFunction(
          (text) => document.body.innerText.includes(text),
          target.readyText,
          { timeout: 30000 },
        );
      }
      if (target.openSources) {
        await page.locator(".chat-citation").first().click();
        await page.waitForSelector(".chat-source-drawer", { timeout: 10000 });
      }
      if (target.mode === "split") {
        await page.locator(".diff-mode button", { hasText: "并排" }).click();
        await page.waitForSelector(".diff-split-row", { timeout: 5000 });
      }
      if (target.expandTools) {
        await page.locator(".tool-group-head").first().click();
        await page.waitForSelector(".tool-group-body", { timeout: 5000 });
      }
      if (target.expandFirstTool) {
        const head = page.locator(".tool-group-body .tool-head").first();
        if ((await head.getAttribute("aria-expanded")) !== "true") await head.click();
        await page.waitForSelector(".tool-group-body .tool-body", { timeout: 5000 });
      }
      if (target.expandFirstBackground) {
        const head = page.locator(".tool-background-head").first();
        if ((await head.getAttribute("aria-expanded")) !== "true") await head.click();
        await page.waitForSelector(".tool-background-output-text", { timeout: 5000 });
      }
      if (target.expandReasoning) {
        const toggle = page.locator(".reasoning-toggle").first();
        if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
        await page.waitForSelector(".reasoning-body", { timeout: 5000 });
      }
      await page.addStyleTag({
        content:
          "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}",
      });

      for (const viewport of VIEWPORTS) {
        for (const theme of THEMES) {
          const directory = UPDATE ? BASELINE_DIR : CURRENT_DIR;
          const result = await capture(page, target, theme, viewport, directory);
          results.push({
            ...result,
            target: target.name,
            theme,
            viewport: viewport.label,
          });
        }
      }
    }
  } finally {
    if (browser) await browser.close().catch(() => undefined);
    killTree(server);
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await rm(RUN_DIR, { recursive: true, force: true }).catch(() => undefined);
  }

  if (UPDATE) {
    const manifest = {
      version: 2,
      note: "Generated by bash scripts/e2e-visual.sh --update. Hashes are SHA-256 of decoded RGBA pixels and are machine-local.",
      generatedAt: new Date().toISOString(),
      screenshots: Object.fromEntries(
        results.map((result) => [
          result.name,
          {
            sha256: result.sha256,
            target: result.target,
            theme: result.theme,
            viewport: result.viewport,
          },
        ]),
      ),
    };
    await writeFile(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
    log(`baseline 更新完成：${results.length} 张，manifest=${MANIFEST_PATH}`);
    return;
  }

  if (!existsSync(MANIFEST_PATH)) {
    throw new Error("视觉基线不存在；先运行 bash scripts/e2e-visual.sh --update");
  }
  const manifest = JSON.parse(await readFile(MANIFEST_PATH, "utf8"));
  const changed = [];
  for (const result of results) {
    const baselinePath = join(BASELINE_DIR, result.name);
    const currentPath = join(CURRENT_DIR, result.name);
    if (!manifest.screenshots?.[result.name]) {
      changed.push({ name: result.name, detail: "manifest 缺少条目" });
      continue;
    }
    if (!existsSync(baselinePath)) {
      changed.push({ name: result.name, detail: "基线图片缺失" });
      continue;
    }
    const comparison = comparePng(await readFile(baselinePath), await readFile(currentPath));
    if (!comparison.ok) {
      changed.push({
        name: result.name,
        detail: `${comparison.differing} px 超容差，max=${comparison.maxDiff}，ratio=${(comparison.ratio * 100).toFixed(3)}%${comparison.reason ? `（${comparison.reason}）` : ""}`,
      });
    } else if (comparison.differing > 0) {
      log(`TOLERATED ${result.name}: ${comparison.differing} px, max=${comparison.maxDiff}`);
    }
  }
  if (changed.length > 0) {
    for (const item of changed) log(`CHANGED ${item.name} ${item.detail}`);
    throw new Error(`视觉基线差异 ${changed.length} 张；当前图在 ${CURRENT_DIR}`);
  }
  log(`视觉基线通过：${results.length} 张（±2 AA 容差，≤0.1% 像素）`);
}

run().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
