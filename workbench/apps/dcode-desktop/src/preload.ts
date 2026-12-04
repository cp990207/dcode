import { contextBridge, ipcRenderer } from "electron";

export interface DesktopInfo {
  version: string;
  electron: string;
  node: string;
  userData: string;
  logDir: string;
  serverPort?: number;
}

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
  getInfo: (): Promise<DesktopInfo> => ipcRenderer.invoke("dcode:info"),
  setThemeSource: (source: "light" | "dark"): void => {
    if (source === "light" || source === "dark") ipcRenderer.send("dcode:set-theme", source);
  },
});
