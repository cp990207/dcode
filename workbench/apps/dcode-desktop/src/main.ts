import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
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

app.setName("dcode");
if (process.env.DCODE_USER_DATA_DIR) {
  app.setPath("userData", process.env.DCODE_USER_DATA_DIR);
}

const isSmoke = process.argv.includes("--smoke");
let mainWindow: BrowserWindow | null = null;
let startupWindow: BrowserWindow | null = null;
let server: ServerHandle | null = null;
let serverOutcome: Promise<{ value: ServerHandle } | { error: unknown }> | null = null;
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
    if (startupWindow && !startupWindow.isDestroyed()) startupWindow.destroy();
    startupWindow = null;
    tray?.destroy();
    tray = null;
    // The child process exists before startServer() resolves. Abort the health
    // wait and await the startup outcome so shutdown cannot miss that child.
    if (serverOutcome) await serverOutcome.catch(() => undefined);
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

async function waitForUiConnection(win: BrowserWindow, timeoutMs = 30_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (win.isDestroyed() || win.webContents.isDestroyed()) return false;
    const connected = await win.webContents
      .executeJavaScript("Boolean(document.querySelector('.conn-state.connected'))", true)
      .catch(() => false);
    if (connected) return true;
    await sleep(100);
  }
  return false;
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
  connected: boolean,
): Promise<void> {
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
    connected,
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
  if (!connected) throw new Error("UI did not reach connected state");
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

    updateStartupProgress({
      step: 3,
      label: "正在加载工作区与界面…",
      detail: "本地服务已就绪，正在打开 dcode 工作台",
      progress: 55,
    });
    await mainWindow.loadURL(`${server.origin}/?token=${encodeURIComponent(server.token)}`);
    startupTimings.windowLoadedMs = Date.now() - processStartedAt;
    await mainWindow.webContents
      .executeJavaScript("history.replaceState({}, '', '/')", true)
      .catch(() => undefined);

    updateStartupProgress({
      step: 4,
      label: "正在连接模型与会话…",
      detail: "界面已加载，正在恢复工作区状态",
      progress: 80,
    });
    const connected = await waitForUiConnection(mainWindow, 30_000);
    startupTimings.uiConnectedMs = Date.now() - processStartedAt;
    if (!connected)
      logger.info("ui connection timeout", { elapsedMs: startupTimings.uiConnectedMs });

    if (isSmoke) {
      await runSmoke(mainWindow, server, connected);
      quitting = true;
      await shutdown();
      app.exit(0);
      return;
    }

    updateStartupProgress({
      step: 5,
      label: connected ? "启动完成" : "连接超时，正在打开界面排查…",
      detail: connected ? "dcode 已就绪" : "可查看连接状态或打开日志目录",
      progress: 100,
      error: !connected,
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
    logger.info("startup complete", { processStartedAt, ...startupTimings, connected });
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

  void bootstrap();
}
