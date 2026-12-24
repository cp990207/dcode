#!/usr/bin/env node
/** Real Electron DPI probe for the Phase 26.3 compact-density refinement. */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { desktopTestEnv } from "./lib/desktop-test-env.mjs";
import { mockProviderConfig } from "./e2e-ux/fixtures.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
const APP = join(WC, "apps", "dcode-desktop");
const EXE = resolve(process.env.DCODE_DESKTOP_EXE || join(APP, "release", "win-unpacked", "dcode.exe"));
const ARTIFACT_DIR = process.env.DCODE_DESKTOP_UI_ARTIFACT_DIR
  ? resolve(process.env.DCODE_DESKTOP_UI_ARTIFACT_DIR)
  : join(ROOT, "artifacts", "phase26-ui-refinement", "compact-density", "desktop");
const TSX = join(WC, "node_modules", "tsx", "dist", "cli.mjs");
const MOCK_BIN = join(ROOT, "references", "dsh", "packages", "test-support", "llm-mock-server", "src", "bin.ts");
const requireWc = createRequire(pathToFileURL(join(WC, "package.json")));
const { chromium } = requireWc("playwright-core");

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
const VIEWPORTS = [
  { width: 1366, height: 768 },
];
const DPRS = [1, 1.25, 1.5];

async function freePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolvePort(port));
    });
  });
}

function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
  } else {
    child.kill("SIGTERM");
  }
}

async function waitForJson(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (response.ok) return response.json();
    } catch {
      /* not ready */
    }
    await sleep(150);
  }
  throw new Error(`Electron remote debugging timed out: ${url}`);
}

async function runDpi(dpr, mockPort, viewport) {
  const runDir = join(ROOT, "workbench", ".work", `desktop-ui-refinement-${Date.now()}-${viewport.width}x${viewport.height}-${dpr}`);
  const workspace = join(runDir, "workspace");
  const dataDir = join(runDir, "zcode-data", ".zcode", "v2");
  mkdirSync(workspace, { recursive: true });
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(join(runDir, "theme.json"), `${JSON.stringify({ theme: "dark" }, null, 2)}\n`);
  writeFileSync(join(runDir, "window-state.json"), `${JSON.stringify(viewport, null, 2)}\n`);
  writeFileSync(
    join(dataDir, "provider_config.json"),
    `${JSON.stringify(mockProviderConfig(`http://127.0.0.1:${mockPort}`), null, 2)}\n`,
  );

  const debuggingPort = await freePort();
  const child = spawn(
    EXE,
    ["--force-device-scale-factor=" + dpr, "--remote-debugging-port=" + debuggingPort],
    {
      cwd: runDir,
      env: desktopTestEnv({
        DCODE_USER_DATA_DIR: runDir,
        DCODE_WORKSPACE: workspace,
        DCODE_DESKTOP_QUIET: "1",
      }),
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk.toString()));
  child.stderr.on("data", (chunk) => (output += chunk.toString()));
  let browser;
  try {
    await waitForJson(`http://127.0.0.1:${debuggingPort}/json/version`, 60_000);
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${debuggingPort}`);
    const deadline = Date.now() + 60_000;
    let page;
    while (Date.now() < deadline) {
      page = browser.contexts().flatMap((context) => context.pages()).find((candidate) =>
        candidate.url().startsWith("http://127.0.0.1:") && !candidate.url().includes("startup"),
      );
      if (page) {
        try {
          await page.waitForSelector('.app[data-session-state="ready"]', { timeout: 5000 });
          await page.waitForSelector(".home-view", { timeout: 5000 });
          break;
        } catch {
          page = undefined;
        }
      }
      await sleep(200);
    }
    if (!page) throw new Error(`Electron UI not ready\n${output}`);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    const metrics = await page.evaluate(() => {
      const box = (selector) => document.querySelector(selector)?.getBoundingClientRect().toJSON();
      return {
        viewport: { width: innerWidth, height: innerHeight },
        dpr: devicePixelRatio,
        visualViewportScale: window.visualViewport?.scale,
        rootZoom: getComputedStyle(document.documentElement).zoom,
        appZoom: getComputedStyle(document.querySelector(".app")).zoom,
        appTransform: getComputedStyle(document.querySelector(".app")).transform,
        overflow: document.documentElement.scrollWidth - innerWidth,
        rail: box(".mode-rail"),
        sidebar: box(".sidebar"),
        composer: box(".composer-home"),
        send: box(".send-button"),
        titleFontSize: getComputedStyle(document.querySelector(".home-title")).fontSize,
        inputFontSize: getComputedStyle(document.querySelector(".composer textarea")).fontSize,
        statusbarHeight: box(".statusbar")?.height,
        topbarHeight: box(".topbar")?.height,
        railWidth: box(".mode-rail")?.width,
        sidebarWidth: box(".sidebar")?.width,
        homeWidth: box(".home-content")?.width,
      };
    });
    if (metrics.dpr !== dpr) throw new Error(`Electron DPR mismatch: ${JSON.stringify(metrics)}`);
    if (Math.abs(metrics.viewport.width - viewport.width) > 3 || Math.abs(metrics.viewport.height - viewport.height) > 3) {
      throw new Error(`Electron viewport mismatch: requested=${JSON.stringify(viewport)} actual=${JSON.stringify(metrics.viewport)}`);
    }
    if (metrics.overflow > 1 || metrics.titleFontSize !== "24px" || metrics.inputFontSize !== "14px") {
      throw new Error(`Electron layout mismatch: ${JSON.stringify(metrics)}`);
    }
    if (metrics.visualViewportScale !== 1 || !["auto", "1"].includes(metrics.rootZoom) || !["auto", "1"].includes(metrics.appZoom) || metrics.appTransform !== "none") {
      throw new Error(`Electron duplicate scaling detected: ${JSON.stringify(metrics)}`);
    }
    if (Math.abs(metrics.composer.height - 120) > 1 || Math.abs(metrics.send.width - 32) > 1 || Math.abs(metrics.send.height - 32) > 1 ||
        Math.abs(metrics.statusbarHeight - 24) > 1 || Math.abs(metrics.topbarHeight - 42) > 1 ||
        Math.abs(metrics.railWidth - 60) > 1 || Math.abs(metrics.sidebarWidth - 240) > 1 || Math.abs(metrics.homeWidth - 780) > 1) {
      throw new Error(`Electron control geometry mismatch: ${JSON.stringify(metrics)}`);
    }
    const fileName = `desktop-${viewport.width}x${viewport.height}@${dpr}x.png`;
    const screenshot = await page.screenshot({
      path: join(ARTIFACT_DIR, fileName),
      animations: "disabled",
      clip: { x: 0, y: 0, width: metrics.viewport.width, height: metrics.viewport.height },
    });
    const pngWidth = screenshot.readUInt32BE(16);
    const pngHeight = screenshot.readUInt32BE(20);
    // Frameless Windows windows can include a 3px non-client edge in CDP
    // captures even with a CSS clip. Layout assertions above use innerWidth /
    // innerHeight; allow that documented capture-only border here.
    if (Math.abs(pngWidth - Math.round(metrics.viewport.width * dpr)) > 4 || Math.abs(pngHeight - Math.round(metrics.viewport.height * dpr)) > 4) {
      throw new Error(`${fileName} physical size mismatch: ${pngWidth}x${pngHeight}`);
    }
    return { dpr, requestedViewport: viewport, ...metrics, screenshot: fileName, pngWidth, pngHeight };
  } finally {
    await browser?.close().catch(() => undefined);
    killTree(child);
    await sleep(800);
    killTree(child);
    const logPath = join(runDir, "logs", "desktop.log");
    if (existsSync(logPath)) {
      mkdirSync(ARTIFACT_DIR, { recursive: true });
      writeFileSync(join(ARTIFACT_DIR, `desktop-${viewport.width}x${viewport.height}-${dpr}x.log`), readFileSync(logPath));
    }
    try {
      rmSync(runDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch (cleanupError) {
      // Windows can keep a just-closed Electron log handle briefly. The DPI
      // assertions and screenshots are already complete; do not turn a stale
      // temporary directory into a product failure.
      console.warn(`[cleanup] ${runDir}: ${cleanupError?.message ?? cleanupError}`);
    }
  }
}

async function main() {
  if (!existsSync(EXE)) throw new Error(`缺少桌面产物：${EXE}`);
  mkdirSync(ARTIFACT_DIR, { recursive: true });
  const mockPort = await freePort();
  const mock = spawn(
    process.execPath,
    [TSX, MOCK_BIN, "--port", String(mockPort), "--api-key", "mock-key", "--sequence", "success", "--repeat-last"],
    { cwd: ROOT, env: process.env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
  );
  let mockLog = "";
  mock.stdout.on("data", (chunk) => (mockLog += chunk.toString()));
  mock.stderr.on("data", (chunk) => (mockLog += chunk.toString()));
  try {
    await sleep(1500);
    const results = [];
    for (const viewport of VIEWPORTS) {
      for (const dpr of DPRS) results.push(await runDpi(dpr, mockPort, viewport));
    }
    const report = { passed: true, executable: EXE, viewports: VIEWPORTS, dprs: DPRS, results };
    writeFileSync(join(ARTIFACT_DIR, "desktop-ui-refinement.json"), `${JSON.stringify(report, null, 2)}\n`);
    console.log(`PASS Electron UI DPI: ${results.length} 档`);
  } catch (error) {
    console.error(`FAIL Electron UI DPI: ${error?.stack ?? error}\n${mockLog}`);
    process.exitCode = 1;
  } finally {
    killTree(mock);
  }
}

main().catch((error) => {
  console.error(error?.stack ?? error);
  process.exitCode = 1;
});
