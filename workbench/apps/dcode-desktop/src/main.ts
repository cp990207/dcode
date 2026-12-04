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
import { join } from "node:path";
import { resolvePaths, resolveResources, type DesktopPaths, type DesktopResources } from "./paths";
import { createLogger, type DesktopLogger } from "./logger";
import { startServer, type ServerHandle } from "./serverProcess";
import { loadWindowState, saveWindowState, type WindowState } from "./windowState";
import {
  backgroundForTheme,
  readTheme,
  writeTheme,
  type DesktopTheme,
} from "./themeState";

app.setName("dcode");
if (process.env.DCODE_USER_DATA_DIR) {
  app.setPath("userData", process.env.DCODE_USER_DATA_DIR);
}

const isSmoke = process.argv.includes("--smoke");
let mainWindow: BrowserWindow | null = null;
let server: ServerHandle | null = null;
let tray: Tray | null = null;
let quitting = false;
let logger: DesktopLogger;
let paths: DesktopPaths;
let resources: DesktopResources;
let windowState: WindowState;
let appTheme: DesktopTheme = "light";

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

async function shutdown(): Promise<void> {
  tray?.destroy();
  tray = null;
  if (server) {
    const active = server;
    server = null;
    await active.stop().catch((cause) => logger?.error("server stop failed", { cause: String(cause) }));
  }
}

function buildMenu(): void {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: "文件",
      submenu: [
        {
          label: "打开日志目录",
          click: () => {
            void shell.openPath(paths.logDir);
          },
        },
        {
          label: "重新加载",
          accelerator: "CmdOrCtrl+R",
          click: () => mainWindow?.reload(),
        },
        { type: "separator" },
        { role: "quit", label: "退出 dcode" },
      ],
    },
    {
      label: "编辑",
      submenu: [
        { role: "undo", label: "撤销" },
        { role: "redo", label: "重做" },
        { type: "separator" },
        { role: "cut", label: "剪切" },
        { role: "copy", label: "复制" },
        { role: "paste", label: "粘贴" },
        { role: "selectAll", label: "全选" },
      ],
    },
    {
      label: "视图",
      submenu: [
        { role: "zoomIn", label: "放大" },
        { role: "zoomOut", label: "缩小" },
        { role: "resetZoom", label: "重置缩放" },
        ...(app.isPackaged
          ? []
          : [
              { type: "separator" as const },
              { role: "toggleDevTools" as const, label: "开发者工具" },
            ]),
      ],
    },
    {
      label: "帮助",
      submenu: [
        {
          label: "关于 dcode",
          click: () => {
            void dialog.showMessageBox({
              title: "dcode",
              message: `dcode ${app.getVersion()}`,
              detail: [
                `Electron ${process.versions.electron}`,
                `Node ${process.versions.node}`,
                `数据目录：${paths.userData}`,
                `日志目录：${paths.logDir}`,
              ].join("\n"),
            });
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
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

function createWindow(): BrowserWindow {
  windowState = loadWindowState(paths.windowStateFile);
  const win = new BrowserWindow({
    width: windowState.width,
    height: windowState.height,
    ...(windowState.x !== undefined ? { x: windowState.x } : {}),
    ...(windowState.y !== undefined ? { y: windowState.y } : {}),
    minWidth: 900,
    minHeight: 600,
    show: false,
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
  win.once("ready-to-show", () => {
    if (!isSmoke) win.show();
  });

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
    await sleep(400);
  }
  return false;
}

async function runSmoke(win: BrowserWindow, active: ServerHandle): Promise<void> {
  const connected = await waitForUiConnection(win);
  const title = await win.webContents.executeJavaScript("document.title", true).catch(() => "");
  const modeLabel = await win.webContents
    .executeJavaScript("document.querySelector('.mode-trigger-label')?.textContent ?? ''", true)
    .catch(() => "");
  const statusbar = await win.webContents
    .executeJavaScript("Boolean(document.querySelector('.statusbar'))", true)
    .catch(() => false);
  const version = await fetch(`${active.origin}/version.json`, { cache: "no-store" })
    .then((response) => (response.ok ? response.json() : undefined))
    .catch(() => undefined);
  const uiTheme = await win.webContents
    .executeJavaScript("document.documentElement.dataset.theme ?? ''", true)
    .catch(() => "");
  const result = {
    serverReady: true,
    windowLoaded: true,
    connected,
    title,
    modeLabel,
    statusbar,
    version: version?.version ?? null,
    appVersion: app.getVersion(),
    packaged: app.isPackaged,
    origin: active.origin,
    userData: paths.userData,
    logFile: logger?.file ?? "",
    themeSource: nativeTheme.themeSource,
    shouldUseDarkColors: nativeTheme.shouldUseDarkColors,
    uiTheme,
  };
  try {
    writeFileSync(join(paths.logDir, "smoke.json"), `${JSON.stringify(result)}\n`);
  } catch {
    /* stdout remains the primary channel */
  }
  process.stdout.write(`DCODE_SMOKE_OK ${JSON.stringify(result)}\n`);
  if (!connected) throw new Error("UI did not reach connected state");
}

async function bootstrap(): Promise<void> {
  await app.whenReady();
  paths = resolvePaths();
  resources = resolveResources();
  appTheme = readTheme(paths.userData);
  nativeTheme.themeSource = appTheme;
  logger = createLogger(paths.logDir, "desktop.log");
  nativeTheme.on("updated", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.setBackgroundColor(
      backgroundForTheme(nativeTheme.shouldUseDarkColors ? "dark" : "light"),
    );
  });
  logger.info("starting desktop", {
    version: app.getVersion(),
    packaged: app.isPackaged,
    resources: resources.root,
    userData: paths.userData,
    workspace: paths.workspaceDir,
  });

  try {
    for (const required of [
      resources.serverEntry,
      resources.agentBundle,
      resources.runtimeHost,
      resources.nodeExe,
    ]) {
      if (!existsSync(required)) throw new Error(`缺少桌面资源：${required}`);
    }
    server = await startServer({
      resources,
      dataDir: paths.dataDir,
      workspaceDir: paths.workspaceDir,
      logDir: paths.logDir,
    });
    logger.info("server ready", { port: server.port, log: server.logFile });

    mainWindow = createWindow();
    await mainWindow.loadURL(`${server.origin}/?token=${encodeURIComponent(server.token)}`);
    await mainWindow.webContents
      .executeJavaScript("history.replaceState({}, '', '/')", true)
      .catch(() => undefined);
    if (isSmoke) {
      await runSmoke(mainWindow, server);
      await shutdown();
      app.exit(0);
      return;
    }

    mainWindow.show();
    buildMenu();
    createTray();
    const autoQuitArg = process.argv.find((arg) => arg.startsWith("--auto-quit-ms="));
    if (autoQuitArg) {
      const delay = Number(autoQuitArg.split("=")[1]);
      if (Number.isFinite(delay) && delay > 0) setTimeout(() => app.quit(), delay);
    }
    server.onExit((code) => {
      if (quitting) return;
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
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    logger.error("startup failed", { message });
    if (isSmoke) {
      try {
        writeFileSync(join(paths.logDir, "smoke.json"), `${JSON.stringify({ error: message })}\n`);
      } catch {
        /* ignore */
      }
      process.stdout.write(`DCODE_SMOKE_FAIL ${JSON.stringify({ error: message })}\n`);
      await shutdown();
      app.exit(1);
      return;
    }
    dialog.showErrorBox("dcode 启动失败", `${message}\n\n日志目录：${paths.logDir}`);
    await shutdown();
    app.exit(1);
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.on("before-quit", (event) => {
    if (quitting) return;
    event.preventDefault();
    quitting = true;
    void shutdown().finally(() => app.exit(0));
  });

  app.on("window-all-closed", () => app.quit());

  ipcMain.handle("dcode:pick-directory", async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "选择工作区目录",
      properties: ["openDirectory", "createDirectory"],
    });
    return result.canceled ? null : result.filePaths[0] ?? null;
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
    logDir: paths?.logDir ?? "",
    serverPort: server?.port,
  }));

  ipcMain.on("dcode:get-theme", (event) => {
    // Read-only and used from preload before the frame is fully committed;
    // sender identity is the security boundary here.
    if (!mainWindow || event.sender !== mainWindow.webContents) return;
    event.returnValue = appTheme;
  });

  ipcMain.on("dcode:set-theme", (event, source: unknown) => {
    if (!mainWindow || event.sender !== mainWindow.webContents) return;
    if (event.senderFrame !== mainWindow.webContents.mainFrame) return;
    if (source !== "light" && source !== "dark") return;
    applyNativeTheme(source);
  });

  void bootstrap();
}
