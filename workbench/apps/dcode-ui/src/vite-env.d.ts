/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

interface DcodeDesktopBridge {
  platform: string;
  initialTheme?: "light" | "dark";
  pickDirectory: () => Promise<string | null>;
  openLogs: () => Promise<boolean>;
  getInfo: () => Promise<{
    version: string;
    electron: string;
    node: string;
    userData: string;
    logDir: string;
    serverPort?: number;
  }>;
  setThemeSource?: (source: "light" | "dark") => void;
}

interface Window {
  /** Injected by the Electron preload; absent in a normal browser. */
  dcodeDesktop?: DcodeDesktopBridge;
}
