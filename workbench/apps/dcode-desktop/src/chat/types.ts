export type WebMode = "auto" | "always" | "off";
export type SearchServiceId = "deepseek" | "zhipu";
export type ModelProtocol =
  | "openai-chat-completions"
  | "openai-responses"
  | "anthropic-messages";

export interface ModelSelection {
  providerId: string;
  modelId: string;
}

export interface ChatModel extends ModelSelection {
  providerName: string;
  protocol: ModelProtocol;
  contextWindow?: number;
  maxOutputTokens?: number;
}

export interface ChatModelCatalog {
  revision: number;
  models: ChatModel[];
}

export interface ChatSource {
  id: string;
  url: string;
  title: string;
  domain: string;
  snippet: string;
  /** Longer evidence text for the model (e.g. DeepSeek summary); UI keeps using snippet. */
  evidence?: string;
  publishedAt?: string;
  retrievedAt: string;
}

export interface ChatError {
  code: string;
  message: string;
  retryable: boolean;
  phase: "search" | "model" | "storage" | "validation";
}

export type ChatAttemptStatus =
  | "accepted"
  | "confirming"
  | "searching"
  | "streaming"
  | "done"
  | "cancelled"
  | "error"
  | "interrupted";

export interface ChatAttempt {
  requestId: string;
  status: ChatAttemptStatus;
  text: string;
  createdAt: string;
  completedAt?: string;
  model: ModelSelection;
  webMode: WebMode;
  sources: ChatSource[];
  citedIds: string[];
  searchedAt?: string;
  searchCount: number;
  error?: ChatError;
}

export interface ChatTurn {
  id: string;
  userText: string;
  createdAt: string;
  attempts: ChatAttempt[];
  activeAttemptId?: string;
}

export interface ChatConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  pinned: boolean;
  archived: boolean;
  webMode: WebMode;
  model?: ModelSelection;
  turns: ChatTurn[];
}

export interface ChatConversationSummary {
  id: string;
  title: string;
  preview: string;
  createdAt: string;
  updatedAt: string;
  pinned: boolean;
  archived: boolean;
  webMode: WebMode;
  messageCount: number;
}

export interface ChatConversationPage {
  items: ChatConversationSummary[];
  total: number;
}

export interface ChatRequest {
  requestId: string;
  chatId?: string;
  retryOf?: string;
  text: string;
  model: ModelSelection;
  web: WebMode;
  timeZone: string;
  modelOnly?: boolean;
}

export interface ChatAccepted {
  chatId: string;
  turnId: string;
  requestId: string;
}

interface ChatEventBase {
  chatId: string;
  turnId: string;
  requestId: string;
  seq: number;
}

export type ChatEvent = ChatEventBase &
  (
    | { type: "accepted" }
    | { type: "confirmSearch"; service: SearchServiceId; query: string; costNotice: string }
    | { type: "searching"; query: string; attempt: number }
    | { type: "results"; sources: ChatSource[] }
    | { type: "delta"; text: string }
    | { type: "done"; citedIds: string[]; searchedAt?: string; searchCount: number; notice?: string }
    | { type: "cancelled" }
    | { type: "error"; error: ChatError }
    | { type: "notice"; message: string }
  );

export type ChatNotification =
  | ChatEvent
  | { type: "modelsChanged"; catalog: ChatModelCatalog }
  | { type: "conversationDeleted"; chatId: string };

export interface SearchCredentialOption {
  providerId: string;
  providerName: string;
  service: SearchServiceId;
}

export interface SearchSettingsView {
  service?: SearchServiceId;
  credentialProviderId?: string;
  defaultWebMode: WebMode;
  /** Optional per-search confirmation; false by default so model tool calls run without blocking. */
  confirmBeforeSearch?: boolean;
  authorized: boolean;
  credentials: SearchCredentialOption[];
  configured: Record<SearchServiceId, boolean>;
  standalone: Record<SearchServiceId, boolean>;
}

export interface SearchSettingsUpdate {
  service?: SearchServiceId;
  credentialProviderId?: string;
  defaultWebMode?: WebMode;
  confirmBeforeSearch?: boolean;
}

export interface SearchTestResult {
  success: boolean;
  message: string;
  resultCount?: number;
  latencyMs?: number;
}

export type SearchConfirmationDecision = "allow-once" | "remember" | "model-only" | "cancel";

export interface ChatClient {
  listModels(): Promise<ChatModelCatalog>;
  listConversations(input?: {
    query?: string;
    archived?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<ChatConversationPage>;
  openConversation(chatId: string): Promise<ChatConversation>;
  send(request: ChatRequest): Promise<ChatAccepted>;
  confirmSearch(
    requestId: string,
    decision: SearchConfirmationDecision,
    query?: string,
  ): Promise<void>;
  cancel(requestId: string): Promise<void>;
  retry(
    chatId: string,
    turnId: string,
    mode: "retry" | "model-only" | "web",
  ): Promise<ChatAccepted>;
  updateConversation(
    chatId: string,
    patch: { title?: string; pinned?: boolean; archived?: boolean; webMode?: WebMode },
  ): Promise<ChatConversationSummary>;
  deleteConversation(chatId: string): Promise<void>;
  getSearchSettings(): Promise<SearchSettingsView>;
  updateSearchSettings(update: SearchSettingsUpdate): Promise<SearchSettingsView>;
  saveStandaloneSearchCredential(service: SearchServiceId, apiKey: string): Promise<SearchSettingsView>;
  deleteStandaloneSearchCredential(service: SearchServiceId): Promise<SearchSettingsView>;
  testSearch(): Promise<SearchTestResult>;
  testModel(providerId: string, modelId: string): Promise<{ success: boolean; message?: string }>;
  subscribe(listener: (event: ChatNotification) => void): () => void;
}
