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
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
const DIST = join(WC, "apps", "dcode-ui", "dist");
const VISUAL_ROOT = join(ROOT, "workbench", ".work", "visual");
const RUN_DIR = join(VISUAL_ROOT, `run-${Date.now()}`);
const DATA_DIR = join(RUN_DIR, "data");
const WORKSPACE_DIR = join(RUN_DIR, "workspace");
const ARTIFACT_ROOT = join(ROOT, "artifacts", "visual");
const BASELINE_DIR = join(ARTIFACT_ROOT, "baseline");
const CURRENT_DIR = join(ARTIFACT_ROOT, "current");
const MANIFEST_PATH = join(ROOT, "docs", "visual-baseline.json");
const SERVER_PORT = 18031;
const SERVER_BASE = `http://127.0.0.1:${SERVER_PORT}`;
const UPDATE = process.argv.includes("--update");

const VIEWPORTS = [
  { label: "desktop", width: 1280, height: 800 },
  { label: "narrow", width: 768, height: 900 },
];
const THEMES = ["light", "dark"];
const TARGETS = [
  { name: "chat", path: "/?visual=1", selector: ".conversation" },
  { name: "panels", path: "/?panels=1", selector: ".main" },
  { name: "diff-unified", path: "/?diff=1", selector: ".diff", mode: "unified" },
  { name: "diff-split", path: "/?diff=1", selector: ".diff", mode: "split" },
  { name: "diff-large", path: "/?diff=large", selector: ".diff" },
  { name: "palette", path: "/", selector: ".command-palette", palette: true },
  { name: "context-popover", path: "/?popover=context", selector: ".context-popover" },
  { name: "model-menu", path: "/?popover=model", selector: ".model-popover", connected: true },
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
  await page.waitForTimeout(300);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  const buffer = await page.locator(target.selector).screenshot({
    animations: "disabled",
    caret: "hide",
  });
  const name = `${target.name}-${theme}-${viewport.label}.png`;
  await writeFile(join(directory, name), buffer);
  return { name, sha256: createHash("sha256").update(buffer).digest("hex") };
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
      },
    );
    await waitForHttp(`${SERVER_BASE}/api/server-info`, 30000, "dcode server");

    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(15000);

    for (const target of TARGETS) {
      log(`采集 ${target.name}: ${target.path}`);
      await page.goto(`${SERVER_BASE}${target.path}`, { waitUntil: "domcontentloaded" });
      if (target.palette || target.connected) {
        await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
      }
      if (target.palette) {
        await page.keyboard.press("Control+K");
        await page.waitForSelector(".command-palette", { timeout: 10000 });
      } else {
        await page.waitForSelector(target.selector, { timeout: 30000 });
      }
      if (target.mode === "split") {
        await page.locator(".diff-mode button", { hasText: "并排" }).click();
        await page.waitForSelector(".diff-split-row", { timeout: 5000 });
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
      version: 1,
      note: "Generated by bash scripts/e2e-visual.sh --update. Baseline hashes are machine-local.",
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
  const changed = results.filter((result) => {
    const expected = manifest.screenshots?.[result.name]?.sha256;
    return expected !== result.sha256;
  });
  if (changed.length > 0) {
    for (const item of changed) log(`CHANGED ${item.name} expected=${manifest.screenshots?.[item.name]?.sha256 ?? "missing"} actual=${item.sha256}`);
    throw new Error(`视觉基线差异 ${changed.length} 张；当前图在 ${CURRENT_DIR}`);
  }
  log(`视觉基线通过：${results.length} 张零差异`);
}

run().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
