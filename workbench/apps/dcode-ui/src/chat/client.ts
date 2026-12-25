import type {
  ChatClient,
  ChatConversation,
  ChatConversationPage,
  ChatConversationSummary,
  ChatError,
  ChatModelCatalog,
  ChatNotification,
  ChatRequest,
  ChatAccepted,
  SearchConfirmationDecision,
  SearchServiceId,
  SearchSettingsUpdate,
  SearchSettingsView,
  SearchTestResult,
} from "./types";

type DesktopChatBridge = {
  chat?: ChatClient;
  openExternal?: (url: string) => Promise<void>;
};

declare global {
  interface Window {
    /** Test-only adapter injected by browser E2E fixtures. */
    __DCODE_CHAT_CLIENT__?: ChatClient;
  }
}

function desktopBridge(): DesktopChatBridge | undefined {
  if (typeof window === "undefined") return undefined;
  return window.dcodeDesktop as (NonNullable<Window["dcodeDesktop"]> & DesktopChatBridge) | undefined;
}

function unavailableError(): ChatError {
  return {
    code: "CHAT_HOST_UNAVAILABLE",
    message: "当前环境未接入对话服务。请使用桌面版，或通过测试适配器接入；不会回退到 Code。",
    retryable: false,
    phase: "validation",
  };
}

/** Narrow preload adapter. It never reads provider configuration or secrets. */
export class DesktopChatClient implements ChatClient {
  readonly available = true;

  constructor(private readonly client: ChatClient) {}

  listModels(): Promise<ChatModelCatalog> {
    return this.client.listModels();
  }

  listConversations(input?: {
    query?: string;
    archived?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<ChatConversationPage> {
    return this.client.listConversations(input);
  }

  openConversation(chatId: string): Promise<ChatConversation> {
    return this.client.openConversation(chatId);
  }

  send(request: ChatRequest): Promise<ChatAccepted> {
    return this.client.send(request);
  }

  confirmSearch(
    requestId: string,
    decision: SearchConfirmationDecision,
    query?: string,
  ): Promise<void> {
    return this.client.confirmSearch(requestId, decision, query);
  }

  cancel(requestId: string): Promise<void> {
    return this.client.cancel(requestId);
  }

  retry(
    chatId: string,
    turnId: string,
    mode: "retry" | "model-only" | "web",
  ): Promise<ChatAccepted> {
    return this.client.retry(chatId, turnId, mode);
  }

  updateConversation(
    chatId: string,
    patch: { title?: string; pinned?: boolean; archived?: boolean; webMode?: ChatRequest["web"] },
  ): Promise<ChatConversationSummary> {
    return this.client.updateConversation(chatId, patch);
  }

  deleteConversation(chatId: string): Promise<void> {
    return this.client.deleteConversation(chatId);
  }

  getSearchSettings(): Promise<SearchSettingsView> {
    return this.client.getSearchSettings();
  }

  updateSearchSettings(update: SearchSettingsUpdate): Promise<SearchSettingsView> {
    return this.client.updateSearchSettings(update);
  }

  saveStandaloneSearchCredential(
    service: SearchServiceId,
    apiKey: string,
  ): Promise<SearchSettingsView> {
    return this.client.saveStandaloneSearchCredential(service, apiKey);
  }

  deleteStandaloneSearchCredential(service: SearchServiceId): Promise<SearchSettingsView> {
    return this.client.deleteStandaloneSearchCredential(service);
  }

  testSearch(): Promise<SearchTestResult> {
    return this.client.testSearch();
  }

  testModel(
    providerId: string,
    modelId: string,
  ): Promise<{ success: boolean; message?: string }> {
    return this.client.testModel(providerId, modelId);
  }

  subscribe(listener: (event: ChatNotification) => void): () => void {
    return this.client.subscribe(listener);
  }
}

/**
 * Honest browser fallback: reads are empty and every mutating operation fails.
 * In particular, there is no path from chat to the Code client.
 */
export class UnavailableChatClient implements ChatClient {
  readonly available = false;

  async listModels(): Promise<ChatModelCatalog> {
    return { revision: 0, models: [] };
  }

  async listConversations(): Promise<ChatConversationPage> {
    return { items: [], total: 0 };
  }

  async openConversation(chatId: string): Promise<ChatConversation> {
    throw new Error(`无法打开对话 ${chatId}：${unavailableError().message}`);
  }

  async send(): Promise<ChatAccepted> {
    throw new Error(unavailableError().message);
  }

  async confirmSearch(): Promise<void> {
    throw new Error(unavailableError().message);
  }

  async cancel(): Promise<void> {
    throw new Error(unavailableError().message);
  }

  async retry(): Promise<ChatAccepted> {
    throw new Error(unavailableError().message);
  }

  async updateConversation(): Promise<ChatConversationSummary> {
    throw new Error(unavailableError().message);
  }

  async deleteConversation(): Promise<void> {
    throw new Error(unavailableError().message);
  }

  async getSearchSettings(): Promise<SearchSettingsView> {
    return {
      defaultWebMode: "auto",
      authorized: false,
      credentials: [],
      configured: { deepseek: false, zhipu: false },
      standalone: { deepseek: false, zhipu: false },
    };
  }

  async updateSearchSettings(): Promise<SearchSettingsView> {
    throw new Error(unavailableError().message);
  }

  async saveStandaloneSearchCredential(): Promise<SearchSettingsView> {
    throw new Error(unavailableError().message);
  }

  async deleteStandaloneSearchCredential(): Promise<SearchSettingsView> {
    throw new Error(unavailableError().message);
  }

  async testSearch(): Promise<SearchTestResult> {
    return { success: false, message: unavailableError().message };
  }

  async testModel(): Promise<{ success: boolean; message?: string }> {
    return { success: false, message: unavailableError().message };
  }

  subscribe(_listener: (event: ChatNotification) => void): () => void {
    return () => undefined;
  }
}

let cachedClient: ChatClient | undefined;
let cachedSource: object | undefined;

export function getChatClient(): ChatClient {
  const injected = typeof window !== "undefined" ? window.__DCODE_CHAT_CLIENT__ : undefined;
  const bridgeChat = desktopBridge()?.chat;
  const source = injected ?? bridgeChat;
  if (cachedClient && cachedSource === source) return cachedClient;
  if (injected) cachedClient = new DesktopChatClient(injected);
  else if (bridgeChat) cachedClient = new DesktopChatClient(bridgeChat);
  else cachedClient = new UnavailableChatClient();
  cachedSource = source;
  return cachedClient;
}

/** Only source-drawer URLs that have already passed host validation reach here. */
export function isOpenableSourceUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    if (url.username || url.password) return false;
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host === "::1" || host === "[::1]" || host === "0.0.0.0") return false;
    if (host.startsWith("127.") || host.startsWith("10.") || host.startsWith("192.168.")) return false;
    if (host.startsWith("169.254.") || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) return false;
    if (/^f[cd][0-9a-f]{2}:/.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

export async function openSourceUrl(raw: string): Promise<boolean> {
  if (!isOpenableSourceUrl(raw)) return false;
  const bridge = desktopBridge();
  if (bridge?.openExternal) {
    await bridge.openExternal(raw);
    return true;
  }
  if (typeof window !== "undefined") {
    window.open(raw, "_blank", "noopener,noreferrer");
    return true;
  }
  return false;
}
