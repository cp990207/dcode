#!/usr/bin/env node
/** Real Electron chat IPC/persistence probe with an isolated profile and mock model. */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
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
const ARTIFACT_DIR = process.env.DCODE_DESKTOP_CHAT_ARTIFACT_DIR
  ? resolve(process.env.DCODE_DESKTOP_CHAT_ARTIFACT_DIR)
  : join(ROOT, "artifacts", "phase27-chat", "desktop");
const TSX = join(WC, "node_modules", "tsx", "dist", "cli.mjs");
const MOCK_BIN = join(ROOT, "references", "dsh", "packages", "test-support", "llm-mock-server", "src", "bin.ts");
const requireWc = createRequire(pathToFileURL(join(WC, "package.json")));
const { chromium } = requireWc("playwright-core");

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));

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

function writeProfile(runDir, mockPort) {
  mkdirSync(join(runDir, "workspace"), { recursive: true });
  mkdirSync(join(runDir, "zcode-data", ".zcode", "v2"), { recursive: true });
  writeFileSync(join(runDir, "theme.json"), `${JSON.stringify({ theme: "dark" })}\n`);
  writeFileSync(join(runDir, "window-state.json"), `${JSON.stringify({ width: 1366, height: 768 })}\n`);
  writeFileSync(
    join(runDir, "zcode-data", ".zcode", "v2", "provider_config.json"),
    `${JSON.stringify(mockProviderConfig(`http://127.0.0.1:${mockPort}`), null, 2)}\n`,
  );
  writeFileSync(join(runDir, "ui-storage.json"), `${JSON.stringify({
    "dcode-mode-state:v1": JSON.stringify({
      activeMode: "chat",
      modes: {
        code: { sidebarCollapsed: false, sessionQuery: "" },
        chat: { sidebarCollapsed: false, sessionQuery: "", activeChatId: null, readingPositions: {} },
        work: { sidebarCollapsed: false, sessionQuery: "" },
      },
      drafts: {},
      collapsed: false,
      tab: "chat",
    }),
  }, null, 2)}\n`);
}

async function launch(runDir, mockPort) {
  const debuggingPort = await freePort();
  const child = spawn(EXE, ["--remote-debugging-port=" + debuggingPort], {
    cwd: runDir,
    env: desktopTestEnv({
      DCODE_USER_DATA_DIR: runDir,
      DCODE_WORKSPACE: join(runDir, "workspace"),
      DCODE_DESKTOP_QUIET: "1",
    }),
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk.toString(); });
  child.stderr.on("data", (chunk) => { output += chunk.toString(); });
  await waitForJson(`http://127.0.0.1:${debuggingPort}/json/version`, 60_000);
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${debuggingPort}`);
  const deadline = Date.now() + 60_000;
  let page;
  while (Date.now() < deadline) {
    page = browser.contexts().flatMap((context) => context.pages()).find((candidate) =>
      candidate.url().startsWith("http://127.0.0.1:") && !candidate.url().includes("startup"),
    );
    if (page) {
      try {
        await page.waitForSelector('.app[data-active-mode="chat"][data-mode-ready="true"]', { timeout: 5000 });
        break;
      } catch {
        page = undefined;
      }
    }
    await sleep(200);
  }
  if (!page) throw new Error(`Electron chat UI not ready\n${output}`);
  return { child, browser, page, debuggingPort, output: () => output };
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
  mock.stdout.on("data", (chunk) => { mockLog += chunk.toString(); });
  mock.stderr.on("data", (chunk) => { mockLog += chunk.toString(); });
  const runDir = join(ROOT, "workbench", ".work", `desktop-chat-${Date.now()}`);
  writeProfile(runDir, mockPort);
  let active;
  try {
    await sleep(1500);
    active = await launch(runDir, mockPort);
    const { page } = active;
    if (await page.locator(".conn-state.connected").count()) throw new Error("chat cold start connected Code");
    await page.locator(".chat-composer textarea").fill("桌面聊天持久化测试");
    await page.locator(".chat-send-button").click();
    await page.waitForFunction(() => document.body.innerText.includes("mock response recovered"), undefined, { timeout: 30000 });
    await page.waitForSelector(".chat-conversation-row", { timeout: 10000 });
    const conversationFiles = readdirSync(join(runDir, "chat", "conversations")).filter((name) => name.endsWith(".json"));
    if (conversationFiles.length !== 1) throw new Error(`expected one conversation file, got ${conversationFiles.length}`);
    const screenshot = join(ARTIFACT_DIR, "desktop-chat-thread.png");
    await page.screenshot({ path: screenshot, animations: "disabled" });

    const searchKey = "dcode-desktop-search-secret";
    const savedSearchSettings = await page.evaluate(async (key) => (
      window.dcodeDesktop.chat.saveStandaloneSearchCredential("deepseek", key)
    ), searchKey);
    if (!savedSearchSettings.configured.deepseek || !savedSearchSettings.standalone.deepseek) {
      throw new Error("standalone search credential was not saved");
    }
    if (JSON.stringify(savedSearchSettings).includes(searchKey)) {
      throw new Error("standalone search credential was returned to the renderer");
    }
    const credentialFile = readFileSync(join(runDir, "chat", "search-credentials.json"), "utf8");
    if (credentialFile.includes(searchKey) || !credentialFile.includes('"ciphertext"')) {
      throw new Error("standalone search credential was not stored as ciphertext");
    }

    await active.browser.close().catch(() => undefined);
    killTree(active.child);
    await sleep(1200);
    killTree(active.child);

    active = await launch(runDir, mockPort);
    const restored = active.page;
    await restored.waitForSelector(".chat-thread", { timeout: 10000 });
    if (!(await restored.locator(".chat-thread").innerText()).includes("桌面聊天持久化测试")) {
      throw new Error("chat history did not survive restart");
    }
    if (!(await restored.locator(".chat-thread").innerText()).includes("mock response recovered")) {
      throw new Error("chat answer did not survive restart");
    }
    const restoredSearchSettings = await restored.evaluate(() => window.dcodeDesktop.chat.getSearchSettings());
    if (!restoredSearchSettings.configured.deepseek || !restoredSearchSettings.standalone.deepseek) {
      throw new Error("standalone search credential did not survive restart");
    }
    const clearedSearchSettings = await restored.evaluate(() => (
      window.dcodeDesktop.chat.deleteStandaloneSearchCredential("deepseek")
    ));
    if (clearedSearchSettings.configured.deepseek || clearedSearchSettings.standalone.deepseek) {
      throw new Error("standalone search credential was not deleted");
    }

    await restored.locator(".chat-conversation-more").first().click();
    await restored.getByRole("menuitem", { name: "删除对话", exact: true }).click();
    await restored.getByRole("button", { name: "删除", exact: true }).click();
    await restored.waitForFunction(() => !document.querySelector(".chat-conversation-row"), undefined, { timeout: 10000 });
    const remaining = readdirSync(join(runDir, "chat", "conversations")).filter((name) => name.endsWith(".json"));
    if (remaining.length !== 0) throw new Error("deleted chat file remained on disk");

    const report = {
      passed: true,
      executable: EXE,
      conversationFilesBeforeDelete: conversationFiles,
      remainingConversationFiles: remaining,
      screenshot,
      coldStartConnectedCode: false,
      restartRestoredHistory: true,
      deleteRemovedHistory: true,
      searchCredentialPersistedWithoutPlaintext: true,
      searchCredentialDeleted: true,
    };
    writeFileSync(join(ARTIFACT_DIR, "desktop-chat.json"), `${JSON.stringify(report, null, 2)}\n`);
    console.log(`PASS desktop chat: ${JSON.stringify(report)}`);
  } catch (error) {
    const pageText = active?.page ? await active.page.locator("body").innerText().catch(() => "") : "";
    console.error(`FAIL desktop chat: ${error?.stack ?? error}\n${mockLog}\n${active?.output?.() ?? ""}\nPAGE:\n${pageText}`);
    if (active?.page) await active.page.screenshot({ path: join(ARTIFACT_DIR, "desktop-chat-failure.png"), animations: "disabled" }).catch(() => undefined);
    process.exitCode = 1;
  } finally {
    await active?.browser?.close().catch(() => undefined);
    killTree(active?.child);
    killTree(mock);
    await sleep(800);
    killTree(active?.child);
    const logFile = join(runDir, "logs", "desktop.log");
    if (existsSync(logFile)) writeFileSync(join(ARTIFACT_DIR, "desktop-chat.log"), readFileSync(logFile));
    rmSync(runDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

main().catch((error) => {
  console.error(error?.stack ?? error);
  process.exitCode = 1;
});
