import { contextBridge, ipcRenderer } from "electron";

export interface DesktopInfo {
  version: string;
  electron: string;
  node: string;
  userData: string;
  logDir: string;
  serverPort?: number;
}

contextBridge.exposeInMainWorld("dcodeDesktop", {
  platform: process.platform,
  pickDirectory: (): Promise<string | null> => ipcRenderer.invoke("dcode:pick-directory"),
  openLogs: (): Promise<boolean> => ipcRenderer.invoke("dcode:open-logs"),
  getInfo: (): Promise<DesktopInfo> => ipcRenderer.invoke("dcode:info"),
});
