// oxlint-disable max-lines, no-control-regex -- Phase 27 chat IPC validation stays in the Electron entry; control-character rejection is intentional.
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  safeStorage,
  shell,
  Tray,
} from "electron";
import { existsSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  resolveMetadataPaths,
  resolvePaths,
  resolveResources,
  type DesktopPaths,
  type DesktopResources,
} from "./paths";
import { createLogger, type DesktopLogger } from "./logger";
import { startServer, type ServerHandle } from "./serverProcess";
import { createUiStorage, type DesktopUiStorage } from "./uiStorage";
import { loadWindowState, saveWindowState, type WindowState } from "./windowState";
import { backgroundForTheme, readTheme, writeTheme, type DesktopTheme } from "./themeState";
import { ChatService } from "./chat/ChatService";
import { ProviderSettingsBridge } from "./chat/ProviderSettingsBridge";
import { FileSearchCredentialStore } from "./chat/SearchCredentialStore";
import { normalizeSearchUrl } from "./chat/SearchAdapter";
import type {
  ChatNotification,
  ChatRequest,
  SearchConfirmationDecision,
  SearchSettingsUpdate,
  WebMode,
} from "./chat/types";

app.setName("dcode");
if (process.env.DCODE_USER_DATA_DIR) {
  app.setPath("userData", process.env.DCODE_USER_DATA_DIR);
}

const isSmoke = process.argv.includes("--smoke");
let mainWindow: BrowserWindow | null = null;
let startupWindow: BrowserWindow | null = null;
let server: ServerHandle | null = null;
let serverOutcome: Promise<{ value: ServerHandle } | { error: unknown }> | null = null;
let providerSettingsBridge: ProviderSettingsBridge | null = null;
let chatService: ChatService | null = null;
let chatInitialization: Promise<void> | null = null;
let chatInitializationFailed = false;
let chatReady = false;
let shutdownPromise: Promise<void> | null = null;
const startupAbort = new AbortController();
let tray: Tray | null = null;
let quitting = false;
let logger: DesktopLogger;
let paths: DesktopPaths;
let resources: DesktopResources;
let windowState: WindowState;
let uiStorage: DesktopUiStorage;
let appTheme: DesktopTheme = "light";
const processStartedAt = Date.now();
const realHome = homedir();
const startupTimings: Record<string, number | null> = {
  electronReadyMs: null,
  splashShownMs: null,
  serverReadyMs: null,
  windowLoadedMs: null,
  uiReadyMs: null,
  uiConnectedMs: null,
  totalMs: null,
};
interface StartupSnapshot {
  step: number;
  label: string;
  detail: string;
  progress: number;
  error?: boolean;
}

const WINDOW_COMMANDS = [
  "minimize",
  "maximize",
  "close",
  "reload",
  "open-logs",
  "zoom-in",
  "zoom-out",
  "zoom-reset",
  "toggle-devtools",
  "quit",
  "edit-undo",
  "edit-redo",
  "edit-cut",
  "edit-copy",
  "edit-paste",
  "edit-select-all",
] as const;

type WindowCommand = (typeof WINDOW_COMMANDS)[number];

function isWindowCommand(value: unknown): value is WindowCommand {
  return typeof value === "string" && (WINDOW_COMMANDS as readonly string[]).includes(value);
}

type AppMode = "code" | "chat" | "work";

interface UiReadiness {
  mode: AppMode;
  connected: boolean;
  ready: boolean;
}

interface ChatConversationPatch {
  title?: string;
  pinned?: boolean;
  archived?: boolean;
  webMode?: WebMode;
}

const CHAT_CHANNELS = {
  models: "dcode:chat:models",
  conversations: "dcode:chat:conversations",
  open: "dcode:chat:open",
  send: "dcode:chat:send",
  confirmSearch: "dcode:chat:confirm-search",
  cancel: "dcode:chat:cancel",
  retry: "dcode:chat:retry",
  update: "dcode:chat:update",
  delete: "dcode:chat:delete",
  searchSettingsGet: "dcode:chat:search-settings-get",
  searchSettingsUpdate: "dcode:chat:search-settings-update",
  searchCredentialSave: "dcode:chat:search-credential-save",
  searchCredentialDelete: "dcode:chat:search-credential-delete",
  searchSettingsTest: "dcode:chat:search-settings-test",
  modelTest: "dcode:chat:model-test",
  event: "dcode:chat:event",
} as const;

const CHAT_CONVERSATION_ID_PATTERN = /^chat_[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const CHAT_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const CHAT_OPAQUE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u;
const CHAT_REFERENCE_ID_PATTERN = /^[A-Za-z0-9][^\s\\\u0000-\u001f\u007f]{0,255}$/u;
const CHAT_CONTROL_PATTERN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u;

function isChatRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function chatRecord(
  value: unknown,
  allowed: readonly string[],
  label: string,
): Record<string, unknown> {
  if (!isChatRecord(value)) throw new Error(`无效${label}`);
  if (Object.keys(value).some((key) => !allowed.includes(key))) {
    throw new Error(`${label}包含不支持的字段`);
  }
  return value;
}

function chatText(value: unknown, label: string, maxLength: number, allowEmpty = false): string {
  if (
    typeof value !== "string" ||
    value.length > maxLength ||
    (!allowEmpty && value.trim().length === 0) ||
    CHAT_CONTROL_PATTERN.test(value)
  ) {
    throw new Error(`无效${label}`);
  }
  return value;
}

function chatConversationId(value: unknown): string {
  if (typeof value !== "string" || !CHAT_CONVERSATION_ID_PATTERN.test(value)) {
    throw new Error("无效会话 ID");
  }
  return value;
}

function chatUuid(value: unknown, label: string): string {
  if (typeof value !== "string" || !CHAT_UUID_PATTERN.test(value)) throw new Error(`无效${label}`);
  return value;
}

function chatOpaqueId(value: unknown, label: string): string {
  if (typeof value !== "string" || !CHAT_OPAQUE_ID_PATTERN.test(value)) {
    throw new Error(`无效${label}`);
  }
  return value;
}

function chatReferenceId(value: unknown, label: string): string {
  if (typeof value !== "string" || !CHAT_REFERENCE_ID_PATTERN.test(value)) {
    throw new Error(`无效${label}`);
  }
  return value;
}

function chatWebMode(value: unknown): WebMode {
  if (value !== "auto" && value !== "always" && value !== "off") throw new Error("无效联网模式");
  return value;
}

function chatSearchService(value: unknown): "deepseek" | "zhipu" {
  if (value !== "deepseek" && value !== "zhipu") throw new Error("无效搜索服务");
  return value;
}

function chatModelSelection(value: unknown): { providerId: string; modelId: string } {
  const input = chatRecord(value, ["providerId", "modelId"], "模型选择");
  return {
    providerId: chatReferenceId(input.providerId, "Provider ID"),
    modelId: chatReferenceId(input.modelId, "模型 ID"),
  };
}

function chatTimeZone(value: unknown): string {
  const timeZone = chatText(value, "时区", 100);
  try {
    new Intl.DateTimeFormat("zh-CN", { timeZone }).format();
  } catch {
    throw new Error("无效时区");
  }
  return timeZone;
}

function chatListInput(value: unknown): {
  query?: string;
  archived?: boolean;
  limit?: number;
  offset?: number;
} {
  if (value === undefined) return {};
  const input = chatRecord(value, ["query", "archived", "limit", "offset"], "对话列表参数");
  const result: { query?: string; archived?: boolean; limit?: number; offset?: number } = {};
  if (input.query !== undefined) result.query = chatText(input.query, "搜索关键词", 500, true);
  if (input.archived !== undefined) {
    if (typeof input.archived !== "boolean") throw new Error("无效归档状态");
    result.archived = input.archived;
  }
  if (input.limit !== undefined) {
    if (!Number.isInteger(input.limit) || (input.limit as number) < 1 || (input.limit as number) > 100) {
      throw new Error("无效分页上限");
    }
    result.limit = input.limit as number;
  }
  if (input.offset !== undefined) {
    if (!Number.isInteger(input.offset) || (input.offset as number) < 0 || (input.offset as number) > 100_000) {
      throw new Error("无效分页偏移");
    }
    result.offset = input.offset as number;
  }
  return result;
}

function chatRequest(value: unknown): ChatRequest {
  const input = chatRecord(
    value,
    ["requestId", "chatId", "retryOf", "text", "model", "web", "timeZone", "modelOnly"],
    "聊天请求",
  );
  const result: ChatRequest = {
    requestId: chatOpaqueId(input.requestId, "请求 ID"),
    text: chatText(input.text, "消息", 100_000),
    model: chatModelSelection(input.model),
    web: chatWebMode(input.web),
    timeZone: chatTimeZone(input.timeZone),
  };
  if (input.chatId !== undefined) result.chatId = chatConversationId(input.chatId);
  if (input.retryOf !== undefined) result.retryOf = chatOpaqueId(input.retryOf, "重试请求 ID");
  if (input.modelOnly !== undefined) {
    if (typeof input.modelOnly !== "boolean") throw new Error("无效仅模型模式");
    result.modelOnly = input.modelOnly;
  }
  return result;
}

function chatConfirmationDecision(value: unknown): SearchConfirmationDecision {
  if (value !== "allow-once" && value !== "remember" && value !== "model-only" && value !== "cancel") {
    throw new Error("无效搜索授权选择");
  }
  return value;
}

function chatConversationPatch(value: unknown): ChatConversationPatch {
  const input = chatRecord(value, ["title", "pinned", "archived", "webMode"], "对话更新参数");
  const result: ChatConversationPatch = {};
  if (input.title !== undefined) result.title = chatText(input.title, "对话标题", 500);
  if (input.pinned !== undefined) {
    if (typeof input.pinned !== "boolean") throw new Error("无效置顶状态");
    result.pinned = input.pinned;
  }
  if (input.archived !== undefined) {
    if (typeof input.archived !== "boolean") throw new Error("无效归档状态");
    result.archived = input.archived;
  }
  if (input.webMode !== undefined) result.webMode = chatWebMode(input.webMode);
  return result;
}

function chatSearchSettingsUpdate(value: unknown): SearchSettingsUpdate {
  const input = chatRecord(
    value,
    ["service", "credentialProviderId", "defaultWebMode", "confirmBeforeSearch"],
    "搜索设置",
  );
  const result: SearchSettingsUpdate = {};
  if (input.service !== undefined) result.service = chatSearchService(input.service);
  if (input.credentialProviderId !== undefined) {
    result.credentialProviderId = chatReferenceId(input.credentialProviderId, "搜索凭据 Provider ID");
  }
  if (input.defaultWebMode !== undefined) result.defaultWebMode = chatWebMode(input.defaultWebMode);
  if (input.confirmBeforeSearch !== undefined) {
    if (typeof input.confirmBeforeSearch !== "boolean") throw new Error("无效搜索确认设置");
    result.confirmBeforeSearch = input.confirmBeforeSearch;
  }
  return result;
}

function chatSearchApiKey(value: unknown): string {
  if (typeof value !== "string") throw new Error("搜索 API Key 格式无效");
  const apiKey = value.trim();
  if (
    !apiKey ||
    apiKey.length > 4096 ||
    /\s/u.test(apiKey) ||
    CHAT_CONTROL_PATTERN.test(apiKey)
  ) {
    throw new Error("搜索 API Key 格式无效");
  }
  return apiKey;
}

function hasUsableSafeStorage(): boolean {
  if (!safeStorage.isEncryptionAvailable()) return false;
  return typeof safeStorage.getSelectedStorageBackend !== "function" ||
    safeStorage.getSelectedStorageBackend() !== "basic_text";
}

function chatArity(args: unknown[], min: number, max = min): void {
  if (args.length < min || args.length > max) throw new Error("聊天 IPC 参数数量无效");
}

async function readyChatService(): Promise<ChatService> {
  if (chatInitialization) await chatInitialization;
  if (!chatReady || !chatService) throw new Error("聊天服务尚未就绪");
  return chatService;
}

function assertChatSender(event: Electron.IpcMainInvokeEvent): void {
  const win = mainWindow;
  if (!win || win.isDestroyed() || win.webContents.isDestroyed()) throw new Error("主窗口不可用");
  if (event.sender !== win.webContents) throw new Error("拒绝非主窗口聊天命令");
  if (event.senderFrame !== win.webContents.mainFrame) throw new Error("拒绝非主框架聊天命令");
}

function emitChatNotification(event: ChatNotification): void {
  const win = mainWindow;
  if (!chatReady || !win || win.isDestroyed() || win.webContents.isDestroyed()) return;
  win.webContents.send(CHAT_CHANNELS.event, event);
}

async function initializeChatServices(active: ServerHandle): Promise<void> {
  let service: ChatService | null = null;
  let providerSettings: ProviderSettingsBridge | null = null;
  try {
    providerSettings = new ProviderSettingsBridge({
      serverOrigin: active.origin,
      token: active.token,
      onDidChange: (catalog) => emitChatNotification({ type: "modelsChanged", catalog }),
    });
    providerSettingsBridge = providerSettings;
    const searchCredentials = new FileSearchCredentialStore({
      filePath: join(paths.userData, "chat", "search-credentials.json"),
      cipher: {
        encrypt(value) {
          if (!hasUsableSafeStorage()) {
            throw new Error("系统安全存储不可用，无法保存搜索 Key");
          }
          return safeStorage.encryptString(value).toString("base64");
        },
        decrypt(value) {
          if (!hasUsableSafeStorage()) {
            throw new Error("系统安全存储不可用，无法读取搜索 Key");
          }
          try {
            return safeStorage.decryptString(Buffer.from(value, "base64"));
          } catch {
            throw new Error("搜索 Key 无法解密，请重新配置");
          }
        },
      },
    });
    service = new ChatService({
      rootDir: join(paths.userData, "chat"),
      providerSettings,
      searchCredentials,
      emit: emitChatNotification,
    });
    chatService = service;
    await service.init();
    if (!quitting) chatReady = true;
    logger.info("chat service ready", { elapsedMs: Date.now() - processStartedAt });
  } catch (cause) {
    chatReady = false;
    chatInitializationFailed = true;
    if (service) {
      try {
        await service.dispose();
      } catch (disposeError) {
        logger.error("chat dispose after initialization failure failed", {
          cause: String(disposeError),
        });
      }
    }
    if (providerSettings) {
      try {
        await providerSettings.dispose();
      } catch (disposeError) {
        logger.error("provider settings bridge dispose after initialization failure failed", {
          cause: String(disposeError),
        });
      }
    }
    chatService = null;
    providerSettingsBridge = null;
    logger.error("chat service initialization failed", {
      message: cause instanceof Error ? cause.message : String(cause),
    });
  }
}

function startChatServices(active: ServerHandle): void {
  chatInitializationFailed = false;
  chatInitialization = initializeChatServices(active);
}

function registerChatHandler(channel: string, handler: (args: unknown[]) => unknown): void {
  ipcMain.handle(channel, async (event, ...args: unknown[]) => {
    assertChatSender(event);
    return handler(args);
  });
}

function registerChatIpc(): void {
  registerChatHandler(CHAT_CHANNELS.models, async (args) => {
    chatArity(args, 0);
    return (await readyChatService()).listModels();
  });
  registerChatHandler(CHAT_CHANNELS.conversations, async (args) => {
    chatArity(args, 0, 1);
    const input = chatListInput(args[0]);
    return (await readyChatService()).listConversations(input);
  });
  registerChatHandler(CHAT_CHANNELS.open, async (args) => {
    chatArity(args, 1);
    const chatId = chatConversationId(args[0]);
    return (await readyChatService()).openConversation(chatId);
  });
  registerChatHandler(CHAT_CHANNELS.send, async (args) => {
    chatArity(args, 1);
    const request = chatRequest(args[0]);
    return (await readyChatService()).send(request);
  });
  registerChatHandler(CHAT_CHANNELS.confirmSearch, async (args) => {
    chatArity(args, 2, 3);
    const requestId = chatOpaqueId(args[0], "请求 ID");
    const decision = chatConfirmationDecision(args[1]);
    const query = args[2] === undefined ? undefined : chatText(args[2], "检索词", 500, true);
    return (await readyChatService()).confirmSearch(requestId, decision, query);
  });
  registerChatHandler(CHAT_CHANNELS.cancel, async (args) => {
    chatArity(args, 1);
    const requestId = chatOpaqueId(args[0], "请求 ID");
    return (await readyChatService()).cancel(requestId);
  });
  registerChatHandler(CHAT_CHANNELS.retry, async (args) => {
    chatArity(args, 3);
    const chatId = chatConversationId(args[0]);
    const turnId = chatUuid(args[1], "轮次 ID");
    const mode = args[2];
    if (mode !== "retry" && mode !== "model-only" && mode !== "web") throw new Error("无效重试模式");
    return (await readyChatService()).retry(chatId, turnId, mode);
  });
  registerChatHandler(CHAT_CHANNELS.update, async (args) => {
    chatArity(args, 2);
    const chatId = chatConversationId(args[0]);
    const patch = chatConversationPatch(args[1]);
    return (await readyChatService()).updateConversation(chatId, patch);
  });
  registerChatHandler(CHAT_CHANNELS.delete, async (args) => {
    chatArity(args, 1);
    const chatId = chatConversationId(args[0]);
    return (await readyChatService()).deleteConversation(chatId);
  });
  registerChatHandler(CHAT_CHANNELS.searchSettingsGet, async (args) => {
    chatArity(args, 0);
    return (await readyChatService()).getSearchSettings();
  });
  registerChatHandler(CHAT_CHANNELS.searchSettingsUpdate, async (args) => {
    chatArity(args, 1);
    const update = chatSearchSettingsUpdate(args[0]);
    return (await readyChatService()).updateSearchSettings(update);
  });
  registerChatHandler(CHAT_CHANNELS.searchCredentialSave, async (args) => {
    chatArity(args, 2);
    const service = chatSearchService(args[0]);
    const apiKey = chatSearchApiKey(args[1]);
    return (await readyChatService()).saveStandaloneSearchCredential(service, apiKey);
  });
  registerChatHandler(CHAT_CHANNELS.searchCredentialDelete, async (args) => {
    chatArity(args, 1);
    const service = chatSearchService(args[0]);
    return (await readyChatService()).deleteStandaloneSearchCredential(service);
  });
  registerChatHandler(CHAT_CHANNELS.searchSettingsTest, async (args) => {
    chatArity(args, 0);
    return (await readyChatService()).testSearch();
  });
  registerChatHandler(CHAT_CHANNELS.modelTest, async (args) => {
    chatArity(args, 2);
    const providerId = chatReferenceId(args[0], "Provider ID");
    const modelId = chatReferenceId(args[1], "模型 ID");
    return (await readyChatService()).testModel(providerId, modelId);
  });
}

let startupSnapshot: StartupSnapshot = {
  step: 1,
  label: "正在初始化 dcode…",
  detail: "首次启动需要准备本地运行环境",
  progress: 4,
};

function applyNativeTheme(theme: DesktopTheme, persist = true): void {
  appTheme = theme;
  nativeTheme.themeSource = theme;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setBackgroundColor(backgroundForTheme(theme));
  }
  if (persist && paths) writeTheme(paths.userData, theme);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function updateStartupProgress(update: StartupSnapshot): void {
  startupSnapshot = update;
  if (!startupWindow || startupWindow.isDestroyed()) return;
  startupWindow.webContents.send("dcode:startup-progress", update);
}

async function shutdown(): Promise<void> {
  if (shutdownPromise) return shutdownPromise;
  shutdownPromise = (async () => {
    startupAbort.abort();
    chatReady = false;
    if (startupWindow && !startupWindow.isDestroyed()) startupWindow.destroy();
    startupWindow = null;
    tray?.destroy();
    tray = null;
    // The child process exists before startServer() resolves. Abort the health
    // wait and await the startup outcome so shutdown cannot miss that child.
    if (serverOutcome) await serverOutcome.catch(() => undefined);
    if (chatInitialization) await chatInitialization.catch(() => undefined);
    if (chatService) {
      const active = chatService;
      chatService = null;
      try {
        await active.dispose();
      } catch (cause) {
        logger?.error("chat dispose failed", { cause: String(cause) });
      }
    }
    if (providerSettingsBridge) {
      const active = providerSettingsBridge;
      providerSettingsBridge = null;
      try {
        await active.dispose();
      } catch (cause) {
        logger?.error("provider settings bridge dispose failed", { cause: String(cause) });
      }
    }
    chatInitialization = null;
    if (server) {
      const active = server;
      server = null;
      await active
        .stop()
        .catch((cause) => logger?.error("server stop failed", { cause: String(cause) }));
    }
  })();
  return shutdownPromise;
}

function runWindowCommand(command: WindowCommand): void {
  const win = mainWindow;
  if (!win || win.isDestroyed()) return;
  switch (command) {
    case "minimize":
      win.minimize();
      break;
    case "maximize":
      if (win.isMaximized()) win.unmaximize();
      else win.maximize();
      break;
    case "close":
      win.close();
      break;
    case "reload":
      win.reload();
      break;
    case "open-logs":
      if (paths) void shell.openPath(paths.logDir);
      break;
    case "zoom-in":
      win.webContents.setZoomLevel(win.webContents.getZoomLevel() + 0.5);
      break;
    case "zoom-out":
      win.webContents.setZoomLevel(win.webContents.getZoomLevel() - 0.5);
      break;
    case "zoom-reset":
      win.webContents.setZoomLevel(0);
      break;
    case "toggle-devtools":
      if (app.isPackaged) throw new Error("打包版本不提供开发者工具");
      if (win.webContents.isDevToolsOpened()) win.webContents.closeDevTools();
      else win.webContents.openDevTools();
      break;
    case "quit":
      app.quit();
      break;
    case "edit-undo":
      win.webContents.undo();
      break;
    case "edit-redo":
      win.webContents.redo();
      break;
    case "edit-cut":
      win.webContents.cut();
      break;
    case "edit-copy":
      win.webContents.copy();
      break;
    case "edit-paste":
      win.webContents.paste();
      break;
    case "edit-select-all":
      win.webContents.selectAll();
      break;
  }
}

function createTray(): void {
  if (!resources.icon || !existsSync(resources.icon)) return;
  try {
    const image = nativeImage.createFromPath(resources.icon);
    if (image.isEmpty()) return;
    tray = new Tray(image.resize({ width: 16, height: 16 }));
    tray.setToolTip("dcode");
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "显示 dcode", click: () => mainWindow?.show() },
        { type: "separator" },
        { label: "退出", click: () => app.quit() },
      ]),
    );
    tray.on("click", () => mainWindow?.show());
  } catch (cause) {
    logger?.error("tray creation failed", { cause: String(cause) });
  }
}

function raiseSplashWindow(win: BrowserWindow): void {
  if (win.isDestroyed()) return;
  // The default always-on-top level can lose a race with other topmost windows
  // during startup. Re-assert a higher level whenever the splash is shown.
  win.setAlwaysOnTop(true, "screen-saver");
  win.moveTop();
}

function createSplashWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 560,
    height: 430,
    show: false,
    frame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    closable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    // The HTML card is the only visible startup surface. An opaque native
    // background here forms a second rectangular frame around the rounded card.
    transparent: true,
    backgroundColor: "#00000000",
    title: "dcode · 正在启动",
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      additionalArguments: [`--dcode-theme=${appTheme}`],
    },
  });
  raiseSplashWindow(win);
  const logSplashEvent = (event: string) => {
    logger?.info(`splash ${event}`, { elapsedMs: Date.now() - processStartedAt });
  };
  win.webContents.on("did-start-loading", () => logSplashEvent("did-start-loading"));
  win.webContents.on("dom-ready", () => logSplashEvent("dom-ready"));
  win.webContents.on("did-finish-load", () => logSplashEvent("did-finish-load"));
  win.webContents.on("console-message", (_event, level, message) => {
    logger?.info("splash console", { level, message, elapsedMs: Date.now() - processStartedAt });
  });
  win.on("show", () => raiseSplashWindow(win));
  win.once("ready-to-show", () => {
    raiseSplashWindow(win);
    if (!isSmoke) {
      win.show();
      win.focus();
    }
    startupTimings.splashShownMs = Date.now() - processStartedAt;
    logger?.info("splash shown", { elapsedMs: startupTimings.splashShownMs });
    updateStartupProgress(startupSnapshot);
  });
  return win;
}

function createWindow(): BrowserWindow {
  windowState = loadWindowState(paths.windowStateFile);
  const win = new BrowserWindow({
    width: windowState.width,
    height: windowState.height,
    ...(windowState.x !== undefined ? { x: windowState.x } : {}),
    ...(windowState.y !== undefined ? { y: windowState.y } : {}),
    minWidth: 640,
    minHeight: 600,
    show: false,
    frame: false,
    thickFrame: true,
    titleBarStyle: "hidden",
    titleBarOverlay: false,
    autoHideMenuBar: true,
    backgroundColor: backgroundForTheme(appTheme),
    title: "dcode",
    ...(resources.icon && existsSync(resources.icon) ? { icon: resources.icon } : {}),
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      additionalArguments: [`--dcode-theme=${appTheme}`],
    },
  });

  if (windowState.maximized) win.maximize();

  const persist = () => {
    if (!win || win.isDestroyed()) return;
    const bounds = win.getNormalBounds();
    windowState = {
      width: bounds.width,
      height: bounds.height,
      x: bounds.x,
      y: bounds.y,
      ...(win.isMaximized() ? { maximized: true } : {}),
    };
    saveWindowState(paths.windowStateFile, windowState);
  };
  let timer: NodeJS.Timeout | undefined;
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(persist, 300);
  };
  win.on("resize", schedule);
  win.on("move", schedule);
  win.on("close", persist);

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    try {
      const target = new URL(url);
      if (server && target.origin === server.origin) return;
      event.preventDefault();
      if (/^https?:/i.test(url)) void shell.openExternal(url);
    } catch {
      event.preventDefault();
    }
  });
  win.webContents.on("render-process-gone", (_event, details) => {
    logger?.error("renderer gone", { reason: details.reason, exitCode: details.exitCode });
  });

  return win;
}

async function waitForUiReady(win: BrowserWindow, timeoutMs = 30_000): Promise<UiReadiness> {
  const deadline = Date.now() + timeoutMs;
  let last: UiReadiness = { mode: "code", connected: false, ready: false };
  while (Date.now() < deadline) {
    if (win.isDestroyed() || win.webContents.isDestroyed()) return last;
    const state = await win.webContents
      .executeJavaScript(
        `(() => {
          const app = document.querySelector('.app');
          const rawMode = app?.getAttribute('data-active-mode') ?? app?.getAttribute('data-mode');
          const mode = rawMode === 'chat' || rawMode === 'work' ? rawMode : 'code';
          const connected = Boolean(document.querySelector('.conn-state.connected'));
          const ready = mode === 'code'
            ? connected
            : Boolean(app?.getAttribute('data-mode-ready') === 'true');
          return { mode, connected, ready };
        })()`,
        true,
      )
      .catch(() => null);
    if (state && typeof state === "object") {
      last = state as UiReadiness;
      if (last.ready) return last;
    }
    await sleep(100);
  }
  return last;
}

async function waitForUiSession(win: BrowserWindow, timeoutMs = 30_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (win.isDestroyed() || win.webContents.isDestroyed()) return false;
    const ready = await win.webContents
      .executeJavaScript("document.querySelector('.app')?.dataset.sessionState === 'ready'", true)
      .catch(() => false);
    if (ready) return true;
    await sleep(100);
  }
  return false;
}

async function runSmoke(
  win: BrowserWindow,
  active: ServerHandle,
  readiness: UiReadiness,
): Promise<void> {
  const { connected, ready, mode } = readiness;
  const sessionReady =
    process.env.DCODE_SMOKE_WAIT_SESSION === "1" && connected ? await waitForUiSession(win) : null;
  const title = await win.webContents.executeJavaScript("document.title", true).catch(() => "");
  const modeLabel = await win.webContents
    .executeJavaScript("document.querySelector('.mode-trigger-label')?.textContent ?? ''", true)
    .catch(() => "");
  const statusbar = await win.webContents
    .executeJavaScript("Boolean(document.querySelector('.statusbar'))", true)
    .catch(() => false);
  const activeWorkspacePath = await win.webContents
    .executeJavaScript(
      "document.querySelector('.workspace-row.active')?.getAttribute('title') ?? ''",
      true,
    )
    .catch(() => "");
  const workspaceCount = await win.webContents
    .executeJavaScript("document.querySelectorAll('.workspace-row').length", true)
    .catch(() => 0);
  const storageBackend = await win.webContents
    .executeJavaScript("Boolean(window.dcodeDesktop?.getStorageItem)", true)
    .catch(() => false);
  const smokeWorkspace = process.env.DCODE_SMOKE_ADD_WORKSPACE?.trim();
  if (smokeWorkspace) {
    await win.webContents
      .executeJavaScript(
        `(() => {
          const key = "dcode-workspaces:v1";
          const path = ${JSON.stringify(smokeWorkspace)};
          let registry = { entries: [] };
          try {
            const raw = window.dcodeDesktop?.getStorageItem?.(key);
            if (raw) registry = JSON.parse(raw);
          } catch {}
          if (!Array.isArray(registry.entries)) registry.entries = [];
          const normalize = (value) => String(value || "").replace(/\\\\/g, "/").replace(/\\/+$/, "").toLowerCase();
          if (!registry.entries.some((entry) => normalize(entry.path) === normalize(path))) {
            registry.entries.push({ path, label: path.split(/[\\\\/]/).filter(Boolean).at(-1) || "workspace", builtin: false });
          }
          registry.activePath = path;
          return window.dcodeDesktop?.setStorageItem?.(key, JSON.stringify(registry)) === true;
        })()`,
        true,
      )
      .catch(() => false);
  }
  const storedWorkspaceRegistry = await win.webContents
    .executeJavaScript("window.dcodeDesktop?.getStorageItem?.('dcode-workspaces:v1') ?? null", true)
    .catch(() => null);
  const version = await fetch(`${active.origin}/version.json`, { cache: "no-store" })
    .then((response) => (response.ok ? response.json() : undefined))
    .catch(() => undefined);
  const uiTheme = await win.webContents
    .executeJavaScript("document.documentElement.dataset.theme ?? ''", true)
    .catch(() => "");
  const splashSurface =
    startupWindow && !startupWindow.isDestroyed()
      ? await startupWindow.webContents
          .executeJavaScript(
            `(() => {
              const root = getComputedStyle(document.documentElement);
              const body = getComputedStyle(document.body);
              const card = getComputedStyle(document.querySelector(".card"));
              return {
                rootBackground: root.backgroundColor,
                bodyBackground: body.backgroundColor,
                cardBackground: card.backgroundColor,
              };
            })()`,
            true,
          )
          .catch(() => null)
      : null;
  const result = {
    serverReady: true,
    windowLoaded: true,
    ready,
    activeMode: mode,
    connected,
    chatReady,
    sessionReady,
    title,
    modeLabel,
    statusbar,
    activeWorkspacePath,
    workspaceCount,
    storageBackend,
    workspaceStateRoundTrip: typeof storedWorkspaceRegistry === "string",
    version: version?.version ?? null,
    appVersion: app.getVersion(),
    packaged: app.isPackaged,
    origin: active.origin,
    userData: paths.userData,
    realHome,
    metadataPaths: resolveMetadataPaths(paths.dataDir),
    startup: { processStartedAt, ...startupTimings, totalMs: Date.now() - processStartedAt },
    logFile: logger?.file ?? "",
    themeSource: nativeTheme.themeSource,
    shouldUseDarkColors: nativeTheme.shouldUseDarkColors,
    uiTheme,
    splashAlwaysOnTop: startupWindow?.isAlwaysOnTop() ?? false,
    splashSurface,
  };
  try {
    writeFileSync(join(paths.logDir, "smoke.json"), `${JSON.stringify(result)}\n`);
  } catch {
    /* stdout remains the primary channel */
  }
  process.stdout.write(`DCODE_SMOKE_OK ${JSON.stringify(result)}\n`);
  if (!ready) throw new Error(`UI did not become ready in ${mode} mode`);
  if (sessionReady === false) throw new Error("UI session did not become ready");
}

async function bootstrap(): Promise<void> {
  paths = resolvePaths();
  resources = resolveResources();
  appTheme = readTheme(paths.userData);
  uiStorage = createUiStorage(paths.uiStorageFile);
  logger = createLogger(paths.logDir, "desktop.log");
  logger.info("starting desktop", {
    version: app.getVersion(),
    packaged: app.isPackaged,
    resources: resources.root,
    userData: paths.userData,
    workspace: paths.workspaceDir,
    realHome,
    metadata: resolveMetadataPaths(paths.dataDir),
  });

  try {
    const startupHtml = join(__dirname, "..", "src", "startup.html");
    for (const required of [
      resources.serverEntry,
      resources.agentBundle,
      resources.runtimeHost,
      resources.nodeExe,
      startupHtml,
    ]) {
      if (!existsSync(required)) throw new Error(`缺少桌面资源：${required}`);
    }

    await app.whenReady();
    Menu.setApplicationMenu(null);
    if (quitting) return;
    startupTimings.electronReadyMs = Date.now() - processStartedAt;
    const quitDuringStartupMs = Number(process.env.DCODE_SMOKE_QUIT_DURING_STARTUP_MS);
    if (isSmoke && Number.isFinite(quitDuringStartupMs) && quitDuringStartupMs > 0) {
      setTimeout(() => app.quit(), quitDuringStartupMs);
    }
    nativeTheme.themeSource = appTheme;
    nativeTheme.on("updated", () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      mainWindow.setBackgroundColor(
        backgroundForTheme(nativeTheme.shouldUseDarkColors ? "dark" : "light"),
      );
    });

    mainWindow = createWindow();
    logger.info("main window created", { elapsedMs: Date.now() - processStartedAt });
    startupWindow = createSplashWindow();
    logger.info("splash window created", { elapsedMs: Date.now() - processStartedAt });
    const splashReady = startupWindow.loadFile(startupHtml);
    logger.info("splash load started", { elapsedMs: Date.now() - processStartedAt });
    if (quitting) return;
    const outcomePromise = startServer({
      resources,
      dataDir: paths.dataDir,
      workspaceDir: paths.workspaceDir,
      logDir: paths.logDir,
      signal: startupAbort.signal,
      onProgress: (stage, detail) => {
        logger.info("server startup progress", { stage, elapsedMs: Date.now() - processStartedAt });
        updateStartupProgress({
          step: 2,
          label: stage === "ready" ? "本地服务已就绪" : "正在启动本地服务…",
          detail,
          progress: stage === "ready" ? 35 : 20,
        });
      },
    }).then(
      (value) => {
        // Publish the handle immediately; shutdown may run while the splash is
        // still loading and must be able to stop this child.
        server = value;
        return { value };
      },
      (error) => ({ error }),
    );
    serverOutcome = outcomePromise;

    await splashReady;
    if (quitting) return;
    logger.info("splash load complete", { elapsedMs: Date.now() - processStartedAt });
    updateStartupProgress({
      step: 2,
      label: "正在启动本地服务…",
      detail: "准备独立数据目录并启动 ZCode Server",
      progress: 20,
    });
    const outcome = await outcomePromise;
    if (quitting) return;
    if ("error" in outcome) throw outcome.error;
    server = outcome.value;
    startupTimings.serverReadyMs = Date.now() - processStartedAt;
    logger.info("server ready", {
      port: server.port,
      log: server.logFile,
      elapsedMs: startupTimings.serverReadyMs,
    });
    server.onExit((code) => {
      if (quitting || isSmoke) return;
      logger.error("server exited unexpectedly", { code });
      const choice = dialog.showMessageBoxSync({
        type: "error",
        title: "dcode",
        message: "本地服务已退出。",
        detail: `退出码 ${code}\n日志：${server?.logFile ?? paths.logDir}`,
        buttons: ["查看日志", "退出"],
        defaultId: 0,
        cancelId: 1,
      });
      if (choice === 0) void shell.openPath(paths.logDir);
      else app.quit();
    });

    startChatServices(server);
    if (quitting) return;

    updateStartupProgress({
      step: 3,
      label: "正在加载界面…",
      detail: "本地服务已就绪，正在打开 dcode",
      progress: 55,
    });
    await mainWindow.loadURL(`${server.origin}/?token=${encodeURIComponent(server.token)}`);
    startupTimings.windowLoadedMs = Date.now() - processStartedAt;
    await mainWindow.webContents
      .executeJavaScript("history.replaceState({}, '', '/')", true)
      .catch(() => undefined);

    updateStartupProgress({
      step: 4,
      label: "正在准备当前模式…",
      detail: "界面已加载，正在恢复当前模式的状态",
      progress: 80,
    });
    const readiness = await waitForUiReady(mainWindow, 30_000);
    const uiReadyElapsedMs = Date.now() - processStartedAt;
    startupTimings.uiReadyMs = uiReadyElapsedMs;
    startupTimings.uiConnectedMs = readiness.connected ? uiReadyElapsedMs : null;
    if (!readiness.ready) {
      logger.info("ui readiness timeout", {
        mode: readiness.mode,
        connected: readiness.connected,
        elapsedMs: uiReadyElapsedMs,
      });
    }

    if (isSmoke) {
      await runSmoke(mainWindow, server, readiness);
      quitting = true;
      await shutdown();
      app.exit(0);
      return;
    }

    const timeoutCopy =
      readiness.mode === "chat"
        ? {
            label: "对话界面未能就绪，正在打开界面排查…",
            detail: "界面未报告当前模式已就绪；可查看日志目录",
          }
        : readiness.mode === "work"
          ? {
              label: "工作模式未能就绪，正在打开界面排查…",
              detail: "界面未报告当前模式已就绪；可查看日志目录",
            }
          : {
              label: "连接超时，正在打开界面排查…",
              detail: "可查看连接状态或打开日志目录",
            };
    const readyDetail =
      readiness.mode === "chat"
        ? chatReady
          ? "对话界面已就绪；模型与搜索配置可在设置中检查"
          : chatInitializationFailed
            ? "对话界面已打开，但聊天服务初始化失败；可查看日志目录"
            : "对话界面已打开，聊天服务仍在初始化"
        : readiness.mode === "work"
          ? "工作模式已就绪"
          : "dcode 已就绪";
    updateStartupProgress({
      step: 5,
      label: readiness.ready ? "启动完成" : timeoutCopy.label,
      detail: readiness.ready ? readyDetail : timeoutCopy.detail,
      progress: 100,
      error: !readiness.ready,
    });
    if (startupWindow && !startupWindow.isDestroyed()) startupWindow.destroy();
    startupWindow = null;
    mainWindow.show();
    createTray();
    const autoQuitArg = process.argv.find((arg) => arg.startsWith("--auto-quit-ms="));
    if (autoQuitArg) {
      const delay = Number(autoQuitArg.split("=")[1]);
      if (Number.isFinite(delay) && delay > 0) setTimeout(() => app.quit(), delay);
    }
    startupTimings.totalMs = Date.now() - processStartedAt;
    logger.info("startup complete", {
      processStartedAt,
      ...startupTimings,
      ready: readiness.ready,
      activeMode: readiness.mode,
      connected: readiness.connected,
      chatReady,
      chatInitializationFailed,
    });
  } catch (cause) {
    if (quitting) return;
    const message = cause instanceof Error ? cause.message : String(cause);
    updateStartupProgress({
      step: startupSnapshot.step,
      label: "启动失败",
      detail: message,
      progress: 100,
      error: true,
    });
    logger.error("startup failed", { message });
    if (isSmoke) {
      try {
        writeFileSync(join(paths.logDir, "smoke.json"), `${JSON.stringify({ error: message })}\n`);
      } catch {
        /* ignore */
      }
      process.stdout.write(`DCODE_SMOKE_FAIL ${JSON.stringify({ error: message })}\n`);
      quitting = true;
      await shutdown();
      app.exit(1);
      return;
    }
    dialog.showErrorBox("dcode 启动失败", `${message}\n\n日志目录：${paths.logDir}`);
    quitting = true;
    await shutdown();
    app.exit(1);
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const target = startupWindow && !startupWindow.isDestroyed() ? startupWindow : mainWindow;
    if (!target || target.isDestroyed()) return;
    if (target.isMinimized()) target.restore();
    target.show();
    target.focus();
  });

  app.on("before-quit", (event) => {
    if (quitting) return;
    event.preventDefault();
    quitting = true;
    void shutdown().finally(() => app.exit(0));
  });

  app.on("window-all-closed", () => app.quit());

  ipcMain.handle("dcode:window-command", async (event, command: unknown): Promise<void> => {
    if (!mainWindow || mainWindow.isDestroyed()) throw new Error("主窗口不可用");
    if (event.sender !== mainWindow.webContents) throw new Error("拒绝非主窗口命令");
    if (event.senderFrame !== mainWindow.webContents.mainFrame) {
      throw new Error("拒绝非主框架命令");
    }
    if (!isWindowCommand(command)) throw new Error(`未知窗口命令：${String(command)}`);
    runWindowCommand(command);
  });

  ipcMain.handle("dcode:pick-directory", async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "选择工作区目录",
      properties: ["openDirectory", "createDirectory"],
    });
    return result.canceled ? null : (result.filePaths[0] ?? null);
  });
  ipcMain.handle("dcode:open-logs", async () => {
    if (!paths) return false;
    void shell.openPath(paths.logDir);
    return true;
  });
  ipcMain.handle("dcode:open-external", async (event, raw: unknown): Promise<void> => {
    if (!mainWindow || mainWindow.isDestroyed()) throw new Error("主窗口不可用");
    if (event.sender !== mainWindow.webContents) throw new Error("拒绝非主窗口命令");
    if (event.senderFrame !== mainWindow.webContents.mainFrame) {
      throw new Error("拒绝非主框架命令");
    }
    if (typeof raw !== "string") throw new Error("拒绝打开无效来源链接");
    const url = normalizeSearchUrl(raw);
    if (!url) throw new Error("拒绝打开无效或非公网来源链接");
    await shell.openExternal(url);
  });
  ipcMain.handle("dcode:info", () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    node: process.versions.node,
    userData: paths?.userData ?? "",
    realHome,
    logDir: paths?.logDir ?? "",
    serverPort: server?.port,
  }));

  ipcMain.on("dcode:startup-get", (event) => {
    const allowed =
      (startupWindow && event.sender === startupWindow.webContents) ||
      (mainWindow && event.sender === mainWindow.webContents);
    if (!allowed) return;
    event.returnValue = startupSnapshot;
  });

  ipcMain.on("dcode:storage-get", (event, key: unknown) => {
    if (!mainWindow || event.sender !== mainWindow.webContents) return;
    if (event.senderFrame !== mainWindow.webContents.mainFrame) return;
    event.returnValue = typeof key === "string" ? (uiStorage?.getItem(key) ?? null) : null;
  });

  ipcMain.on("dcode:storage-set", (event, key: unknown, value: unknown) => {
    if (!mainWindow || event.sender !== mainWindow.webContents) return;
    if (event.senderFrame !== mainWindow.webContents.mainFrame) return;
    event.returnValue =
      typeof key === "string" && typeof value === "string"
        ? uiStorage?.setItem(key, value) === true
        : false;
  });

  ipcMain.on("dcode:storage-remove", (event, key: unknown) => {
    if (!mainWindow || event.sender !== mainWindow.webContents) return;
    if (event.senderFrame !== mainWindow.webContents.mainFrame) return;
    event.returnValue = typeof key === "string" ? uiStorage?.removeItem(key) === true : false;
  });

  ipcMain.on("dcode:get-theme", (event) => {
    // Read-only and used from preload before the frame is fully committed;
    // sender identity is the security boundary here. The splash has its own
    // webContents and must receive a reply too, otherwise sendSync waits for the
    // IPC timeout before the first painted frame.
    const allowed =
      (mainWindow && event.sender === mainWindow.webContents) ||
      (startupWindow && event.sender === startupWindow.webContents);
    event.returnValue = allowed ? appTheme : undefined;
  });

  ipcMain.on("dcode:set-theme", (event, source: unknown) => {
    if (!mainWindow || event.sender !== mainWindow.webContents) return;
    if (event.senderFrame !== mainWindow.webContents.mainFrame) return;
    if (source !== "light" && source !== "dark") return;
    applyNativeTheme(source);
  });

  registerChatIpc();

  void bootstrap();
}
