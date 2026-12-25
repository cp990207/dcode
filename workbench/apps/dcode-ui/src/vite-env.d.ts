/// <reference types="vite/client" />
import type { ChatClient, ChatNotification } from "./chat/types";

type ChatEventSubscription = (listener: (event: ChatNotification) => void) => () => void;

interface DcodeDesktopBridge {
  platform: string;
  initialTheme?: "light" | "dark";
  chat?: ChatClient & { onChatEvent?: ChatEventSubscription };
  onChatEvent?: ChatEventSubscription;
  pickDirectory: () => Promise<string | null>;
  openLogs: () => Promise<boolean>;
  openExternal?: (url: string) => Promise<void>;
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

declare global {
  const __APP_VERSION__: string;

  interface Window {
    /** Injected by the Electron preload; absent in a normal browser. */
    dcodeDesktop?: DcodeDesktopBridge;
  }
}
