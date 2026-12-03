import { app } from "electron";
import { join } from "node:path";

export interface DesktopResources {
  root: string;
  ui: string;
  server: string;
  serverEntry: string;
  agentBundle: string;
  runtimeHost: string;
  nodeExe: string;
  icon?: string;
}

/**
 * One resolver for dev and packaged layouts. In dev the staged resources live
 * under the app directory (written by scripts/stage-desktop-resources.mjs);
 * packaged builds read them from `resources/`.
 */
export function resolveResources(): DesktopResources {
  const root = app.isPackaged
    ? process.resourcesPath
    : process.env.DCODE_RESOURCE_ROOT || join(app.getAppPath(), "stage");
  return {
    root,
    ui: join(root, "ui"),
    server: join(root, "server"),
    serverEntry: join(root, "server", "entry-http.js"),
    agentBundle: join(root, "server", "zcode.cjs"),
    runtimeHost: join(root, "tools", "runtime-host", "zcode-runtime-host.exe"),
    nodeExe: join(root, "node", "node.exe"),
    icon: join(root, "icon.png"),
  };
}

export interface DesktopPaths {
  userData: string;
  dataDir: string;
  workspaceDir: string;
  logDir: string;
  windowStateFile: string;
}

export function resolvePaths(): DesktopPaths {
  const userData = app.getPath("userData");
  const workspaceDir = process.env.DCODE_WORKSPACE || join(userData, "workspace");
  return {
    userData,
    dataDir: join(userData, "zcode-data"),
    workspaceDir,
    logDir: join(userData, "logs"),
    windowStateFile: join(userData, "window-state.json"),
  };
}
