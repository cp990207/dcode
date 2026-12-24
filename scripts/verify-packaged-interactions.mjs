#!/usr/bin/env node
/**
 * Packaged desktop verification for V4 blocking interactions and the live
 * token popover layout. Uses an isolated userData/workspace and a scripted
 * Anthropic mock, then drives the real packaged Electron UI through
 * full-access + Plan -> ExitPlanMode approval and desktop/390px popover checks.
 */
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { desktopTestEnv } from "./lib/desktop-test-env.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const WC = join(ROOT, "workbench", ".work", "zcode");
const OUT = process.env.DCODE_PACKAGED_UI_OUT
  ? resolve(process.env.DCODE_PACKAGED_UI_OUT)
  : join(ROOT, "artifacts", "phase21-preview-4");
const EXE = process.env.DCODE_PACKAGED_UI_EXE || join(OUT, "win-unpacked", "dcode.exe");
const TSX = join(WC, "node_modules", "tsx", "dist", "cli.mjs");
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
const requireWc = createRequire(join(WC, "package.json"));
const { chromium } = requireWc("playwright-core");

const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

async function freePort() {
  return new Promise((resolvePromise, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolvePromise(port));
    });
  });
}

function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
      windowsHide: true,
      stdio: "ignore",
    });
  } else {
    child.kill("SIGTERM");
  }
}

function providerConfig(baseUrl) {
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
                supportsNativeWebSearch: true,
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

async function assertPanelLayout(page, context) {
  await page.locator(".sidebar").evaluate(async (sidebar) => {
    await Promise.all(
      sidebar.getAnimations().map((animation) => animation.finished.catch(() => undefined)),
    );
  });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(
    () => new Promise((resolvePromise) => requestAnimationFrame(() => requestAnimationFrame(resolvePromise))),
  );
  const layout = await page.locator(".interaction-panel").evaluate((panel) => {
    const rect = panel.getBoundingClientRect();
    const buttons = [...panel.querySelectorAll("button")].map((button) => {
      const buttonRect = button.getBoundingClientRect();
      const style = getComputedStyle(button);
      const hit = document.elementFromPoint(
        buttonRect.left + buttonRect.width / 2,
        buttonRect.top + buttonRect.height / 2,
      );
      return {
        text: button.textContent ?? "",
        visible:
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          style.pointerEvents !== "none" &&
          Number(style.opacity) > 0,
        hit: Boolean(hit && (hit === button || button.contains(hit))),
      };
    });
    return {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      pageOverflow: document.documentElement.scrollWidth > window.innerWidth,
      buttons,
    };
  });
  if (
    layout.pageOverflow ||
    layout.left < 0 ||
    layout.right > layout.viewportWidth ||
    layout.top < 0 ||
    layout.bottom > layout.viewportHeight
  ) {
    throw new Error(`${context} panel escaped viewport: ${JSON.stringify(layout)}`);
  }
  if (layout.buttons.some((button) => !button.visible || !button.hit)) {
    throw new Error(`${context} panel buttons were covered: ${JSON.stringify(layout)}`);
  }
  return layout;
}

async function assertTokenPopoverLayout(page, context) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(
    () => new Promise((resolvePromise) => requestAnimationFrame(() => requestAnimationFrame(resolvePromise))),
  );
  const layout = await page.locator(".stat-popover-live").evaluate((panel) => {
    const rows = [...panel.querySelectorAll(".stat-row")].map((row) => {
      const label = row.querySelector("dt");
      const value = row.querySelector("dd");
      if (!label || !value) throw new Error("live token detail row missing dt/dd");
      const labelStyle = getComputedStyle(label);
      const labelRange = document.createRange();
      labelRange.selectNodeContents(label);
      const valueRange = document.createRange();
      valueRange.selectNodeContents(value);
      return {
        label: label.textContent ?? "",
        labelLineRects: labelRange.getClientRects().length,
        labelWhiteSpace: labelStyle.whiteSpace,
        labelOverflow: label.scrollWidth - label.clientWidth,
        stacked: row.classList.contains("stat-row-stacked"),
        valueWidth: value.getBoundingClientRect().width,
        valueLineRects: valueRange.getClientRects().length,
        valueOverflow: value.scrollWidth - value.clientWidth,
      };
    });
    const rect = panel.getBoundingClientRect();
    const style = getComputedStyle(panel);
    return {
      rows,
      contentWidth:
        panel.clientWidth -
        Number.parseFloat(style.paddingLeft) -
        Number.parseFloat(style.paddingRight),
      left: rect.left,
      right: rect.right,
      viewportWidth: window.innerWidth,
      pageOverflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
  if (layout.pageOverflow || layout.left < 0 || layout.right > layout.viewportWidth) {
    throw new Error(`${context} token popover escaped viewport: ${JSON.stringify(layout)}`);
  }
  const invalidRows = layout.rows.filter(
    (row) =>
      row.labelLineRects > 1 ||
      row.labelWhiteSpace !== "nowrap" ||
      row.labelOverflow > 1 ||
      row.valueOverflow > 1,
  );
  if (invalidRows.length > 0) {
    throw new Error(`${context} token popover row overflow: ${JSON.stringify(invalidRows)}`);
  }
  const longTextRows = layout.rows.filter(
    (row) => row.label === "请求模型" || row.label === "统计口径",
  );
  if (longTextRows.length !== 2) {
    throw new Error(`${context} token popover long-text rows missing: ${JSON.stringify(longTextRows)}`);
  }
  const crampedRows = longTextRows.filter(
    (row) => !row.stacked || row.valueWidth < layout.contentWidth - 1 || row.valueLineRects > 2,
  );
  if (crampedRows.length > 0) {
    throw new Error(`${context} token popover long-text rows still cramped: ${JSON.stringify(crampedRows)}`);
  }
  return layout;
}

async function assertOverlayGeometry(page, panelSelector, triggerSelector, context) {
  await page.waitForSelector(panelSelector, { timeout: 10_000 });
  await page.waitForTimeout(400);
  const geometry = await page.evaluate(
    ({ panelSelector, triggerSelector }) => {
      const panel = document.querySelector(panelSelector);
      const trigger = document.querySelector(triggerSelector);
      if (!panel || !trigger) throw new Error(`${context} overlay or trigger missing`);
      const panelRect = panel.getBoundingClientRect();
      const triggerRect = trigger.getBoundingClientRect();
      return {
        parentIsBody: panel.parentElement === document.body,
        gap: triggerRect.top - panelRect.bottom,
        left: panelRect.left,
        right: panelRect.right,
        top: panelRect.top,
        bottom: panelRect.bottom,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      };
    },
    { panelSelector, triggerSelector },
  );
  if (
    !geometry.parentIsBody ||
    Math.abs(geometry.gap - 8) > 2 ||
    geometry.left < -1 ||
    geometry.right > geometry.viewportWidth + 1 ||
    geometry.top < -1 ||
    geometry.bottom > geometry.viewportHeight + 1
  ) {
    throw new Error(`${context} overlay geometry invalid: ${JSON.stringify(geometry)}`);
  }
  return geometry;
}

async function assertModalBackdrop(page, context) {
  await page.waitForSelector(".modal-backdrop", { timeout: 10_000 });
  const geometry = await page.locator(".modal-backdrop").evaluate((backdrop) => {
    const rect = backdrop.getBoundingClientRect();
    return {
      parentIsBody: backdrop.parentElement === document.body,
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    };
  });
  if (
    !geometry.parentIsBody ||
    geometry.left < -1 ||
    geometry.right > geometry.viewportWidth + 1 ||
    geometry.top < -1 ||
    geometry.bottom > geometry.viewportHeight + 1
  ) {
    throw new Error(`${context} modal backdrop invalid: ${JSON.stringify(geometry)}`);
  }
  return geometry;
}

async function assertPackagedDisclosureClose(page, rootSelector, toggleSelector, context) {
  const toggle = page.locator(rootSelector).first().locator(toggleSelector).first();
  await toggle.evaluate((element) => {
    if (element.getAttribute("aria-expanded") !== "true") element.click();
  });
  await page.waitForFunction(
    ({ selector }) => {
      const disclosure = document.querySelector(selector)?.querySelector(".animated-disclosure");
      return Boolean(
        disclosure &&
          disclosure.getAttribute("data-open") === "true" &&
          !disclosure.hasAttribute("data-animating"),
      );
    },
    { selector: rootSelector },
    { timeout: 5000 },
  );
  await page.evaluate(
    ({ selector, toggleSelector }) => {
      const root = document.querySelector(selector);
      const toggle = root?.querySelector(toggleSelector);
      if (!root || !toggle) throw new Error("packaged disclosure toggle missing");
      const trace = { samples: [], done: false };
      window.__dcodePackagedDisclosureTrace = trace;
      const originalAnimate = Element.prototype.animate;
      window.__dcodePackagedDisclosureRestore = () => {
        Element.prototype.animate = originalAnimate;
      };
      Element.prototype.animate = function (...args) {
        const animation = originalAnimate.apply(this, args);
        if (this.classList.contains("animated-disclosure")) {
          animation.addEventListener(
            "finish",
            () => {
              if (!this.isConnected) return;
              trace.samples.push({
                open: this.getAttribute("data-open"),
                animating: this.getAttribute("data-animating"),
                height: this.getBoundingClientRect().height,
                opacity: Number(getComputedStyle(this).opacity),
                animations: this.getAnimations().length,
                finished: true,
              });
            },
            { once: true },
          );
        }
        return animation;
      };
      const sample = () => {
        const disclosure = root.querySelector(".animated-disclosure");
        if (!disclosure) {
          trace.done = trace.samples.length > 0;
          return;
        }
        trace.samples.push({
          open: disclosure.getAttribute("data-open"),
          animating: disclosure.getAttribute("data-animating"),
          height: disclosure.getBoundingClientRect().height,
          opacity: Number(getComputedStyle(disclosure).opacity),
          animations: disclosure.getAnimations().length,
        });
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
      toggle.click();
    },
    { selector: rootSelector, toggleSelector },
  );
  await page.waitForFunction(() => window.__dcodePackagedDisclosureTrace?.done === true, null, {
    timeout: 5000,
  });
  const trace = await page.evaluate(() => {
    window.__dcodePackagedDisclosureRestore?.();
    const value = window.__dcodePackagedDisclosureTrace;
    delete window.__dcodePackagedDisclosureTrace;
    delete window.__dcodePackagedDisclosureRestore;
    return value;
  });
  const firstActiveClose = trace.samples.findIndex(
    (sample) => sample.open === "false" && sample.animating === "true" && sample.animations > 0,
  );
  if (firstActiveClose < 0) throw new Error(`${context} close animation missing`);
  const flashed = trace.samples.slice(firstActiveClose).filter(
    (sample) =>
      sample.open === "false" &&
      (sample.animations === 0 || sample.finished === true) &&
      (sample.height > 1 || sample.opacity > 0.01),
  );
  if (flashed.length > 0) {
    throw new Error(`${context} flashed before unmount: ${JSON.stringify(flashed)}`);
  }
  return { frames: trace.samples.length };
}

async function main() {
  if (!existsSync(EXE)) throw new Error(`missing packaged app: ${EXE}`);
  await mkdir(OUT, { recursive: true });
  const runDir = join(tmpdir(), `dcode-packaged-interactions-${Date.now()}`);
  const dataDir = join(runDir, "zcode-data", ".zcode", "v2");
  const workspace = join(runDir, "workspace");
  await mkdir(dataDir, { recursive: true });
  await mkdir(workspace, { recursive: true });
  const mockPort = await freePort();
  const cdpPort = await freePort();
  let mock;
  let app;
  let browser;
  let output = "";
  try {
    mock = spawn(
      process.execPath,
      [
        TSX,
        MOCK_BIN,
        "--port",
        String(mockPort),
        "--api-key",
        "mock-key",
        "--sequence",
        "tool_call_success,success",
        "--repeat-last",
        "--tool-name",
        "ExitPlanMode",
        "--tool-arguments",
        JSON.stringify({ plan: "Implement the approved plan." }),
        "--success-text",
        "Packaged plan approval continued.",
      ],
      { cwd: ROOT, env: process.env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
    );
    mock.stdout.on("data", (chunk) => (output += chunk.toString()));
    mock.stderr.on("data", (chunk) => (output += chunk.toString()));
    await sleep(1_500);
    await writeFile(
      join(dataDir, "provider_config.json"),
      `${JSON.stringify(providerConfig(`http://127.0.0.1:${mockPort}`), null, 2)}\n`,
    );

    app = spawn(EXE, [`--remote-debugging-port=${cdpPort}`, "--remote-allow-origins=*"], {
      cwd: runDir,
      env: desktopTestEnv({
        DCODE_USER_DATA_DIR: runDir,
        DCODE_WORKSPACE: workspace,
        DCODE_DESKTOP_QUIET: "1",
      }),
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    app.stdout.on("data", (chunk) => (output += chunk.toString()));
    app.stderr.on("data", (chunk) => (output += chunk.toString()));

    let targets = [];
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      try {
        const response = await fetch(`http://127.0.0.1:${cdpPort}/json/list`, { cache: "no-store" });
        if (response.ok) {
          targets = await response.json();
          if (
            targets.some(
              (target) =>
                target.type === "page" &&
                typeof target.url === "string" &&
                target.url.startsWith("http://"),
            )
          ) break;
        }
      } catch {
        /* CDP not ready */
      }
      await sleep(200);
    }

    browser = await chromium.connectOverCDP(`http://127.0.0.1:${cdpPort}`);
    let page;
    const pageDeadline = Date.now() + 30_000;
    while (Date.now() < pageDeadline) {
      page = browser
        .contexts()
        .flatMap((context) => context.pages())
        .find((candidate) => candidate.url().startsWith("http://"));
      if (page) break;
      await sleep(200);
    }
    if (!page) throw new Error(`packaged UI page not found\n${output}`);
    await page.waitForSelector(".conn-state.connected", { timeout: 30_000 });
    await page.waitForSelector('.app[data-session-state="ready"]', { timeout: 30_000 });
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.locator(".mode-trigger").click();
    await page.waitForSelector(".mode-menu", { timeout: 10_000 });
    const packagedModeLayout = await assertOverlayGeometry(
      page,
      ".mode-menu",
      ".mode-trigger",
      "packaged mode menu",
    );
    await page.locator(".mode-menu-item", { hasText: "完全访问" }).click();
    await page.waitForSelector(".dialog-confirm", { timeout: 10_000 });
    const packagedBackdropLayout = await assertModalBackdrop(page, "packaged full-access confirmation");
    await page.locator(".dialog-ack input").check();
    await page.getByRole("button", { name: "确认启用", exact: true }).click();
    await page.waitForFunction(
      () => document.querySelector(".mode-trigger-label")?.textContent === "完全访问",
      null,
      { timeout: 10_000 },
    );

    await page.locator(".mode-trigger").click();
    await page.waitForSelector(".mode-menu", { timeout: 10_000 });
    await page.locator(".mode-menu-item", { hasText: "计划模式" }).click();
    await page.waitForFunction(() => !document.querySelector(".mode-menu"), null, {
      timeout: 10_000,
    });
    if ((await page.locator(".mode-trigger-label").innerText()) !== "完全访问") {
      throw new Error("enabling the Plan gate changed full-access mode");
    }

    await page.locator(".composer textarea").fill("__DCODE_PLAN_APPROVAL__");
    await page.locator("button.send-button").click();
    await page.waitForSelector('.interaction-panel[data-interaction-kind="userInput"]', {
      timeout: 15_000,
    });
    const panelText = await page.locator(".interaction-panel").innerText();
    if (!panelText.includes("计划审批") || !panelText.includes("批准并退出计划模式")) {
      throw new Error(`packaged plan approval actions missing: ${panelText}`);
    }
    const desktopLayout = await assertPanelLayout(page, "packaged desktop");
    const desktopScreenshot = join(OUT, "packaged-plan-approval.png");
    await page.screenshot({ path: desktopScreenshot, animations: "disabled", caret: "hide" });

    await page.setViewportSize({ width: 390, height: 844 });
    const narrowLayout = await assertPanelLayout(page, "packaged 390px");
    const narrowScreenshot = join(OUT, "packaged-plan-approval-390.png");
    await page.screenshot({ path: narrowScreenshot, animations: "disabled", caret: "hide" });
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.getByTestId("user-input-option-approve").click();
    await page.waitForFunction(() => !document.querySelector(".interaction-panel"), null, {
      timeout: 10_000,
    });
    await page.waitForFunction(
      () => document.body.innerText.includes("Packaged plan approval continued."),
      null,
      { timeout: 30_000 },
    );

    const tokenVisualUrl = new URL("/?visual=statusbar", page.url()).toString();
    await page.goto(tokenVisualUrl, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".statusbar .stat-pill.live", { timeout: 30_000 });
    // Hidden Electron windows do not consistently route CDP pointer clicks to
    // the footer. Dispatch the same DOM click so the React handler, portaled
    // layout and screenshots are still exercised deterministically.
    await page.locator(".stat-pill.live").evaluate((element) => element.click());
    await page.waitForFunction(
      () => document.querySelector(".stat-popover-live") !== null,
      null,
      { timeout: 5_000, polling: 100 },
    );
    const desktopTokenLayout = await assertTokenPopoverLayout(page, "packaged desktop");
    const tokenScreenshot = join(OUT, "packaged-token-popover.png");
    await page.locator(".stat-popover-live").screenshot({
      path: tokenScreenshot,
      animations: "disabled",
      caret: "hide",
    });
    await page.keyboard.press("Escape");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(tokenVisualUrl, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".statusbar .stat-pill.live", { timeout: 30_000 });
    // See the desktop note above.
    await page.locator(".stat-pill.live").evaluate((element) => element.click());
    await page.waitForFunction(
      () => document.querySelector(".stat-popover-live") !== null,
      null,
      { timeout: 5_000, polling: 100 },
    );
    const narrowTokenLayout = await assertTokenPopoverLayout(page, "packaged 390px");
    const narrowTokenScreenshot = join(OUT, "packaged-token-popover-390.png");
    await page.locator(".stat-popover-live").screenshot({
      path: narrowTokenScreenshot,
      animations: "disabled",
      caret: "hide",
    });
    await page.keyboard.press("Escape");

    const toolsVisualUrl = new URL("/?visual=tools", page.url()).toString();
    await page.goto(toolsVisualUrl, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".tool-group-body", { timeout: 30_000 });
    const packagedToolCardClose = await assertPackagedDisclosureClose(
      page,
      ".tool-card",
      ".tool-head",
      "packaged tool card",
    );
    const packagedToolGroupClose = await assertPackagedDisclosureClose(
      page,
      ".tool-group",
      ".tool-group-head",
      "packaged tool group",
    );
    await page.goto(new URL("/", page.url()).toString(), { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".model-trigger:not([disabled])", { timeout: 30_000 });
    await page.locator(".model-trigger").evaluate((element) => {
      element.focus();
      element.click();
    });
    const packagedModelLayout = await assertOverlayGeometry(
      page,
      ".model-popover",
      ".model-trigger",
      "packaged model menu",
    );
    await page.keyboard.press("Escape");

    const result = {
      passed: true,
      exe: EXE,
      connected: true,
      mode: "yolo+plan",
      interaction: "ExitPlanMode",
      approved: true,
      continued: true,
      desktopLayout,
      narrowLayout,
      tokenPopover: {
        desktop: desktopTokenLayout,
        narrow: narrowTokenLayout,
      },
      overlays: {
        mode: packagedModeLayout,
        model: packagedModelLayout,
        backdrop: packagedBackdropLayout,
      },
      disclosureClose: {
        toolCard: packagedToolCardClose,
        toolGroup: packagedToolGroupClose,
      },
      desktopScreenshot,
      narrowScreenshot,
      tokenScreenshot,
      narrowTokenScreenshot,
      verifiedAt: new Date().toISOString(),
    };
    await writeFile(
      join(OUT, "packaged-interaction-verification.json"),
      `${JSON.stringify(result, null, 2)}\n`,
    );
    console.log(`PACKAGED_INTERACTION_PASS ${JSON.stringify(result)}`);
  } finally {
    if (browser) await browser.close().catch(() => undefined);
    killTree(app);
    killTree(mock);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
