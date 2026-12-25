#!/usr/bin/env node
/**
 * dcode UX E2E: workspace/session flows, composer, conversation geometry,
 * settings, responsive drawer and scroll ownership against an isolated server.
 *
 * Run: bash scripts/e2e-ux.sh [--scenario <name>] [--list-scenarios]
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
import {
  formatUxScenarioList,
  parseUxScenarioArgs,
  selectUxScenarioFlow,
} from "./e2e-ux/planner.mjs";
import { runRedesign } from "./e2e-ux/redesign.mjs";
import { runWorkspaceSession } from "./e2e-ux/workspace-session.mjs";
import { runComposerModel } from "./e2e-ux/composer-model.mjs";
import { runWorkspaceManagement } from "./e2e-ux/workspace-management.mjs";
import { runPanelsStatusbar } from "./e2e-ux/panels-statusbar.mjs";
import { runResponsivePerf } from "./e2e-ux/responsive-perf.mjs";
import { runRefinement } from "./e2e-ux/refinement.mjs";
import { runChat } from "./e2e-ux/chat.mjs";
import { installMockChatClient } from "./e2e-ux/chat-fixture.mjs";
import { mockProviderConfig } from "./e2e-ux/fixtures.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CLI = parseUxScenarioArgs(process.argv.slice(2));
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

const SCENARIO_RUNNERS = Object.freeze({
  redesign: runRedesign,
  "workspace-session": runWorkspaceSession,
  "composer-model": runComposerModel,
  "workspace-management": runWorkspaceManagement,
  "panels-statusbar": runPanelsStatusbar,
  "responsive-perf": runResponsivePerf,
  refinement: runRefinement,
  chat: runChat,
});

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

async function resetScenarioPage(ctx, phase) {
  if (ctx.page) await ctx.page.close().catch(() => undefined);
  const page = await ctx.browser.newPage({ viewport: { width: 1280, height: 800 } });
  ctx.page = page;
  page.setDefaultTimeout(10000);
  if (phase === "chat") {
    await page.addInitScript(installMockChatClient);
    await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('.app[data-active-mode="chat"][data-mode-ready="true"]', { timeout: 30000 });
    log(`场景 reset：${phase}（chat cold start + mock ChatClient）`);
    return;
  }
  await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
  await waitForSessionReady(page);
  // A fresh browser context clears UI storage; Ctrl+N also guarantees that no
  // selected scenario inherits the previous scenario's active server session.
  await page.keyboard.press("Control+n");
  await page.waitForSelector(".home-view", { timeout: 10000 });
  await waitForSessionReady(page);
  log(`场景 reset：${phase}（新 browser context + 新会话）`);
}

async function prepareCompletedSession(ctx, label) {
  const { page, log } = ctx;
  log(`场景准备：发送一条 mock 消息并等待会话标题生成（${label}）`);
  await page.locator(".composer textarea").fill(`你好，UX E2E（${label}）`);
  await page.locator("button.send-button").click();
  await page.waitForFunction(
    () => document.body.innerText.includes("UX mock reply."),
    null,
    { timeout: 30000 },
  );
  await page.waitForFunction(
    () => document.querySelector(".workspace-sessions .session.active .session-title")?.textContent !== "新会话",
    null,
    { timeout: 10000 },
  );
  return page.locator(".workspace-sessions .session.active .session-title").innerText();
}

async function archiveOtherSessions(ctx) {
  const { page, log } = ctx;
  const selector = ".workspace-sessions > ul.session-list > li.session:not(.active)";
  for (let archived = 0; ; archived += 1) {
    const count = await page.locator(selector).count();
    if (count === 0) {
      log(`场景 reset：已归档其他正常会话 ${archived} 条`);
      return;
    }
    const row = page.locator(selector).first();
    await row.hover();
    await row.locator(".session-actions button[aria-label^='归档']").click();
    await page.waitForFunction(
      (before) => document.querySelectorAll(".workspace-sessions > ul.session-list > li.session:not(.active)").length < before,
      count,
      { timeout: 10000 },
    );
  }
}

async function run(scenarioFlow) {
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
    `${JSON.stringify(mockProviderConfig(MOCK_BASE), null, 2)}\n`,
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
    const ctx = {
      browser,
      page: null,
      log,
      join,
      SERVER_BASE,
      ARTIFACT_DIR,
      WORKSPACE_DIR,
      WORKSPACE_TWO,
      UI_VERSION,
      UI_PHASE,
      waitForSessionReady,
      assertLiveDetailLayout,
      assertInteractionPanelLayout,
      assertPopoverAnchored,
      assertDialogLayout,
      settleLayout,
      beginDisclosureTrace,
      endDisclosureTrace,
      waitForDisclosureState,
      assertDisclosureClose,
      assertDisclosureRapidReopen,
      readConversationGeometry,
      assertClose,
      prepareCompletedSession,
      archiveOtherSessions,
    };
    for (const phase of scenarioFlow) {
      log(`场景开始：${phase}`);
      await resetScenarioPage(ctx, phase);
      await SCENARIO_RUNNERS[phase](ctx);
      log(`场景完成：${phase}`);
    }

    await ctx.page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
    await ctx.page.waitForFunction(
      () => Boolean(document.querySelector(".conn-state.connected")) ||
        Boolean(document.querySelector('.app[data-active-mode="chat"][data-mode-ready="true"]')),
      undefined,
      { timeout: 30000 },
    );
    await ctx.page.screenshot({ path: join(ARTIFACT_DIR, "final.png") });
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

if (CLI.listScenarios) {
  console.log(formatUxScenarioList());
} else {
  await run(selectUxScenarioFlow(CLI.scenarioValues));
}
