/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

interface DcodeDesktopBridge {
  platform: string;
  initialTheme?: "light" | "dark";
  pickDirectory: () => Promise<string | null>;
  openLogs: () => Promise<boolean>;
  runWindowCommand?: (command: string) => Promise<void>;
  getInfo: () => Promise<{
    version: string;
    electron: string;
    node: string;
    userData: string;
    realHome: string;
    logDir: string;
    serverPort?: number;
  }>;
  setThemeSource?: (source: "light" | "dark") => void;
  getStorageItem?: (key: string) => string | null;
  setStorageItem?: (key: string, value: string) => boolean;
  removeStorageItem?: (key: string) => boolean;
  getStartupProgress?: () => {
    step: number;
    label: string;
    detail: string;
    progress: number;
    error?: boolean;
  };
  onStartupProgress?: (
    listener: (update: { step: number; label: string; detail: string; progress: number; error?: boolean }) => void,
  ) => () => void;
}

interface Window {
  /** Injected by the Electron preload; absent in a normal browser. */
  dcodeDesktop?: DcodeDesktopBridge;
}
