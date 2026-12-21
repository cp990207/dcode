#!/usr/bin/env node
/**
 * dcode UX E2E: workspace/session flows, composer, conversation geometry,
 * settings, responsive drawer and scroll ownership against an isolated server.
 *
 * Run: bash scripts/e2e-ux.sh
 */
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildDcodeRuntimeEnv } from "../workbench/apps/dcode-desktop/src/dcode-runtime-env.mjs";
import { desktopTestEnv } from "./lib/desktop-test-env.mjs";
import { launchE2EBrowser } from "./lib/launch-browser.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
const DIST = join(WC, "apps", "dcode-ui", "dist");
// The browser under test is served from the build working copy, which may
// intentionally carry a preview version while the source package stays stable.
const UI_PACKAGE = JSON.parse(
  await readFile(join(WC, "apps", "dcode-ui", "package.json"), "utf8"),
);
const UI_VERSION = UI_PACKAGE.version;
const UI_PHASE = UI_PACKAGE.dcode.phase;
const RUN_ROOT = process.env.DCODE_E2E_UX_RUN_ROOT
  ? resolve(process.env.DCODE_E2E_UX_RUN_ROOT)
  : join(ROOT, "workbench", ".work", "e2e-ux");
const RUN_DIR = join(RUN_ROOT, `run-${Date.now()}`);
const DATA_DIR = join(RUN_DIR, "data");
const WORKSPACE_DIR = join(RUN_DIR, "workspace");
const WORKSPACE_TWO = join(RUN_DIR, "workspace-two");
const ARTIFACT_DIR = process.env.DCODE_E2E_UX_ARTIFACT_DIR
  ? resolve(process.env.DCODE_E2E_UX_ARTIFACT_DIR)
  : join(ROOT, "artifacts", "p5", "ux-e2e");
const LOG_PATH = join(ARTIFACT_DIR, "e2e-ux.log");
const MOCK_PORT = 18040;
const SERVER_PORT = 18041;
const MOCK_BASE = `http://127.0.0.1:${MOCK_PORT}`;
const SERVER_BASE = `http://127.0.0.1:${SERVER_PORT}`;
const REASONING_TEXT = [
  "先核对会话投影，确认 reasoning 行已经收到逐段增量，问题不在核心协议。",
  "再检查渲染层，区分传输帧合并与首次展开造成的整段出现。",
  "然后确认运行态自动展开、内部滚动和用户上滚后的跟随边界。",
  "接着把流式状态、衬线排版和自动收起拆开，避免动画挤压工具与结论。",
  "最后检查中断、空态和 reduced motion，确保终态不会无限等待动画。",
].join("\n\n");

const logs = [];
function log(line) {
  const text = `[${new Date().toISOString()}] ${line}`;
  logs.push(text);
  console.log(text);
}

async function waitForSessionReady(page, timeout = 30000) {
  await page.waitForSelector('.app[data-session-state="ready"]', { timeout });
  await page.waitForSelector(".mode-trigger:not([disabled])", { timeout });
}

async function assertLiveDetailLayout(page, context) {
  const layout = await page.locator(".stat-popover-live").evaluate((panel) => {
    const rows = [...panel.querySelectorAll(".stat-row")].map((row) => {
      const label = row.querySelector("dt");
      const value = row.querySelector("dd");
      if (!label || !value) throw new Error("实时 Token 明细行缺少 dt/dd");
      const labelStyle = getComputedStyle(label);
      const range = document.createRange();
      range.selectNodeContents(label);
      const valueRange = document.createRange();
      valueRange.selectNodeContents(value);
      return {
        label: label.textContent ?? "",
        labelHeight: label.getBoundingClientRect().height,
        lineHeight: Number.parseFloat(labelStyle.lineHeight),
        labelLineRects: range.getClientRects().length,
        labelWhiteSpace: labelStyle.whiteSpace,
        labelOverflow: label.scrollWidth - label.clientWidth,
        stacked: row.classList.contains("stat-row-stacked"),
        valueWidth: value.getBoundingClientRect().width,
        valueLineRects: valueRange.getClientRects().length,
        valueOverflow: value.scrollWidth - value.clientWidth,
      };
    });
    const rect = panel.getBoundingClientRect();
    const panelStyle = getComputedStyle(panel);
    return {
      rows,
      contentWidth:
        panel.clientWidth -
        Number.parseFloat(panelStyle.paddingLeft) -
        Number.parseFloat(panelStyle.paddingRight),
      width: rect.width,
      left: rect.left,
      right: rect.right,
      viewportWidth: window.innerWidth,
      pageOverflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
  const wrapped = layout.rows.filter(
    (row) =>
      row.labelLineRects > 1 ||
      row.labelWhiteSpace !== "nowrap" ||
      row.labelHeight > row.lineHeight + 1 ||
      row.labelOverflow > 1,
  );
  if (wrapped.length > 0) {
    throw new Error(`${context} 实时 Token 标签换行或溢出：${JSON.stringify(wrapped)}`);
  }
  const overflowingValues = layout.rows.filter((row) => row.valueOverflow > 1);
  if (overflowingValues.length > 0) {
    throw new Error(`${context} 实时 Token 数值溢出：${JSON.stringify(overflowingValues)}`);
  }
  const longTextRows = layout.rows.filter(
    (row) => row.label === "请求模型" || row.label === "统计口径",
  );
  if (longTextRows.length !== 2) {
    throw new Error(`${context} 实时 Token 长文本行缺失：${JSON.stringify(longTextRows)}`);
  }
  const crampedLongTextRows = longTextRows.filter(
    (row) => !row.stacked || row.valueWidth < layout.contentWidth - 1 || row.valueLineRects > 2,
  );
  if (crampedLongTextRows.length > 0) {
    throw new Error(
      `${context} 实时 Token 长文本行仍过窄或换行过多：${JSON.stringify(crampedLongTextRows)}`,
    );
  }
  if (
    layout.pageOverflow ||
    layout.left < 0 ||
    layout.right > layout.viewportWidth ||
    layout.width > layout.viewportWidth - 15
  ) {
    throw new Error(`${context} 实时 Token 浮层超出视口：${JSON.stringify(layout)}`);
  }
  return layout;
}

async function assertInteractionPanelLayout(page, context) {
  await page.locator(".sidebar").evaluate(async (sidebar) => {
    await Promise.all(sidebar.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
  });
  await settleLayout(page);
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
        left: buttonRect.left,
        right: buttonRect.right,
        top: buttonRect.top,
        bottom: buttonRect.bottom,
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
    throw new Error(`${context} 阻塞交互面板超出视口：${JSON.stringify(layout)}`);
  }
  const blocked = layout.buttons.filter((button) => !button.visible || !button.hit);
  if (blocked.length > 0) {
    throw new Error(`${context} 阻塞交互按钮被遮挡或不可点击：${JSON.stringify(blocked)}`);
  }
  return layout;
}

async function assertPopoverAnchored(page, panelSelector, triggerSelector, context) {
  await page.waitForSelector(panelSelector, { timeout: 5000 });
  await settleLayout(page);
  const geometry = await page.evaluate(
    ({ panelSelector, triggerSelector }) => {
      const panel = document.querySelector(panelSelector);
      const trigger = document.querySelector(triggerSelector);
      if (!panel || !trigger) throw new Error(`${context} 缺少浮层或触发器`);
      const panelRect = panel.getBoundingClientRect();
      const triggerRect = trigger.getBoundingClientRect();
      return {
        gap: triggerRect.top - panelRect.bottom,
        panelLeft: panelRect.left,
        panelRight: panelRect.right,
        panelTop: panelRect.top,
        panelBottom: panelRect.bottom,
        triggerLeft: triggerRect.left,
        triggerRight: triggerRect.right,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      };
    },
    { panelSelector, triggerSelector },
  );
  if (
    Math.abs(geometry.gap - 8) > 2 ||
    geometry.panelLeft < -1 ||
    geometry.panelRight > geometry.viewportWidth + 1 ||
    geometry.panelTop < -1 ||
    geometry.panelBottom > geometry.viewportHeight + 1 ||
    geometry.panelRight < geometry.triggerLeft - 1 ||
    geometry.panelLeft > geometry.triggerRight + 1
  ) {
    throw new Error(`${context} 浮层未锚定在触发器上方：${JSON.stringify(geometry)}`);
  }
}

async function assertDialogLayout(page, dialogSelector, context) {
  await page.waitForSelector(dialogSelector, { timeout: 5000 });
  await settleLayout(page);
  const geometry = await page.evaluate((selector) => {
    const dialog = document.querySelector(selector);
    if (!dialog) throw new Error(`${context} 缺少对话框`);
    const backdrop = dialog.closest(".modal-backdrop");
    if (!backdrop) throw new Error(`${context} 缺少全屏遮罩`);
    const rect = dialog.getBoundingClientRect();
    const backdropRect = backdrop.getBoundingClientRect();
    return {
      centerX: rect.left + rect.width / 2,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      backdropLeft: backdropRect.left,
      backdropRight: backdropRect.right,
      backdropTop: backdropRect.top,
      backdropBottom: backdropRect.bottom,
    };
  }, dialogSelector);
  if (
    Math.abs(geometry.centerX - geometry.viewportWidth / 2) > 2 ||
    geometry.left < -1 ||
    geometry.right > geometry.viewportWidth + 1 ||
    geometry.top < -1 ||
    geometry.bottom > geometry.viewportHeight + 1 ||
    geometry.backdropLeft < -1 ||
    geometry.backdropRight > geometry.viewportWidth + 1 ||
    geometry.backdropTop < -1 ||
    geometry.backdropBottom > geometry.viewportHeight + 1
  ) {
    throw new Error(`${context} 对话框或遮罩未覆盖视口：${JSON.stringify(geometry)}`);
  }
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
  return launchE2EBrowser({ chromium, log });
}

function pause(milliseconds, response) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      response.off("close", finish);
      resolve();
    };
    const timer = setTimeout(finish, milliseconds);
    response.once("close", finish);
  });
}

function assertClose(actual, expected, label, tolerance = 1) {
  if (!Number.isFinite(actual) || Math.abs(actual - expected) > tolerance) {
    throw new Error(`${label} 未对齐：actual=${actual}, expected=${expected}, tolerance=${tolerance}`);
  }
}

async function readConversationGeometry(page, selectors) {
  return page.evaluate((selected) => {
    const conversation = document.querySelector(".conversation");
    if (!conversation) throw new Error("对话区缺失，无法读取内容列几何");
    const rect = conversation.getBoundingClientRect();
    const style = getComputedStyle(conversation);
    const contentLeft = rect.left + Number.parseFloat(style.paddingLeft);
    const contentRight = rect.right - Number.parseFloat(style.paddingRight);
    const elements = Object.fromEntries(
      selected.map((selector) => {
        const element = document.querySelector(selector);
        if (!element) return [selector, null];
        const box = element.getBoundingClientRect();
        return [selector, { width: box.width, left: box.left, right: box.right }];
      }),
    );
    return {
      viewportWidth: window.innerWidth,
      documentScrollWidth: document.documentElement.scrollWidth,
      contentLeft,
      contentRight,
      contentWidth: contentRight - contentLeft,
      elements,
    };
  }, selectors);
}

async function settleLayout(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

async function beginDisclosureTrace(page, rootSelector) {
  await page.evaluate((selector) => {
    const root = document.querySelector(selector);
    if (!root) throw new Error(`披露追踪缺少根节点：${selector}`);
    const trace = { samples: [], done: false };
    window.__dcodeDisclosureTrace = trace;
    const originalAnimate = Element.prototype.animate;
    window.__dcodeDisclosureRestore = () => {
      Element.prototype.animate = originalAnimate;
    };
    Element.prototype.animate = function (...args) {
      const animation = originalAnimate.apply(this, args);
      if (this.classList.contains("animated-disclosure")) {
        animation.addEventListener(
          "finish",
          () => {
            if (!this.isConnected) return;
            const style = getComputedStyle(this);
            trace.samples.push({
              at: performance.now(),
              open: this.getAttribute("data-open"),
              animating: this.getAttribute("data-animating"),
              inert: this.hasAttribute("inert"),
              ariaHidden: this.getAttribute("aria-hidden"),
              overflow: style.overflow,
              opacity: Number(style.opacity),
              height: this.getBoundingClientRect().height,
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
      const style = getComputedStyle(disclosure);
      const rect = disclosure.getBoundingClientRect();
      trace.samples.push({
        at: performance.now(),
        open: disclosure.getAttribute("data-open"),
        animating: disclosure.getAttribute("data-animating"),
        inert: disclosure.hasAttribute("inert"),
        ariaHidden: disclosure.getAttribute("aria-hidden"),
        overflow: style.overflow,
        opacity: Number(style.opacity),
        height: rect.height,
        animations: disclosure.getAnimations().length,
      });
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  }, rootSelector);
}

async function endDisclosureTrace(page, label) {
  await page.waitForFunction(() => window.__dcodeDisclosureTrace?.done === true, null, {
    timeout: 4000,
  });
  const trace = await page.evaluate(() => {
    window.__dcodeDisclosureRestore?.();
    const value = window.__dcodeDisclosureTrace;
    delete window.__dcodeDisclosureTrace;
    delete window.__dcodeDisclosureRestore;
    return value;
  });
  const firstActiveClose = trace.samples.findIndex(
    (sample) => sample.open === "false" && sample.animating === "true" && sample.animations > 0,
  );
  if (firstActiveClose < 0) {
    throw new Error(`${label} 未观察到有效退场动画：${JSON.stringify(trace.samples)}`);
  }
  const closingSamples = trace.samples.slice(firstActiveClose);
  const isolated = closingSamples.some(
    (sample) => sample.inert && sample.ariaHidden === "true" && sample.overflow === "hidden",
  );
  if (!isolated) {
    throw new Error(`${label} 退场期间缺少 inert/aria-hidden/overflow:hidden`);
  }
  const flashed = closingSamples.filter(
    (sample) =>
      sample.open === "false" &&
      (sample.animations === 0 || sample.finished === true) &&
      (sample.height > 1 || sample.opacity > 0.01),
  );
  if (flashed.length > 0) {
    throw new Error(`${label} 卸载前出现整窗回闪：${JSON.stringify(flashed)}`);
  }
  log(`${label} 逐帧退场无回闪通过（${trace.samples.length} 帧）`);
}

async function waitForDisclosureState(page, rootSelector, open, animating = false) {
  await page.waitForFunction(
    ({ selector, expectedOpen, expectedAnimating }) => {
      const disclosure = document.querySelector(selector)?.querySelector(".animated-disclosure");
      return Boolean(
        disclosure &&
          disclosure.getAttribute("data-open") === String(expectedOpen) &&
          disclosure.hasAttribute("data-animating") === expectedAnimating,
      );
    },
    { selector: rootSelector, expectedOpen: open, expectedAnimating: animating },
    { timeout: 4000 },
  );
}

async function assertDisclosureClose(page, rootSelector, toggleSelector, label) {
  const toggle = page.locator(rootSelector).first().locator(toggleSelector).first();
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await waitForDisclosureState(page, rootSelector, true, false);
  await beginDisclosureTrace(page, rootSelector);
  await toggle.click();
  await endDisclosureTrace(page, label);
}

async function assertDisclosureRapidReopen(page, rootSelector, toggleSelector, label) {
  const toggle = page.locator(rootSelector).first().locator(toggleSelector).first();
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await waitForDisclosureState(page, rootSelector, true, false);
  await beginDisclosureTrace(page, rootSelector);
  await toggle.click();
  await waitForDisclosureState(page, rootSelector, false, true);
  await toggle.click();
  await waitForDisclosureState(page, rootSelector, true, false);
  await toggle.click();
  await endDisclosureTrace(page, label);
}

async function startReasoningMock() {
  let planApprovalTriggered = false;
  let planApprovalContinued = false;
  const server = createServer(async (request, response) => {
    if (request.method !== "POST") {
      response.writeHead(405).end();
      return;
    }
    let body = "";
    for await (const chunk of request) body += chunk;
    const asksForPlanApproval =
      !planApprovalTriggered && body.includes("__DCODE_PLAN_APPROVAL__");
    if (asksForPlanApproval) planApprovalTriggered = true;
    const continuingPlanApproval =
      planApprovalTriggered && !asksForPlanApproval && !planApprovalContinued;
    const replyText =
      continuingPlanApproval ? "Plan approval continued." : "UX mock reply.";
    if (continuingPlanApproval) planApprovalContinued = true;
    response.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache",
      connection: "keep-alive",
    });
    response.flushHeaders();
    const send = (payload) => {
      if (!response.destroyed) {
        response.write(`event: ${payload.type}\ndata: ${JSON.stringify(payload)}\n\n`);
      }
    };
    const streamText = async (text, index, type, delayMs) => {
      const points = Array.from(text);
      for (let offset = 0; offset < points.length; offset += 2) {
        if (response.destroyed) return;
        send({
          type: "content_block_delta",
          index,
          delta: type === "thinking" ? { type: "thinking_delta", thinking: points.slice(offset, offset + 2).join("") } : { type: "text_delta", text: points.slice(offset, offset + 2).join("") },
        });
        await pause(delayMs, response);
      }
    };

    try {
      if (asksForPlanApproval) {
        send({
          type: "message_start",
          message: {
            id: "ux-plan-approval-message",
            type: "message",
            role: "assistant",
            model: "mock-model",
            content: [],
            usage: { input_tokens: 3, output_tokens: 0 },
          },
        });
        send({
          type: "content_block_start",
          index: 0,
          content_block: {
            type: "tool_use",
            id: "toolu_exit_plan_mode",
            name: "ExitPlanMode",
            input: { plan: "Implement the approved plan." },
          },
        });
        send({ type: "content_block_stop", index: 0 });
        send({
          type: "message_delta",
          delta: { stop_reason: "tool_use", stop_sequence: null },
          usage: { output_tokens: 12 },
        });
        send({ type: "message_stop" });
        response.end();
        return;
      }
      send({
        type: "message_start",
        message: {
          id: "ux-reasoning-message",
          type: "message",
          role: "assistant",
          model: "mock-model",
          content: [],
          usage: { input_tokens: 3, output_tokens: 0 },
        },
      });
      send({ type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "" } });
      await streamText(REASONING_TEXT, 0, "thinking", 24);
      send({ type: "content_block_stop", index: 0 });
      send({ type: "content_block_start", index: 1, content_block: { type: "text", text: "" } });
      await streamText(replyText, 1, "text", 8);
      send({ type: "content_block_stop", index: 1 });
      send({
        type: "message_delta",
        delta: { stop_reason: "end_turn", stop_sequence: null },
        usage: { output_tokens: Array.from(REASONING_TEXT).length + Array.from("UX mock reply.").length },
      });
      send({ type: "message_stop" });
      response.end();
    } catch {
      response.destroy();
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(MOCK_PORT, "127.0.0.1", resolve);
  });
  return server;
}

async function run() {
  required(join(DIST, "index.html"), "先运行 bash scripts/build-dcode-ui.sh");
  required(join(WC, "packages", "server", "dist", "entry-http.js"), "先构建 ZCode Server");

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
    mock = await startReasoningMock();
    log(`reasoning mock 就绪：${MOCK_BASE}`);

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
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(10000);
    await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await waitForSessionReady(page);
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

    log("检查思考过程流式展开、缓冲与排版");
    const reasoning = page.locator(".reasoning").first();
    await reasoning.waitFor({ state: "visible", timeout: 10000 });
    await page.waitForFunction(
      () => document.querySelector(".reasoning")?.getAttribute("data-state") === "streaming",
      null,
      { timeout: 10000 },
    );
    if ((await reasoning.getAttribute("data-expanded")) !== "true") {
      throw new Error("运行态思考过程未自动展开");
    }
    if ((await reasoning.getAttribute("aria-busy")) !== "true") {
      throw new Error("运行态思考过程缺少 aria-busy");
    }
    const initialReasoningLength = await reasoning
      .locator(".reasoning-text")
      .evaluate((element) => element.textContent?.length ?? 0);
    await page.waitForFunction(
      (length) => (document.querySelector(".reasoning-text")?.textContent?.length ?? 0) > length + 4,
      initialReasoningLength,
      { timeout: 5000 },
    );
    await page.waitForFunction(
      () => {
        const root = document.querySelector(".reasoning");
        const visible = document.querySelector(".reasoning-text")?.textContent?.length ?? 0;
        const canonical = Number(root?.getAttribute("data-text-length") ?? 0);
        return root?.getAttribute("data-revealing") === "true" && visible > 0 && visible < canonical;
      },
      null,
      { timeout: 5000 },
    );
    if ((await reasoning.locator(".reasoning-stream-caret").count()) !== 1) {
      throw new Error("运行态思考过程缺少流式光标");
    }
    await page.waitForSelector('.stat-pill.live .live-reading[data-live-phase="generating"]', {
      timeout: 10_000,
    });
    await page.waitForFunction(
      () => /tok\/s/.test(document.querySelector(".stat-pill.live .live-rate")?.textContent ?? ""),
      null,
      { timeout: 10_000 },
    );
    const liveGeneratingText = await page.locator(".stat-pill.live").innerText();
    if (!liveGeneratingText.includes("token")) {
      throw new Error(`实时状态栏缺少输出 Token：${liveGeneratingText}`);
    }
    await page.locator(".stat-pill.live").click();
    await page.waitForSelector(".stat-popover", { timeout: 5_000 });
    const liveGeneratingDetails = await page.locator(".stat-popover").innerText();
    for (const label of ["实时速度", "平均速度", "首字延迟", "统计口径"]) {
      if (!liveGeneratingDetails.includes(label)) {
        throw new Error(`实时 Token 明细缺少：${label}`);
      }
    }
    await page.keyboard.press("Escape");
    const reasoningFont = await reasoning
      .locator(".reasoning-text")
      .evaluate((element) => getComputedStyle(element).fontFamily);
    await beginDisclosureTrace(page, ".reasoning");
    await page.waitForFunction(
      () => document.querySelector(".reasoning")?.getAttribute("data-state") === "complete",
      null,
      { timeout: 10000 },
    );
    await endDisclosureTrace(page, "思考自动收起");
    await page.waitForFunction(
      () => document.querySelector(".reasoning")?.getAttribute("data-expanded") === "false",
      null,
      { timeout: 10000 },
    );
    if ((await reasoning.locator(".reasoning-stream-caret").count()) !== 0) {
      throw new Error("思考完成后仍保留流式光标");
    }
    if ((await reasoning.getAttribute("data-revealing")) !== "false") {
      throw new Error("思考完成后 reveal 未追上");
    }
    const canonicalReasoningLength = Number(await reasoning.getAttribute("data-text-length"));
    await reasoning.locator(".reasoning-toggle").click();
    await page.waitForSelector(".reasoning-body", { timeout: 5000 });
    const expandedReasoning = await reasoning.locator(".reasoning-text").innerText();
    if (!expandedReasoning.includes("会话投影") || !expandedReasoning.includes("自动收起")) {
      throw new Error("展开后的思考内容不完整");
    }
    if (expandedReasoning.length !== canonicalReasoningLength) {
      throw new Error(`展开后的思考长度不一致：${expandedReasoning.length}/${canonicalReasoningLength}`);
    }
    await assertDisclosureClose(page, ".reasoning", ".reasoning-toggle", "思考披露");
    await reasoning.locator(".reasoning-toggle").click();
    await page.waitForSelector(
      '.reasoning .animated-disclosure[data-open="true"][data-animating="true"]',
      { timeout: 2000 },
    );
    await page.waitForFunction(
      () => {
        const disclosure = document.querySelector(".reasoning .animated-disclosure");
        return Boolean(
          disclosure &&
            !disclosure.hasAttribute("data-animating") &&
            getComputedStyle(disclosure).overflow === "visible",
        );
      },
      null,
      { timeout: 2000 },
    );
    log("思考披露动画、退场隔离与焦点溢出恢复通过");

    log("检查工具组、工具卡与快速反切的逐帧退场");
    const motionPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    motionPage.setDefaultTimeout(10000);
    try {
      await motionPage.goto(`${SERVER_BASE}/?visual=tools`, { waitUntil: "domcontentloaded" });
      await motionPage.waitForSelector(".tool-group-body", { timeout: 10000 });
      await assertDisclosureClose(motionPage, ".tool-card", ".tool-head", "工具卡披露");
      await assertDisclosureRapidReopen(motionPage, ".tool-card", ".tool-head", "工具卡快速反切");
      const nestedToolToggle = motionPage.locator(".tool-card").first().locator(".tool-head");
      if ((await nestedToolToggle.getAttribute("aria-expanded")) !== "true") await nestedToolToggle.click();
      await waitForDisclosureState(motionPage, ".tool-card", true, false);
      await assertDisclosureClose(motionPage, ".tool-group", ".tool-group-head", "工具组披露");

      await motionPage.locator(".tool-group-head").first().click();
      await waitForDisclosureState(motionPage, ".tool-group", true, false);
      await motionPage.emulateMedia({ reducedMotion: "reduce" });
      const reducedToolToggle = motionPage.locator(".tool-card").first().locator(".tool-head");
      if ((await reducedToolToggle.getAttribute("aria-expanded")) !== "true") await reducedToolToggle.click();
      await waitForDisclosureState(motionPage, ".tool-card", true, false);
      await reducedToolToggle.click();
      await motionPage
        .locator(".tool-card")
        .first()
        .locator(".animated-disclosure")
        .waitFor({ state: "detached", timeout: 1000 });
      await motionPage.emulateMedia({ reducedMotion: "no-preference" });
      log("工具披露 reduced motion 立即展开/卸载通过");
    } finally {
      await motionPage.close().catch(() => undefined);
    }

    await page.waitForFunction(
      (text) => document.body.innerText.includes(text),
      "UX mock reply.",
      { timeout: 30000 },
    );
    await page.waitForSelector('.stat-pill.live .live-reading[data-live-phase="idle"]', {
      timeout: 10_000,
    });
    await page.waitForSelector('.stat-pill.live .live-reading[data-live-exact="true"]', {
      timeout: 10_000,
    });
    await page.locator(".stat-pill.live").click();
    await page.waitForSelector(".stat-popover", { timeout: 5_000 });
    const settledLiveDetails = await page.locator(".stat-popover").innerText();
    if (!settledLiveDetails.includes("上次请求输出")) {
      throw new Error(`空闲状态未使用精确请求指标：${settledLiveDetails}`);
    }
    await page.keyboard.press("Escape");
    const assistantFont = await page
      .locator(".assistant-text")
      .first()
      .evaluate((element) => getComputedStyle(element).fontFamily);
    if (reasoningFont === assistantFont) {
      throw new Error(`思考与正文字体未区分：${reasoningFont}`);
    }
    log(`思考过程流式与字体区分通过：${reasoningFont}`);

    log("检查宽屏对话内容列与输入区对齐");
    for (const width of [1280, 1600]) {
      await page.setViewportSize({ width, height: 900 });
      await settleLayout(page);
      const geometry = await readConversationGeometry(page, [
        ".assistant-text",
        ".assistant-text .markdown",
        ".reasoning",
        ".composer",
        ".message.user .bubble",
      ]);
      for (const selector of [".assistant-text", ".assistant-text .markdown", ".reasoning"]) {
        const element = geometry.elements[selector];
        if (!element) throw new Error(`宽屏对话缺少元素：${selector}`);
        assertClose(element.width, geometry.contentWidth, `${width}px ${selector} 宽度`);
      }
      const composer = geometry.elements[".composer"];
      if (!composer) throw new Error("宽屏对话缺少输入区");
      assertClose(composer.left, geometry.contentLeft, `${width}px 输入区左边缘`);
      assertClose(composer.right, geometry.contentRight, `${width}px 输入区右边缘`);
      const bubble = geometry.elements[".message.user .bubble"];
      if (!bubble) throw new Error("宽屏对话缺少用户气泡");
      assertClose(bubble.right, geometry.contentRight, `${width}px 用户气泡右边缘`);
      if (bubble.width > geometry.contentWidth * 0.72 + 1) {
        throw new Error(`${width}px 用户气泡超过 72% 上限：${bubble.width}/${geometry.contentWidth}`);
      }
      if (geometry.documentScrollWidth > geometry.viewportWidth) {
        throw new Error(
          `${width}px 对话出现横向溢出：${geometry.documentScrollWidth}/${geometry.viewportWidth}`,
        );
      }
      log(
        `${width}px 内容列=${geometry.contentWidth.toFixed(1)}px，正文/Markdown/思考/输入区均占满并对齐`,
      );
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    log("检查应用外壳单一滚动层");
    const shellScroll = await page.evaluate(() => {
      const root = document.getElementById("root");
      const app = document.querySelector(".app");
      const conversation = document.querySelector(".conversation");
      if (!root || !app || !conversation) throw new Error("应用外壳滚动容器缺失");
      return {
        htmlOverflow: getComputedStyle(document.documentElement).overflow,
        bodyOverflow: getComputedStyle(document.body).overflow,
        rootOverflow: getComputedStyle(root).overflow,
        appOverflow: getComputedStyle(app).overflow,
        conversationOverflow: getComputedStyle(conversation).overflow,
        overscrollBehavior: getComputedStyle(conversation).overscrollBehavior,
        windowScrollY: window.scrollY,
      };
    });
    for (const key of ["htmlOverflow", "bodyOverflow", "rootOverflow", "appOverflow"]) {
      if (shellScroll[key] !== "hidden") {
        throw new Error(`应用外壳仍可滚动：${key}=${shellScroll[key]}`);
      }
    }
    if (shellScroll.conversationOverflow !== "auto") {
      throw new Error(`对话区不再是内部滚动容器：${shellScroll.conversationOverflow}`);
    }
    if (shellScroll.overscrollBehavior !== "contain") {
      throw new Error(`对话区未阻止滚动传递：${shellScroll.overscrollBehavior}`);
    }
    await page.evaluate(() => {
      const conversation = document.querySelector(".conversation");
      if (!conversation) throw new Error("对话区缺失");
      const probe = document.createElement("div");
      probe.dataset.layoutScrollProbe = "true";
      probe.style.height = "2400px";
      conversation.appendChild(probe);
      conversation.scrollTop = 0;
    });
    const conversationBox = await page.locator(".conversation").boundingBox();
    if (!conversationBox) throw new Error("无法读取对话区几何");
    await page.mouse.move(
      conversationBox.x + conversationBox.width / 2,
      conversationBox.y + Math.min(160, conversationBox.height / 2),
    );
    await page.mouse.wheel(0, 600);
    await page.waitForFunction(
      () => (document.querySelector(".conversation")?.scrollTop ?? 0) > 0,
      null,
      { timeout: 5000 },
    );
    const scrollProbe = await page.evaluate(() => ({
      conversationScrollTop: document.querySelector(".conversation")?.scrollTop ?? 0,
      windowScrollY: window.scrollY,
    }));
    if (scrollProbe.conversationScrollTop <= 0 || scrollProbe.windowScrollY !== 0) {
      throw new Error(`滚动边界错误：${JSON.stringify(scrollProbe)}`);
    }
    await page.evaluate(() => {
      document.querySelector("[data-layout-scroll-probe]")?.remove();
      const conversation = document.querySelector(".conversation");
      if (conversation) conversation.scrollTop = conversation.scrollHeight;
    });
    log("应用外壳不可滚动，对话区内部滚动通过");

    log("检查思考过程用户交互优先");
    await page.locator(".composer textarea").fill("再验证一次思考交互");
    await page.locator("button.send-button").click();
    const secondReasoning = page.locator(".reasoning").last();
    await page.waitForFunction(
      () => {
        const rows = document.querySelectorAll(".reasoning");
        return rows.length >= 2 && rows[rows.length - 1]?.getAttribute("data-state") === "streaming";
      },
      null,
      { timeout: 10000 },
    );
    await secondReasoning.locator(".reasoning-toggle").click();
    await page.waitForFunction(
      () => document.querySelectorAll(".reasoning")[1]?.getAttribute("data-expanded") === "false",
      null,
      { timeout: 5000 },
    );
    await page.waitForTimeout(250);
    if ((await secondReasoning.getAttribute("data-expanded")) !== "false") {
      throw new Error("流式手动收起后被自动规则强制展开");
    }
    await secondReasoning.locator(".reasoning-toggle").click();
    await page.waitForFunction(
      () => document.querySelectorAll(".reasoning")[1]?.getAttribute("data-expanded") === "true",
      null,
      { timeout: 5000 },
    );
    await page.waitForFunction(
      () => {
        const row = document.querySelectorAll(".reasoning")[1];
        return row?.getAttribute("data-state") === "complete" && row.getAttribute("data-revealing") === "false";
      },
      null,
      { timeout: 10000 },
    );
    if ((await secondReasoning.getAttribute("data-expanded")) !== "true") {
      throw new Error("完成前手动展开后被自动规则强制收起");
    }
    await secondReasoning.locator(".reasoning-toggle").click();
    await page.waitForFunction(
      () => {
        const messages = document.querySelectorAll(".message.assistant");
        return messages.length >= 2 && messages[messages.length - 1]?.textContent?.includes("UX mock reply.");
      },
      null,
      { timeout: 30000 },
    );
    log("思考过程手动收起/展开优先通过");

    await page.waitForFunction(
      () => document.querySelector(".workspace-sessions .session.active .session-title")?.textContent !== "新会话",
      null,
      { timeout: 10000 },
    );
    const sessionTitle = await page.locator(".workspace-sessions .session.active .session-title").innerText();
    log(`会话标题：${sessionTitle}`);

    log("中性气泡、输入聚焦反馈与加号几何");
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
      const matrix = new DOMMatrixReadOnly(style.transform);
      return {
        border: style.borderColor,
        shadow: style.boxShadow,
        translateY: matrix.m42,
      };
    });
    await page.locator(".composer textarea").click();
    await page.waitForTimeout(300);
    const composerAfterFocus = await page.evaluate(() => {
      const style = getComputedStyle(document.querySelector(".composer"));
      const matrix = new DOMMatrixReadOnly(style.transform);
      return {
        border: style.borderColor,
        shadow: style.boxShadow,
        translateY: matrix.m42,
      };
    });
    if (
      composerAfterFocus.border === composerBeforeFocus.border ||
      composerAfterFocus.shadow === composerBeforeFocus.shadow ||
      composerAfterFocus.translateY >= -1
    ) {
      throw new Error(
        `输入区聚焦缺少边框、柔光或上浮反馈：before=${JSON.stringify(composerBeforeFocus)} after=${JSON.stringify(composerAfterFocus)}`,
      );
    }
    await page.locator(".conversation").click({ position: { x: 20, y: 20 } });

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator(".composer textarea").focus();
    const reducedComposer = await page.locator(".composer").evaluate((composer) => {
      const style = getComputedStyle(composer);
      return { transform: style.transform, transition: style.transitionDuration };
    });
    const reducedTransitionSeconds = Number.parseFloat(reducedComposer.transition);
    if (
      reducedComposer.transform !== "none" ||
      !Number.isFinite(reducedTransitionSeconds) ||
      reducedTransitionSeconds > 0.001
    ) {
      throw new Error(`reduced motion 下输入区仍有位移或过渡：${JSON.stringify(reducedComposer)}`);
    }
    await page.emulateMedia({ reducedMotion: "no-preference" });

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
    const compactOption = page.locator(".composer-command-item").filter({
      has: page.locator(".composer-command-name", { hasText: /^\/compact\s*$/ }),
    });
    if ((await compactOption.count()) !== 1) {
      throw new Error(`斜杠过滤后 /compact 选项不唯一：${slashOptions.join(" | ")}`);
    }
    await compactOption.click();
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
    await assertPopoverAnchored(page, ".model-popover", ".model-trigger", "模型菜单");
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
    const normalArchiveMatches = await page
      .locator(".workspace-sessions > ul.session-list > li.session")
      .filter({ hasText: sessionTitle })
      .count();
    if (normalArchiveMatches !== 0) {
      throw new Error(`归档会话仍出现在普通列表：${sessionTitle}（${normalArchiveMatches} 条）`);
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "archived.png") });

    log("刷新后归档会话仍只出现在归档分区");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await waitForSessionReady(page);
    await page.waitForFunction(
      (title) => {
        const normal = document.querySelector(".workspace-sessions > ul.session-list");
        const archiveCount = document.querySelector(".archive-filter span");
        return normal?.textContent?.includes(title) || Boolean(archiveCount);
      },
      sessionTitle,
      { timeout: 15000 },
    );
    const normalArchiveMatchesAfterReload = await page
      .locator(".workspace-sessions > ul.session-list > li.session")
      .filter({ hasText: sessionTitle })
      .count();
    if (normalArchiveMatchesAfterReload !== 0) {
      throw new Error(`刷新后归档会话仍出现在普通列表：${sessionTitle}`);
    }
    await page.locator(".archive-filter").click();
    await page.waitForFunction(
      (title) => document.querySelector(".archived-block")?.textContent?.includes(title),
      sessionTitle,
      { timeout: 10000 },
    );
    const archivedMatchesAfterReload = await page
      .locator(".archived-block .session")
      .filter({ hasText: sessionTitle })
      .count();
    if (archivedMatchesAfterReload !== 1) {
      throw new Error(`刷新后归档列表不是唯一一条：${sessionTitle}（${archivedMatchesAfterReload} 条）`);
    }

    log("恢复归档会话");
    await page
      .locator(".archived-block .session", { hasText: sessionTitle })
      .getByRole("button", { name: "恢复" })
      .click();
    await page.waitForFunction(
      (title) => {
        const normal = document.querySelector(".workspace-sessions > ul.session-list");
        const archived = document.querySelector(".archived-block");
        return normal?.textContent?.includes(title) && !archived?.textContent?.includes(title);
      },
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
    await waitForSessionReady(page);
    await page.screenshot({ path: join(ARTIFACT_DIR, "workspace-two.png") });

    await page.locator(".workspace-row:not(.active) .workspace-main").first().click();
    await page.waitForFunction(
      () => document.querySelector(".workspace-row.active .workspace-label")?.textContent === "workspace",
      null,
      { timeout: 20000 },
    );
    await page.waitForSelector(".workspace-sessions .session", { timeout: 15000 });
    await waitForSessionReady(page);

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
    if (!aboutText.includes(`v${UI_VERSION}`)) throw new Error(`关于页版本未更新：${aboutText}`);
    if (!aboutText.includes(UI_PHASE)) throw new Error(`关于页缺少产品阶段：${aboutText}`);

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
    await page.waitForSelector(".session-insights-popover", { timeout: 30000 });
    const contextPopover = await page.evaluate(() => {
      const panel = document.querySelector(".session-insights-popover");
      const meter = document.querySelector(".context-meter");
      if (!panel || !meter) throw new Error("缺少上下文浮层或触发器");
      const panelRect = panel.getBoundingClientRect();
      const meterRect = meter.getBoundingClientRect();
      const subagents = panel.querySelector(".insights-subagents");
      const summary = panel.querySelector("[data-si-context-summary]");
      return {
        environment: panel.querySelector(".insights-environment")?.textContent ?? "",
        segments: panel.querySelectorAll(".insights-composition-segment").length,
        columns: panel.querySelectorAll(".insights-delta-column").length,
        stats: panel.querySelector(".insights-stats")?.textContent ?? "",
        summary: summary?.textContent ?? "",
        summaryRows: summary?.querySelectorAll(".cp-row").length ?? 0,
        summaryAfterSubagents: Boolean(
          subagents && summary && (subagents.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING),
        ),
        nestedDialogs: panel.querySelectorAll('[role="dialog"]').length,
        width: Math.round(panelRect.width),
        radius: getComputedStyle(panel).borderRadius,
        gap: Math.round(meterRect.top - panelRect.bottom),
        header: panel.querySelector(".insights-context-head")?.textContent ?? "",
      };
    });
    if (!contextPopover.environment.trim()) {
      throw new Error("上下文浮层缺少环境路径");
    }
    if (contextPopover.segments < 3 || contextPopover.columns !== 20) {
      throw new Error(`上下文分段条数量异常：${contextPopover.segments}`);
    }
    if (contextPopover.width !== 360 || contextPopover.radius !== "14px") {
      throw new Error(`上下文浮层尺寸异常：${contextPopover.width}/${contextPopover.radius}`);
    }
    if (contextPopover.gap < 4 || contextPopover.gap > 16) {
      throw new Error(`上下文浮层未锚定在触发器上方：gap=${contextPopover.gap}`);
    }
    if (!contextPopover.header.includes("235.8k") || !contextPopover.header.includes("23.6%")) {
      throw new Error(`上下文头部读数异常：${contextPopover.header}`);
    }
    for (const label of ["118", "14", "4", "1"]) {
      if (!contextPopover.stats.includes(label)) {
        throw new Error(`上下文统计缺少 ${label}：${contextPopover.stats}`);
      }
    }
    for (const label of ["上下文已用", "系统提示词", "工具定义", "对话消息"]) {
      if (!contextPopover.summary.includes(label)) {
        throw new Error(`上下文摘要缺少 ${label}：${contextPopover.summary}`);
      }
    }
    if (contextPopover.summaryRows !== 3) {
      throw new Error(`上下文摘要图例行数异常：${contextPopover.summaryRows}`);
    }
    if (!contextPopover.summaryAfterSubagents) {
      throw new Error("上下文摘要未显示在会话面板下方");
    }
    if (contextPopover.nestedDialogs !== 0) {
      throw new Error(`上下文摘要引入了嵌套对话框：${contextPopover.nestedDialogs}`);
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "context-popover.png") });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector(".session-insights-popover"), null, {
      timeout: 5000,
    });

    log("子智能体入口与时间线");
    await page.goto(`${SERVER_BASE}/?popover=subagents`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".insights-subagent-row", { timeout: 30000 });
    if ((await page.locator(".subagent-entry").count()) !== 1) {
      throw new Error("子智能体顶栏入口缺失");
    }
    const subagentText = await page.locator(".insights-subagents").innerText();
    if (!subagentText.includes("独立验收 ZCode 修复") || !subagentText.includes("1分37秒")) {
      throw new Error(`子智能体列表异常：${subagentText}`);
    }
    await page.keyboard.press("Escape");
    await page.goto(`${SERVER_BASE}/?visual=timeline`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".timeline-column", { timeout: 30000 });
    await page.getByRole("button", { name: "Turn", exact: true }).click();
    await page.getByRole("button", { name: "Delta", exact: true }).click();
    await page.locator(".timeline-column").first().click();
    await page.waitForSelector(".timeline-detail", { timeout: 5000 });
    if (!(await page.locator(".timeline-detail").innerText()).includes("输入")) {
      throw new Error("时间线请求详情缺少输入 token");
    }

    await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await waitForSessionReady(page);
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
    await waitForSessionReady(page);
    await page.locator(".mode-trigger").click();
    await page.waitForSelector(".mode-menu", { timeout: 10000 });
    await assertPopoverAnchored(page, ".mode-menu", ".mode-trigger", "模式菜单");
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
    await waitForSessionReady(page);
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
    await assertDialogLayout(page, ".dialog-confirm", "完全访问确认");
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

    // V4 的 planEnabled 与权限模式独立：选择“计划模式”会开启计划闸门，但当前
    // yolo 权限模式保持不变。这正是用户日志中 mode=yolo 仍触发 ExitPlanMode 的状态。
    await page.locator(".mode-trigger").click();
    await page.waitForSelector(".mode-menu", { timeout: 10000 });
    await page.locator(".mode-menu-item", { hasText: "计划模式" }).click();
    await page.waitForFunction(() => !document.querySelector(".mode-menu"), null, {
      timeout: 10000,
    });
    if ((await page.locator(".mode-trigger-label").innerText()) !== "完全访问") {
      throw new Error("开启计划闸门后完全访问模式被意外改变");
    }

    log("完全访问下真实 ExitPlanMode 仍必须提供可点击的计划审批入口");
    await page.locator(".composer textarea").fill("__DCODE_PLAN_APPROVAL__");
    await page.locator("button.send-button").click();
    await page.waitForSelector('.interaction-panel[data-interaction-kind="userInput"]', {
      timeout: 15000,
    });
    if ((await page.locator(".mode-trigger-label").innerText()) !== "完全访问") {
      throw new Error("计划审批触发前权限模式不是完全访问");
    }
    const planPanelText = await page.locator(".interaction-panel").innerText();
    if (!planPanelText.includes("计划审批") || !planPanelText.includes("批准并退出计划模式")) {
      throw new Error(`计划审批入口缺失：${planPanelText}`);
    }
    await assertInteractionPanelLayout(page, "桌面完全访问计划审批");
    await page.screenshot({ path: join(ARTIFACT_DIR, "plan-approval.png") });

    await page.setViewportSize({ width: 390, height: 844 });
    await assertInteractionPanelLayout(page, "390px 完全访问计划审批");
    await page.screenshot({ path: join(ARTIFACT_DIR, "plan-approval-390.png") });
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.getByTestId("user-input-option-approve").click();
    await page.waitForFunction(() => !document.querySelector(".interaction-panel"), null, {
      timeout: 10000,
    });
    await page.waitForFunction(
      () => document.body.innerText.includes("Plan approval continued."),
      null,
      { timeout: 30000 },
    );
    log("计划审批批准后任务继续，面板正常收场");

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
    const errorBanners = await page.locator(".error-banner").allInnerTexts();
    if (errorBanners.some((text) => text.includes("新会话未能恢复"))) {
      throw new Error(`新会话模式恢复出现错误：${errorBanners.join(" | ")}`);
    }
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

    log("DSH 风格状态栏读数、运行态与明细");
    await page.goto(`${SERVER_BASE}/?visual=statusbar`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".statusbar .stat-pill", { timeout: 30000 });
    const statusReadings = ["7 轮 159 步", "117 tok/s", "68.2M tok", "缓存命中 99%", "68.7 tok/s", "1,248 token", "71%"];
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
    for (const label of ["模型", "推理档位", "工具调用", "模型用时", "工具调用用时", "统计范围"]) {
      if (!statDetails.includes(label)) throw new Error(`会话明细缺少：${label}`);
    }
    await page.locator(".stat-pill.usage").click();
    await page.waitForFunction(() => document.querySelectorAll(".stat-popover").length === 1, null, {
      timeout: 5000,
    });
    const popoverPortal = await page.evaluate(() => document.querySelector(".stat-popover")?.parentElement?.tagName);
    if (popoverPortal !== "BODY") throw new Error(`状态栏浮层未通过 portal 渲染：${popoverPortal}`);
    const usageDetails = await page.locator(".stat-popover").innerText();
    for (const label of ["缓存命中", "未缓存输入", "缓存读", "缓存写", "输出", "总计"]) {
      if (!usageDetails.includes(label)) throw new Error(`用量明细缺少：${label}`);
    }
    await page.locator(".stat-pill.live").click();
    await page.waitForFunction(() => document.querySelectorAll(".stat-popover").length === 1, null, {
      timeout: 5000,
    });
    const liveDetails = await page.locator(".stat-popover").innerText();
    for (const label of ["上次请求 TPS（精确）", "上次请求输出", "上次请求 TTFT", "请求模型", "统计口径"]) {
      if (!liveDetails.includes(label)) throw new Error(`实时 Token 明细缺少：${label}`);
    }
    await assertLiveDetailLayout(page, "桌面");
    await page.screenshot({ path: join(ARTIFACT_DIR, "statusbar-live-details.png") });
    await page.keyboard.press("Escape");
    await page.screenshot({ path: join(ARTIFACT_DIR, "statusbar-stats.png") });

    await page.goto(`${SERVER_BASE}/?visual=statusbar-running`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".statusbar .stat-pill.runtime", { timeout: 30000 });
    const runtimeText = await page.locator(".statusbar").innerText();
    if (
      !runtimeText.includes("Read · 24.0s") ||
      !runtimeText.includes("子 Agent 2 运行 / 3 结束") ||
      !runtimeText.includes("~53 tok/s") ||
      !runtimeText.includes("~2,123 token")
    ) {
      throw new Error(`运行态状态栏缺少数值：${runtimeText.replace(/\n/g, " | ")}`);
    }
    await page.locator(".stat-pill.runtime").click();
    await page.waitForSelector(".stat-popover", { timeout: 5000 });
    const runtimeDetails = await page.locator(".stat-popover").innerText();
    for (const label of ["当前工具", "活跃用时", "运行目标", "子 Agent"]) {
      if (!runtimeDetails.includes(label)) throw new Error(`运行态明细缺少：${label}`);
    }
    await page.keyboard.press("Escape");
    await page.locator(".stat-pill.subagents").click();
    await page.waitForSelector(".stat-popover", { timeout: 5000 });
    const subagentDetails = await page.locator(".stat-popover").innerText();
    if (!subagentDetails.includes("运行中") || !subagentDetails.includes("已结束")) {
      throw new Error(`子 Agent 明细缺失：${subagentDetails}`);
    }
    await page.keyboard.press("Escape");
    await page.screenshot({ path: join(ARTIFACT_DIR, "statusbar-runtime.png") });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${SERVER_BASE}/?visual=statusbar-running`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".statusbar .stat-pill.runtime", { timeout: 30000 });
    const narrow = await page.evaluate(() => {
      const runtime = document.querySelector(".stat-pill.runtime");
      const reading = document.querySelector(".runtime-reading");
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        runtimeVisible: Boolean(runtime && runtime.getBoundingClientRect().width > 0),
        runtimeWidth: Math.round(runtime?.getBoundingClientRect().width ?? 0),
        subagentWidth: Math.round(document.querySelector(".stat-pill.subagents")?.getBoundingClientRect().width ?? 0),
        readingHidden: reading ? getComputedStyle(reading).display === "none" : false,
        liveRateVisible: Boolean(
          document.querySelector(".stat-pill.live .live-rate")?.getBoundingClientRect().width,
        ),
        liveOutputHidden: getComputedStyle(
          document.querySelector(".stat-pill.live .live-output-group") ?? document.body,
        ).display === "none",
        runtimeLabel: runtime?.getAttribute("aria-label") ?? "",
      };
    });
    if (narrow.overflow) throw new Error("390px 状态栏横向溢出");
    if (!narrow.runtimeVisible || !narrow.readingHidden || !narrow.runtimeLabel.includes("Read")) {
      throw new Error(`390px 运行态降级异常：${JSON.stringify(narrow)}`);
    }
    if (narrow.runtimeWidth < 24 || narrow.subagentWidth < 24) {
      throw new Error(`390px 图标按钮点击目标过小：${JSON.stringify(narrow)}`);
    }
    if (!narrow.liveRateVisible || !narrow.liveOutputHidden) {
      throw new Error(`390px 实时速率降级异常：${JSON.stringify(narrow)}`);
    }
    await page.locator(".stat-pill.live").click();
    await page.waitForSelector(".stat-popover-live", { timeout: 5000 });
    await assertLiveDetailLayout(page, "390px");
    await page.screenshot({ path: join(ARTIFACT_DIR, "statusbar-live-details-390.png") });
    await page.keyboard.press("Escape");

    for (const width of [1100, 1024, 901]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector('.app[data-session-state="ready"]', { timeout: 30000 });
      if (await page.locator(".settings-back").count()) await page.locator(".settings-back").click();
      else await page.locator(".view-tab").first().click();
      await page.waitForSelector(".composer textarea", { timeout: 30000 });
      await page.locator(".composer textarea").fill(`状态栏几何检查 ${width}`);
      await page.locator("button.send-button").click();
      await page.waitForSelector(".statusbar .stat-pill.activity", { timeout: 30000 });
      const sidebarGeometry = await page.evaluate(() => {
        const bar = document.querySelector(".statusbar");
        const sidebar = document.querySelector(".sidebar");
        if (!bar) throw new Error("缺少状态栏");
        return {
          overflow: bar.scrollWidth > bar.clientWidth + 1,
          sidebarWidth: Math.round(sidebar?.getBoundingClientRect().width ?? 0),
          clientWidth: bar.clientWidth,
          scrollWidth: bar.scrollWidth,
        };
      });
      if (sidebarGeometry.sidebarWidth <= 0) throw new Error(`${width}px 侧栏未展开，无法验证实际容器宽度`);
      if (sidebarGeometry.overflow) {
        throw new Error(`${width}px 侧栏展开时状态栏溢出：${JSON.stringify(sidebarGeometry)}`);
      }
      if (width === 1100) {
        await page.locator(".stat-pill.activity").click();
        await page.waitForSelector(".stat-popover", { timeout: 5000 });
        await page.keyboard.press("Control+b");
        await page.waitForTimeout(250);
        const alignment = await page.evaluate(() => {
          const trigger = document.querySelector(".stat-pill.activity")?.getBoundingClientRect();
          const panel = document.querySelector(".stat-popover")?.getBoundingClientRect();
          return {
            triggerLeft: Math.round(trigger?.left ?? -1),
            panelLeft: Math.round(panel?.left ?? -1),
          };
        });
        if (alignment.triggerLeft < 0 || Math.abs(alignment.triggerLeft - alignment.panelLeft) > 1) {
          throw new Error(`侧栏切换后状态栏浮层未跟随：${JSON.stringify(alignment)}`);
        }
        await page.keyboard.press("Control+b");
        await page.keyboard.press("Escape");
      }
    }
    await page.setViewportSize({ width: 1280, height: 800 });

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

    log("检查代码、表格与工具过程占满内容列");
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto(`${SERVER_BASE}/?visual=1`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".md-code", { timeout: 30000 });
    await settleLayout(page);
    const blockGeometry = await readConversationGeometry(page, [
      ".assistant-text",
      ".md-code",
      ".md-table-wrap",
    ]);
    for (const selector of [".assistant-text", ".md-code", ".md-table-wrap"]) {
      const element = blockGeometry.elements[selector];
      if (!element) throw new Error(`静态夹具缺少元素：${selector}`);
      assertClose(element.width, blockGeometry.contentWidth, `1600px ${selector} 宽度`);
    }
    if (blockGeometry.documentScrollWidth > blockGeometry.viewportWidth) {
      throw new Error(
        `1600px 静态对话出现横向溢出：${blockGeometry.documentScrollWidth}/${blockGeometry.viewportWidth}`,
      );
    }

    await page.goto(`${SERVER_BASE}/?visual=tools`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".tool-group", { timeout: 30000 });
    await settleLayout(page);
    const toolGeometry = await readConversationGeometry(page, [".tool-group"]);
    const toolGroup = toolGeometry.elements[".tool-group"];
    if (!toolGroup) throw new Error("静态工具夹具缺少工具组");
    assertClose(toolGroup.width, toolGeometry.contentWidth, "1600px 工具组宽度");
    const toolCardGeometry = await page.evaluate(() => {
      const body = document.querySelector(".tool-group-body");
      const card = body?.querySelector(".tool-card");
      if (!body || !card) throw new Error("静态工具夹具缺少工具卡正文");
      const bodyStyle = getComputedStyle(body);
      const bodyRect = body.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      return {
        cardWidth: cardRect.width,
        bodyContentWidth:
          bodyRect.width -
          Number.parseFloat(bodyStyle.paddingLeft) -
          Number.parseFloat(bodyStyle.paddingRight),
        documentScrollWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
      };
    });
    assertClose(toolCardGeometry.cardWidth, toolCardGeometry.bodyContentWidth, "1600px 工具卡宽度");
    if (toolCardGeometry.documentScrollWidth > toolCardGeometry.viewportWidth) {
      throw new Error(
        `1600px 工具过程出现横向溢出：${toolCardGeometry.documentScrollWidth}/${toolCardGeometry.viewportWidth}`,
      );
    }
    log(`1600px 代码/表格/工具组=${blockGeometry.contentWidth.toFixed(1)}px，工具卡填满组正文`);

    await page.setViewportSize({ width: 768, height: 900 });
    await page.goto(`${SERVER_BASE}/?visual=1`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".md-code", { timeout: 30000 });
    await settleLayout(page);
    const narrowGeometry = await readConversationGeometry(page, [".assistant-text", ".md-code"]);
    for (const selector of [".assistant-text", ".md-code"]) {
      const element = narrowGeometry.elements[selector];
      if (!element) throw new Error(`窄屏夹具缺少元素：${selector}`);
      assertClose(element.width, narrowGeometry.contentWidth, `768px ${selector} 宽度`);
    }
    if (narrowGeometry.documentScrollWidth > narrowGeometry.viewportWidth) {
      throw new Error(
        `768px 对话出现横向溢出：${narrowGeometry.documentScrollWidth}/${narrowGeometry.viewportWidth}`,
      );
    }
    log("768px 内容列保持完整且无横向溢出");

    log("检查 390px 工具运行态与停止按钮可达性");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${SERVER_BASE}/?visual=tool-liveness`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".tool-live-strip", { timeout: 30000 });
    await settleLayout(page);
    const toolLivenessLayout = await page.evaluate(() => {
      const strip = document.querySelector(".tool-live-strip");
      const stop = document.querySelector(".tool-live-stop");
      if (!strip || !stop) throw new Error("390px 工具运行态或停止按钮缺失");
      const stripRect = strip.getBoundingClientRect();
      const stopRect = stop.getBoundingClientRect();
      const hit = document.elementFromPoint(
        stopRect.left + stopRect.width / 2,
        stopRect.top + stopRect.height / 2,
      );
      return {
        documentScrollWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
        stripLeft: stripRect.left,
        stripRight: stripRect.right,
        stopVisible:
          getComputedStyle(stop).display !== "none" &&
          getComputedStyle(stop).visibility !== "hidden" &&
          stopRect.width > 0 &&
          stopRect.height > 0,
        stopHit: Boolean(hit && (hit === stop || stop.contains(hit))),
      };
    });
    if (
      toolLivenessLayout.documentScrollWidth > toolLivenessLayout.viewportWidth ||
      toolLivenessLayout.stripLeft < 0 ||
      toolLivenessLayout.stripRight > toolLivenessLayout.viewportWidth
    ) {
      throw new Error(`390px 工具运行态横向溢出：${JSON.stringify(toolLivenessLayout)}`);
    }
    if (!toolLivenessLayout.stopVisible || !toolLivenessLayout.stopHit) {
      throw new Error(`390px 停止按钮不可见或被遮挡：${JSON.stringify(toolLivenessLayout)}`);
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "tool-liveness-390.png") });
    log("390px 工具运行态无横向溢出，停止按钮可点击");
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await page.screenshot({ path: join(ARTIFACT_DIR, "final.png") });
    log("PASS：dcode UX E2E 全部通过");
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
    if (mock) await new Promise((resolve) => mock.close(resolve)).catch(() => undefined);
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
