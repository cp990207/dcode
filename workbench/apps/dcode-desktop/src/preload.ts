import { contextBridge, ipcRenderer } from "electron";
import type {
  ChatClient,
  ChatNotification,
  ChatRequest,
  SearchConfirmationDecision,
  SearchServiceId,
  SearchSettingsUpdate,
} from "./chat/types";

type ChatListInput = Parameters<ChatClient["listConversations"]>[0];
type ChatRetryMode = Parameters<ChatClient["retry"]>[2];
type ChatConversationPatch = Parameters<ChatClient["updateConversation"]>[1];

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

const onChatEvent = (listener: (event: ChatNotification) => void): (() => void) => {
  const handler = (_event: Electron.IpcRendererEvent, notification: ChatNotification) =>
    listener(notification);
  ipcRenderer.on("dcode:chat:event", handler);
  return () => ipcRenderer.removeListener("dcode:chat:event", handler);
};

const chat = {
  listModels: () => ipcRenderer.invoke("dcode:chat:models"),
  listConversations: (input?: ChatListInput) => ipcRenderer.invoke("dcode:chat:conversations", input),
  openConversation: (chatId: string) => ipcRenderer.invoke("dcode:chat:open", chatId),
  send: (request: ChatRequest) => ipcRenderer.invoke("dcode:chat:send", request),
  confirmSearch: (
    requestId: string,
    decision: SearchConfirmationDecision,
    query?: string,
  ) => ipcRenderer.invoke("dcode:chat:confirm-search", requestId, decision, query),
  cancel: (requestId: string) => ipcRenderer.invoke("dcode:chat:cancel", requestId),
  retry: (chatId: string, turnId: string, mode: ChatRetryMode) =>
    ipcRenderer.invoke("dcode:chat:retry", chatId, turnId, mode),
  updateConversation: (chatId: string, patch: ChatConversationPatch) =>
    ipcRenderer.invoke("dcode:chat:update", chatId, patch),
  deleteConversation: (chatId: string) => ipcRenderer.invoke("dcode:chat:delete", chatId),
  getSearchSettings: () => ipcRenderer.invoke("dcode:chat:search-settings-get"),
  updateSearchSettings: (update: SearchSettingsUpdate) =>
    ipcRenderer.invoke("dcode:chat:search-settings-update", update),
  saveStandaloneSearchCredential: (service: SearchServiceId, apiKey: string) =>
    ipcRenderer.invoke("dcode:chat:search-credential-save", service, apiKey),
  deleteStandaloneSearchCredential: (service: SearchServiceId) =>
    ipcRenderer.invoke("dcode:chat:search-credential-delete", service),
  testSearch: () => ipcRenderer.invoke("dcode:chat:search-settings-test"),
  testModel: (providerId: string, modelId: string) =>
    ipcRenderer.invoke("dcode:chat:model-test", providerId, modelId),
  subscribe: onChatEvent,
  onChatEvent,
} satisfies ChatClient & { onChatEvent: typeof onChatEvent };

contextBridge.exposeInMainWorld("dcodeDesktop", {
  platform: process.platform,
  initialTheme,
  chat,
  onChatEvent,
  pickDirectory: (): Promise<string | null> => ipcRenderer.invoke("dcode:pick-directory"),
  openLogs: (): Promise<boolean> => ipcRenderer.invoke("dcode:open-logs"),
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke("dcode:open-external", url),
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
