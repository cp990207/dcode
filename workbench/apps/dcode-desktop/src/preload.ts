import { contextBridge, ipcRenderer } from "electron";

export interface DesktopInfo {
  version: string;
  electron: string;
  node: string;
  userData: string;
  realHome: string;
  logDir: string;
  serverPort?: number;
}

export interface StartupProgress {
  step: number;
  label: string;
  detail: string;
  progress: number;
  error?: boolean;
}

export type WindowCommand =
  | "minimize"
  | "maximize"
  | "close"
  | "reload"
  | "open-logs"
  | "zoom-in"
  | "zoom-out"
  | "zoom-reset"
  | "toggle-devtools"
  | "quit"
  | "edit-undo"
  | "edit-redo"
  | "edit-cut"
  | "edit-copy"
  | "edit-paste"
  | "edit-select-all";

const themeArg = process.argv.find((arg) => arg.startsWith("--dcode-theme="));
const argTheme = themeArg?.split("=")[1] === "dark" ? "dark" : "light";
// argv is fixed when the window is created; a renderer reload (Ctrl+R) must
// still see the theme the user selected afterwards, so ask the main process
// synchronously and keep argv as a fallback.
function currentTheme(): "light" | "dark" {
  try {
    const value = ipcRenderer.sendSync("dcode:get-theme");
    if (value === "light" || value === "dark") return value;
  } catch {
    /* fall back to the startup argument */
  }
  return argTheme;
}
const initialTheme = currentTheme();

contextBridge.exposeInMainWorld("dcodeDesktop", {
  platform: process.platform,
  initialTheme,
  pickDirectory: (): Promise<string | null> => ipcRenderer.invoke("dcode:pick-directory"),
  openLogs: (): Promise<boolean> => ipcRenderer.invoke("dcode:open-logs"),
  runWindowCommand: (command: WindowCommand): Promise<void> =>
    ipcRenderer.invoke("dcode:window-command", command),
  getInfo: (): Promise<DesktopInfo> => ipcRenderer.invoke("dcode:info"),
  setThemeSource: (source: "light" | "dark"): void => {
    if (source === "light" || source === "dark") ipcRenderer.send("dcode:set-theme", source);
  },
  getStorageItem: (key: string): string | null => ipcRenderer.sendSync("dcode:storage-get", key),
  setStorageItem: (key: string, value: string): boolean =>
    ipcRenderer.sendSync("dcode:storage-set", key, value),
  removeStorageItem: (key: string): boolean => ipcRenderer.sendSync("dcode:storage-remove", key),
  getStartupProgress: (): StartupProgress => ipcRenderer.sendSync("dcode:startup-get"),
  onStartupProgress: (listener: (update: StartupProgress) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, update: StartupProgress) =>
      listener(update);
    ipcRenderer.on("dcode:startup-progress", handler);
    return () => ipcRenderer.removeListener("dcode:startup-progress", handler);
  },
});
