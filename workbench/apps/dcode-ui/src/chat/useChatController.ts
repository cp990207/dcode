/* oxlint-disable max-lines -- Chat event reconciliation, lifecycle, and actions share one top-level controller. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { uiStorage } from "../zcode/storage";
import { getChatClient } from "./client";
import { buildCitationIndex, prepareCitationSource } from "./citations";
import {
  activeAttempt as findActiveAttempt,
  applyChatEvent,
  conversationSummary,
  isTerminalAttempt,
  sortConversationSummaries,
  type ChatEventContext,
} from "./chatState";
import type {
  ChatAccepted,
  ChatClient,
  ChatConversation,
  ChatConversationSummary,
  ChatError,
  ChatEvent,
  ChatModel,
  ChatNotification,
  ChatSource,
  ModelSelection,
  SearchConfirmationDecision,
  SearchServiceId,
  SearchSettingsUpdate,
  SearchSettingsView,
  SearchTestResult,
  WebMode,
} from "./types";

const MODEL_STORAGE_KEY = "dcode-chat-model:v1";
const WEB_MODE_STORAGE_KEY = "dcode-chat-web-mode:v1";

export interface ChatSearchDetails {
  queries: string[];
  searchedAt?: string;
  searchCount: number;
  notice?: string;
}

export interface ChatSourceSnapshot {
  turnId: string;
  attemptId: string;
  sources: ChatSource[];
  citedIds: string[];
  searchedAt?: string;
  searchCount: number;
  query?: string;
}

export interface PendingChatSearch {
  requestId: string;
  chatId: string;
  turnId: string;
  service: "deepseek" | "zhipu";
  query: string;
  costNotice: string;
}

export interface ChatControllerState {
  initialized: boolean;
  available: boolean;
  loading: boolean;
  conversationsLoading: boolean;
  archivedLoading: boolean;
  error?: string;
  models: ChatModel[];
  conversations: ChatConversationSummary[];
  archivedConversations: ChatConversationSummary[];
  activeConversationId?: string;
  activeConversation?: ChatConversation;
  selectedModel?: ModelSelection;
  modelIssue?: string;
  webMode: WebMode;
  searchSettings?: SearchSettingsView;
  pendingSearch?: PendingChatSearch;
  sending: boolean;
  runningRequestIds: string[];
  searchDetails: Record<string, ChatSearchDetails>;
  notices: Record<string, string>;
}

interface RequestContext extends ChatEventContext {
  requestId: string;
}

interface SequenceTracker {
  known: boolean;
  lastSeq: number;
}

function errorText(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

function chatError(cause: unknown, phase: ChatError["phase"] = "model"): ChatError {
  if (
    typeof cause === "object" &&
    cause !== null &&
    "code" in cause &&
    "message" in cause &&
    "retryable" in cause &&
    "phase" in cause
  ) {
    return cause as ChatError;
  }
  return {
    code: "CHAT_REQUEST_FAILED",
    message: errorText(cause),
    retryable: true,
    phase,
  };
}

function requestId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `req_${crypto.randomUUID()}`;
  }
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
}

function readStoredModel(): ModelSelection | undefined {
  try {
    const raw = uiStorage.getItem(MODEL_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<ModelSelection>;
    return typeof parsed.providerId === "string" && typeof parsed.modelId === "string"
      ? { providerId: parsed.providerId, modelId: parsed.modelId }
      : undefined;
  } catch {
    return undefined;
  }
}

function storeModel(model: ModelSelection | undefined): void {
  try {
    if (model) uiStorage.setItem(MODEL_STORAGE_KEY, JSON.stringify(model));
    else uiStorage.removeItem(MODEL_STORAGE_KEY);
  } catch {
    /* preference persistence is best-effort */
  }
}

function readStoredWebMode(): WebMode | undefined {
  try {
    const value = uiStorage.getItem(WEB_MODE_STORAGE_KEY);
    return value === "auto" || value === "always" || value === "off" ? value : undefined;
  } catch {
    return undefined;
  }
}

function storeWebMode(mode: WebMode): void {
  try {
    uiStorage.setItem(WEB_MODE_STORAGE_KEY, mode);
  } catch {
    /* preference persistence is best-effort */
  }
}

function modelExists(models: ChatModel[], model: ModelSelection | undefined): boolean {
  return Boolean(
    model &&
      models.some(
        (candidate) =>
          candidate.providerId === model.providerId && candidate.modelId === model.modelId,
      ),
  );
}

function upsertSummary(
  summaries: ChatConversationSummary[],
  summary: ChatConversationSummary,
): ChatConversationSummary[] {
  const exists = summaries.some((item) => item.id === summary.id);
  return sortConversationSummaries(
    exists ? summaries.map((item) => (item.id === summary.id ? summary : item)) : [...summaries, summary],
  );
}

function removeSummary(summaries: ChatConversationSummary[], chatId: string) {
  return summaries.filter((item) => item.id !== chatId);
}

function contextForEvent(
  event: ChatEvent,
  conversation: ChatConversation | undefined,
  requests: Map<string, RequestContext>,
): ChatEventContext {
  const request = requests.get(event.requestId);
  if (request) return request;
  const turn = conversation?.turns.find((candidate) => candidate.id === event.turnId);
  const attempt = turn?.attempts.find((candidate) => candidate.requestId === event.requestId);
  return {
    userText: turn?.userText,
    model: attempt?.model ?? turn?.attempts.at(-1)?.model ?? conversation?.model,
    webMode: attempt?.webMode ?? conversation?.webMode,
  };
}

export interface UseChatControllerOptions {
  initialChatId?: string;
  onConversationAccepted?: (chatId: string) => void;
  onConversationDeleted?: (chatId: string) => void;
}

/** Top-level chat lifecycle. App keeps this hook mounted in every shell mode. */
export function useChatController({
  initialChatId,
  onConversationAccepted,
  onConversationDeleted,
}: UseChatControllerOptions = {}) {
  const clientRef = useRef<ChatClient | undefined>(undefined);
  if (!clientRef.current) clientRef.current = getChatClient();
  const client = clientRef.current;
  const available = "available" in client ? client.available !== false : true;
  const initialChatIdRef = useRef(initialChatId);
  const acceptedCallbackRef = useRef(onConversationAccepted);
  acceptedCallbackRef.current = onConversationAccepted;
  const deletedCallbackRef = useRef(onConversationDeleted);
  deletedCallbackRef.current = onConversationDeleted;
  const mountedRef = useRef(true);
  const cacheRef = useRef(new Map<string, ChatConversation>());
  const requestsRef = useRef(new Map<string, RequestContext>());
  const sequencesRef = useRef(new Map<string, SequenceTracker>());
  const terminalRequestsRef = useRef(new Set<string>());
  const deletedChatIdsRef = useRef(new Set<string>());
  const resyncingRef = useRef(new Set<string>());
  const conversationRequestRef = useRef(0);
  const listRequestRef = useRef({ active: 0, archived: 0 });
  const modelsRef = useRef<ChatModel[]>([]);
  const activeIdRef = useRef<string | undefined>(initialChatId);
  const sendFlightRef = useRef(false);
  const storedWebModeRef = useRef(readStoredWebMode());

  const [state, setState] = useState<ChatControllerState>(() => ({
    initialized: false,
    available,
    loading: true,
    conversationsLoading: true,
    archivedLoading: false,
    models: [],
    conversations: [],
    archivedConversations: [],
    activeConversationId: initialChatId,
    selectedModel: readStoredModel(),
    webMode: readStoredWebMode() ?? "auto",
    sending: false,
    runningRequestIds: [],
    searchDetails: {},
    notices: {},
    ...(!available
      ? { error: "当前环境未接入对话服务。请使用桌面版；请求不会发送给 Code。" }
      : {}),
  }));

  const commitConversation = useCallback((conversation: ChatConversation, activate = false) => {
    if (deletedChatIdsRef.current.has(conversation.id)) return;
    cacheRef.current.set(conversation.id, conversation);
    const summary = conversationSummary(conversation);
    setState((current) => ({
      ...current,
      conversations: conversation.archived
        ? removeSummary(current.conversations, conversation.id)
        : upsertSummary(current.conversations, summary),
      archivedConversations: conversation.archived
        ? upsertSummary(current.archivedConversations, summary)
        : removeSummary(current.archivedConversations, conversation.id),
      activeConversationId:
        activate && !current.activeConversationId ? conversation.id : current.activeConversationId,
      activeConversation:
        (activate && !current.activeConversationId) || current.activeConversationId === conversation.id
          ? conversation
          : current.activeConversation,
    }));
    if (activate) {
      activeIdRef.current = conversation.id;
      acceptedCallbackRef.current?.(conversation.id);
    }
  }, []);

  const resyncConversation = useCallback(
    async (chatId: string, triggeringRequestId: string, triggeringSeq: number) => {
      if (resyncingRef.current.has(triggeringRequestId) || deletedChatIdsRef.current.has(chatId)) return;
      resyncingRef.current.add(triggeringRequestId);
      try {
        const conversation = await client.openConversation(chatId);
        if (!mountedRef.current || deletedChatIdsRef.current.has(chatId)) return;
        cacheRef.current.set(chatId, conversation);
        for (const turn of conversation.turns) {
          for (const attempt of turn.attempts) {
            if (isTerminalAttempt(attempt)) terminalRequestsRef.current.add(attempt.requestId);
          }
        }
        const tracker = sequencesRef.current.get(triggeringRequestId);
        sequencesRef.current.set(triggeringRequestId, {
          known: true,
          lastSeq: Math.max(tracker?.lastSeq ?? -1, triggeringSeq),
        });
        const summary = conversationSummary(conversation);
        setState((current) => ({
          ...current,
          conversations: conversation.archived
            ? removeSummary(current.conversations, conversation.id)
            : upsertSummary(current.conversations, summary),
          archivedConversations: conversation.archived
            ? upsertSummary(current.archivedConversations, summary)
            : removeSummary(current.archivedConversations, conversation.id),
          activeConversation:
            current.activeConversationId === conversation.id ? conversation : current.activeConversation,
        }));
      } catch (cause) {
        if (mountedRef.current) {
          setState((current) => ({ ...current, error: errorText(cause) }));
        }
      } finally {
        resyncingRef.current.delete(triggeringRequestId);
      }
    },
    [client],
  );

  const handleEvent = useCallback(
    (event: ChatEvent) => {
      if (
        deletedChatIdsRef.current.has(event.chatId) ||
        terminalRequestsRef.current.has(event.requestId) ||
        resyncingRef.current.has(event.requestId)
      ) {
        return;
      }
      const tracker = sequencesRef.current.get(event.requestId);
      if (tracker?.known && event.seq <= tracker.lastSeq) return;
      if (tracker?.known && event.seq > tracker.lastSeq + 1) {
        sequencesRef.current.set(event.requestId, {
          known: true,
          lastSeq: Math.max(tracker.lastSeq, event.seq),
        });
        void resyncConversation(event.chatId, event.requestId, event.seq);
        return;
      }
      sequencesRef.current.set(event.requestId, { known: true, lastSeq: event.seq });

      const existing = cacheRef.current.get(event.chatId);
      const conversation = applyChatEvent(
        existing,
        event,
        contextForEvent(event, existing, requestsRef.current),
      );
      const terminal = event.type === "done" || event.type === "cancelled" || event.type === "error";
      if (terminal) terminalRequestsRef.current.add(event.requestId);
      const shouldActivate = event.type === "accepted" && !activeIdRef.current;
      commitConversation(conversation, shouldActivate);

      setState((current) => {
        const runningRequestIds = terminal
          ? current.runningRequestIds.filter((id) => id !== event.requestId)
          : current.runningRequestIds.includes(event.requestId)
            ? current.runningRequestIds
            : [...current.runningRequestIds, event.requestId];
        const next: ChatControllerState = { ...current, runningRequestIds };
        if (event.type === "confirmSearch") {
          next.pendingSearch = {
            requestId: event.requestId,
            chatId: event.chatId,
            turnId: event.turnId,
            service: event.service,
            query: event.query,
            costNotice: event.costNotice,
          };
        }
        if (event.type === "searching") {
          const previous = current.searchDetails[event.requestId];
          next.searchDetails = {
            ...current.searchDetails,
            [event.requestId]: {
              queries: previous?.queries.includes(event.query)
                ? previous.queries
                : [...(previous?.queries ?? []), event.query],
              searchedAt: previous?.searchedAt,
              searchCount: Math.max(previous?.searchCount ?? 0, event.attempt),
            },
          };
          if (current.pendingSearch?.requestId === event.requestId) next.pendingSearch = undefined;
        }
        if (event.type === "done") {
          next.searchDetails = {
            ...current.searchDetails,
            [event.requestId]: {
              queries: current.searchDetails[event.requestId]?.queries ?? [],
              searchedAt: event.searchedAt,
              searchCount: event.searchCount,
              ...(event.notice ? { notice: event.notice } : {}),
            },
          };
          if (current.pendingSearch?.requestId === event.requestId) next.pendingSearch = undefined;
        }
        if (event.type === "notice") {
          next.notices = { ...current.notices, [event.requestId]: event.message };
        }
        if (event.type === "error" || event.type === "cancelled") {
          if (current.pendingSearch?.requestId === event.requestId) next.pendingSearch = undefined;
        }
        return next;
      });
    },
    [commitConversation, resyncConversation],
  );

  const handleNotification = useCallback(
    (notification: ChatNotification) => {
      if (notification.type === "modelsChanged") {
        const models = notification.catalog.models;
        modelsRef.current = models;
        setState((current) => {
          const currentModelValid = modelExists(models, current.selectedModel);
          const conversationModel = current.activeConversation?.model;
          const conversationModelValid = modelExists(models, conversationModel);
          const storedModel = readStoredModel();
          const storedModelValid = modelExists(models, storedModel);
          const selectedModel = currentModelValid
            ? current.selectedModel
            : conversationModelValid
              ? conversationModel
              : storedModelValid
                ? storedModel
                : !storedModel && !conversationModel && models[0]
                  ? { providerId: models[0].providerId, modelId: models[0].modelId }
                  : undefined;
          return {
            ...current,
            models,
            selectedModel,
            modelIssue:
              storedModel && !storedModelValid && !conversationModelValid
                ? "上次选择的模型已不可用，请重新选择。"
                : conversationModel && !conversationModelValid
                  ? "此对话使用的模型已不可用，请重新选择后再发送。"
                  : undefined,
          };
        });
        void client.getSearchSettings().then((settings) => {
          if (mountedRef.current) setState((current) => ({ ...current, searchSettings: settings }));
        }).catch(() => undefined);
        return;
      }
      if (notification.type === "conversationDeleted") {
        deletedChatIdsRef.current.add(notification.chatId);
        const deletedConversation = cacheRef.current.get(notification.chatId);
        const deletedRequestIds = new Set(
          deletedConversation?.turns.flatMap((turn) => turn.attempts.map((attempt) => attempt.requestId)) ?? [],
        );
        cacheRef.current.delete(notification.chatId);
        deletedCallbackRef.current?.(notification.chatId);
        setState((current) => ({
          ...current,
          conversations: removeSummary(current.conversations, notification.chatId),
          archivedConversations: removeSummary(current.archivedConversations, notification.chatId),
          activeConversationId:
            current.activeConversationId === notification.chatId ? undefined : current.activeConversationId,
          activeConversation:
            current.activeConversationId === notification.chatId ? undefined : current.activeConversation,
          runningRequestIds: current.runningRequestIds.filter((id) => !deletedRequestIds.has(id)),
        }));
        if (activeIdRef.current === notification.chatId) activeIdRef.current = undefined;
        return;
      }
      handleEvent(notification);
    },
    [client, handleEvent],
  );

  const refreshConversations = useCallback(
    async (options: { query?: string; archived?: boolean } = {}) => {
      const archived = options.archived === true;
      const request = ++listRequestRef.current[archived ? "archived" : "active"];
      setState((current) => ({
        ...current,
        ...(archived ? { archivedLoading: true } : { conversationsLoading: true }),
      }));
      try {
        const page = await client.listConversations({
          query: options.query?.trim() || undefined,
          archived,
          limit: 100,
          offset: 0,
        });
        if (!mountedRef.current || request !== listRequestRef.current[archived ? "archived" : "active"]) {
          return;
        }
        setState((current) => ({
          ...current,
          ...(archived
            ? { archivedConversations: sortConversationSummaries(page.items), archivedLoading: false }
            : { conversations: sortConversationSummaries(page.items), conversationsLoading: false }),
        }));
      } catch (cause) {
        if (!mountedRef.current || request !== listRequestRef.current[archived ? "archived" : "active"]) {
          return;
        }
        setState((current) => ({
          ...current,
          ...(archived ? { archivedLoading: false } : { conversationsLoading: false }),
          error: errorText(cause),
        }));
      }
    },
    [client],
  );

  const refreshSearchSettings = useCallback(async () => {
    try {
      const settings = await client.getSearchSettings();
      if (!mountedRef.current) return;
      setState((current) => ({
        ...current,
        searchSettings: settings,
        webMode: storedWebModeRef.current ?? settings.defaultWebMode,
      }));
    } catch (cause) {
      if (mountedRef.current) setState((current) => ({ ...current, error: errorText(cause) }));
    }
  }, [client]);

  const openConversation = useCallback(
    async (chatId: string) => {
      if (deletedChatIdsRef.current.has(chatId)) return;
      const request = ++conversationRequestRef.current;
      setState((current) => ({
        ...current,
        loading: true,
        activeConversationId: chatId,
        activeConversation:
          current.activeConversationId === chatId ? current.activeConversation : undefined,
        error: undefined,
      }));
      activeIdRef.current = chatId;
      try {
        const conversation = await client.openConversation(chatId);
        if (
          !mountedRef.current ||
          request !== conversationRequestRef.current ||
          deletedChatIdsRef.current.has(chatId)
        ) {
          return;
        }
        cacheRef.current.set(chatId, conversation);
        const summary = conversationSummary(conversation);
        const modelAvailable = modelExists(modelsRef.current, conversation.model);
        setState((current) => ({
          ...current,
          loading: false,
          activeConversationId: chatId,
          activeConversation: conversation,
          conversations: conversation.archived
            ? removeSummary(current.conversations, chatId)
            : upsertSummary(current.conversations, summary),
          archivedConversations: conversation.archived
            ? upsertSummary(current.archivedConversations, summary)
            : removeSummary(current.archivedConversations, chatId),
          webMode: conversation.webMode,
          selectedModel:
            conversation.model && modelAvailable
              ? conversation.model
              : conversation.model
                ? undefined
                : current.selectedModel,
          modelIssue: conversation.model
            ? modelAvailable
              ? undefined
              : "此对话使用的模型已不可用，请重新选择后再发送。"
            : current.modelIssue,
          runningRequestIds: [
            ...new Set([
              ...current.runningRequestIds,
              ...conversation.turns.flatMap((turn) =>
                turn.attempts
                  .filter((attempt) => !isTerminalAttempt(attempt))
                  .map((attempt) => attempt.requestId),
              ),
            ]),
          ],
        }));
      } catch (cause) {
        if (!mountedRef.current || request !== conversationRequestRef.current) return;
        setState((current) => ({
          ...current,
          loading: false,
          activeConversation: undefined,
          error: errorText(cause),
        }));
      }
    },
    [client],
  );

  useEffect(() => {
    mountedRef.current = true;
    let unsubscribe: () => void = () => undefined;
    try {
      unsubscribe = client.subscribe(handleNotification);
    } catch (cause) {
      setState((current) => ({ ...current, error: errorText(cause) }));
    }
    let cancelled = false;
    const initialize = async () => {
      setState((current) => ({ ...current, loading: true, error: available ? undefined : current.error }));
      const [modelsResult, conversationsResult, settingsResult] = await Promise.allSettled([
        client.listModels(),
        client.listConversations({ limit: 100, offset: 0 }),
        client.getSearchSettings(),
      ]);
      if (cancelled || !mountedRef.current) return;
      const models = modelsResult.status === "fulfilled" ? modelsResult.value.models : [];
      modelsRef.current = models;
      const storedModel = readStoredModel();
      const initialConversationModel = initialChatIdRef.current
        ? cacheRef.current.get(initialChatIdRef.current)?.model
        : undefined;
      const selectedModel = modelExists(models, storedModel)
        ? storedModel
        : modelExists(models, initialConversationModel)
          ? initialConversationModel
          : !storedModel && models[0]
            ? { providerId: models[0].providerId, modelId: models[0].modelId }
            : undefined;
      const settings = settingsResult.status === "fulfilled" ? settingsResult.value : undefined;
      const failure = [modelsResult, conversationsResult, settingsResult].find(
        (result) => result.status === "rejected",
      );
      setState((current) => ({
        ...current,
        initialized: true,
        loading: false,
        models,
        selectedModel: current.selectedModel && modelExists(models, current.selectedModel)
          ? current.selectedModel
          : selectedModel,
        modelIssue:
          storedModel && !modelExists(models, storedModel)
            ? "上次选择的模型已不可用，请重新选择。"
            : current.modelIssue,
        conversations:
          conversationsResult.status === "fulfilled"
            ? sortConversationSummaries(conversationsResult.value.items)
            : current.conversations,
        conversationsLoading: false,
        searchSettings: settings,
        webMode: storedWebModeRef.current ?? settings?.defaultWebMode ?? "auto",
        error:
          failure?.status === "rejected"
            ? errorText(failure.reason)
            : available
              ? undefined
              : current.error,
      }));
      if (initialChatIdRef.current && activeIdRef.current === initialChatIdRef.current) {
        await openConversation(initialChatIdRef.current);
      }
    };
    void initialize();
    return () => {
      cancelled = true;
      mountedRef.current = false;
      unsubscribe();
    };
  }, [available, client, handleNotification, openConversation]);

  const selectModel = useCallback((model: ModelSelection) => {
    if (!modelExists(modelsRef.current, model)) {
      setState((current) => ({ ...current, modelIssue: "所选模型已不可用，请重新选择。" }));
      return;
    }
    storeModel(model);
    setState((current) => ({ ...current, selectedModel: model, modelIssue: undefined }));
  }, []);

  const setWebMode = useCallback(
    async (webMode: WebMode) => {
      storedWebModeRef.current = webMode;
      storeWebMode(webMode);
      setState((current) => ({ ...current, webMode }));
      const chatId = activeIdRef.current;
      const conversation = chatId ? cacheRef.current.get(chatId) : undefined;
      if (!chatId || !conversation) return;
      const optimistic: ChatConversation = { ...conversation, webMode, updatedAt: new Date().toISOString() };
      commitConversation(optimistic);
      try {
        const summary = await client.updateConversation(chatId, { webMode });
        setState((current) => ({
          ...current,
          conversations: upsertSummary(current.conversations, summary),
        }));
      } catch (cause) {
        if (mountedRef.current) setState((current) => ({ ...current, error: errorText(cause) }));
      }
    },
    [client, commitConversation],
  );

  const newConversation = useCallback(() => {
    conversationRequestRef.current += 1;
    activeIdRef.current = undefined;
    setState((current) => ({
      ...current,
      activeConversationId: undefined,
      activeConversation: undefined,
      loading: false,
      error: undefined,
    }));
  }, []);

  const sendMessage = useCallback(
    async (input: { text: string; model?: ModelSelection; webMode?: WebMode }) => {
      const text = input.text.trim();
      if (!text) throw new Error("消息不能为空");
      if (sendFlightRef.current) throw new Error("正在发送上一条消息，请稍候。");
      const chatId = activeIdRef.current;
      const conversation = chatId ? cacheRef.current.get(chatId) : undefined;
      const running = conversation?.turns.some((turn) =>
        turn.attempts.some(
          (attempt) => attempt.requestId !== undefined && !isTerminalAttempt(attempt),
        ),
      );
      if (running) throw new Error("此对话已有一轮回答正在进行，请先停止或等待完成。");
      const model = input.model ?? state.selectedModel;
      if (!model) throw new Error("请先选择可用模型。");
      if (!modelExists(modelsRef.current, model)) throw new Error("所选模型已不可用，请重新选择。");
      const webMode = input.webMode ?? state.webMode;
      const id = requestId();
      requestsRef.current.set(id, { requestId: id, userText: text, model, webMode });
      sendFlightRef.current = true;
      setState((current) => ({ ...current, sending: true, error: undefined }));
      try {
        const accepted = await client.send({
          requestId: id,
          ...(chatId ? { chatId } : {}),
          text,
          model,
          web: webMode,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        });
        requestsRef.current.set(accepted.requestId, { requestId: accepted.requestId, userText: text, model, webMode });
        if (deletedChatIdsRef.current.has(accepted.chatId)) return accepted;
        const existing = cacheRef.current.get(accepted.chatId);
        const acceptedEvent: ChatEvent = {
          type: "accepted",
          chatId: accepted.chatId,
          turnId: accepted.turnId,
          requestId: accepted.requestId,
          seq: 0,
        };
        if (!sequencesRef.current.has(accepted.requestId)) {
          sequencesRef.current.set(accepted.requestId, { known: true, lastSeq: 0 });
        }
        const next = applyChatEvent(
          existing,
          acceptedEvent,
          contextForEvent(acceptedEvent, existing, requestsRef.current),
        );
        commitConversation(next, !activeIdRef.current);
        setState((current) => ({
          ...current,
          runningRequestIds: current.runningRequestIds.includes(accepted.requestId)
            ? current.runningRequestIds
            : [...current.runningRequestIds, accepted.requestId],
        }));
        return accepted;
      } catch (cause) {
        requestsRef.current.delete(id);
        const error = chatError(cause);
        if (mountedRef.current) {
          setState((current) => ({ ...current, error: error.message }));
        }
        throw error;
      } finally {
        sendFlightRef.current = false;
        if (mountedRef.current) setState((current) => ({ ...current, sending: false }));
      }
    },
    [client, commitConversation, state.selectedModel, state.webMode],
  );

  const confirmSearch = useCallback(
    async (decision: SearchConfirmationDecision, query?: string) => {
      const pending = state.pendingSearch;
      if (!pending) return;
      await client.confirmSearch(pending.requestId, decision, query?.trim() || pending.query);
      if (decision === "remember") {
        void client.getSearchSettings().then((settings) => {
          if (mountedRef.current) setState((current) => ({ ...current, searchSettings: settings }));
        }).catch(() => undefined);
      }
      if (mountedRef.current) {
        setState((current) => ({
          ...current,
          pendingSearch:
            current.pendingSearch?.requestId === pending.requestId ? undefined : current.pendingSearch,
        }));
      }
    },
    [client, state.pendingSearch],
  );

  const cancel = useCallback(
    async (targetRequestId: string) => {
      await client.cancel(targetRequestId);
    },
    [client],
  );

  const retry = useCallback(
    async (
      chatId: string,
      turnId: string,
      mode: "retry" | "model-only" | "web",
    ): Promise<ChatAccepted> => {
      const conversation = cacheRef.current.get(chatId);
      const turn = conversation?.turns.find((candidate) => candidate.id === turnId);
      if (!turn) throw new Error("找不到要重试的轮次。");
      if (sendFlightRef.current) throw new Error("正在发送另一轮回答，请稍候。");
      if (
        conversation?.turns.some((candidate) =>
          candidate.attempts.some((attempt) => !isTerminalAttempt(attempt)),
        )
      ) {
        throw new Error("此对话已有一轮回答正在进行。");
      }
      const model = state.selectedModel ?? turn.attempts.at(-1)?.model ?? conversation?.model;
      if (!model) throw new Error("请先选择可用模型。");
      const webMode = mode === "model-only" ? "off" : mode === "web" ? "always" : state.webMode;
      sendFlightRef.current = true;
      setState((current) => ({ ...current, sending: true, error: undefined }));
      try {
        const accepted = await client.retry(chatId, turnId, mode);
        requestsRef.current.set(accepted.requestId, {
          requestId: accepted.requestId,
          userText: turn.userText,
          model,
          webMode,
        });
        const latest = cacheRef.current.get(chatId);
        const event: ChatEvent = {
          type: "accepted",
          chatId: accepted.chatId,
          turnId: accepted.turnId,
          requestId: accepted.requestId,
          seq: 0,
        };
        if (!sequencesRef.current.has(accepted.requestId)) {
          sequencesRef.current.set(accepted.requestId, { known: true, lastSeq: 0 });
        }
        commitConversation(
          applyChatEvent(latest, event, contextForEvent(event, latest, requestsRef.current)),
          false,
        );
        setState((current) => ({
          ...current,
          runningRequestIds: current.runningRequestIds.includes(accepted.requestId)
            ? current.runningRequestIds
            : [...current.runningRequestIds, accepted.requestId],
        }));
        return accepted;
      } catch (cause) {
        const error = chatError(cause);
        if (mountedRef.current) setState((current) => ({ ...current, error: error.message }));
        throw error;
      } finally {
        sendFlightRef.current = false;
        if (mountedRef.current) setState((current) => ({ ...current, sending: false }));
      }
    },
    [client, commitConversation, state.selectedModel, state.webMode],
  );

  const updateConversation = useCallback(
    async (
      chatId: string,
      patch: { title?: string; pinned?: boolean; archived?: boolean; webMode?: WebMode },
    ) => {
      const summary = await client.updateConversation(chatId, patch);
      const previous = cacheRef.current.get(chatId);
      const conversation: ChatConversation = previous
        ? { ...previous, ...patch, updatedAt: summary.updatedAt }
        : {
            id: summary.id,
            title: summary.title,
            createdAt: summary.createdAt,
            updatedAt: summary.updatedAt,
            pinned: summary.pinned,
            archived: summary.archived,
            webMode: summary.webMode,
            turns: [],
          };
      commitConversation(conversation, false);
      return summary;
    },
    [client, commitConversation],
  );

  const deleteConversation = useCallback(
    async (chatId: string) => {
      deletedChatIdsRef.current.add(chatId);
      try {
        await client.deleteConversation(chatId);
      } catch (cause) {
        deletedChatIdsRef.current.delete(chatId);
        throw cause;
      }
      const deletedConversation = cacheRef.current.get(chatId);
      const deletedRequestIds = new Set(
        deletedConversation?.turns.flatMap((turn) => turn.attempts.map((attempt) => attempt.requestId)) ?? [],
      );
      cacheRef.current.delete(chatId);
      if (activeIdRef.current === chatId) activeIdRef.current = undefined;
      setState((current) => ({
        ...current,
        conversations: removeSummary(current.conversations, chatId),
        archivedConversations: removeSummary(current.archivedConversations, chatId),
        activeConversationId:
          current.activeConversationId === chatId ? undefined : current.activeConversationId,
        activeConversation:
          current.activeConversationId === chatId ? undefined : current.activeConversation,
        runningRequestIds: current.runningRequestIds.filter((id) => !deletedRequestIds.has(id)),
      }));
      deletedCallbackRef.current?.(chatId);
    },
    [client],
  );

  const updateSearchSettings = useCallback(async (update: SearchSettingsUpdate) => {
    const settings = await client.updateSearchSettings(update);
    if (mountedRef.current) {
      setState((current) => ({
        ...current,
        searchSettings: settings,
        webMode:
          update.defaultWebMode && !current.activeConversationId
            ? update.defaultWebMode
            : current.webMode,
      }));
    }
    return settings;
  }, [client]);

  const saveStandaloneSearchCredential = useCallback(async (
    service: SearchServiceId,
    apiKey: string,
  ) => {
    const settings = await client.saveStandaloneSearchCredential(service, apiKey);
    if (mountedRef.current) {
      setState((current) => ({ ...current, searchSettings: settings }));
    }
    return settings;
  }, [client]);

  const deleteStandaloneSearchCredential = useCallback(async (service: SearchServiceId) => {
    const settings = await client.deleteStandaloneSearchCredential(service);
    if (mountedRef.current) {
      setState((current) => ({ ...current, searchSettings: settings }));
    }
    return settings;
  }, [client]);

  const testSearch = useCallback(async (): Promise<SearchTestResult> => client.testSearch(), [client]);
  const testModel = useCallback(
    async (providerId: string, modelId: string) => client.testModel(providerId, modelId),
    [client],
  );
  const clearError = useCallback(() => setState((current) => ({ ...current, error: undefined })), []);

  const activeAttempt = useMemo(() => findActiveAttempt(state.activeConversation), [state.activeConversation]);
  const runningRequestIdForChat = useCallback(
    (chatId: string | undefined) => {
      if (!chatId) return undefined;
      return state.runningRequestIds.find((id) => {
        const conversation = cacheRef.current.get(chatId);
        return conversation?.turns.some((turn) =>
          turn.attempts.some((attempt) => attempt.requestId === id && !isTerminalAttempt(attempt)),
        );
      });
    },
    [state.runningRequestIds],
  );

  const latestSource = useMemo<ChatSourceSnapshot | undefined>(() => {
    const turns = [...(state.activeConversation?.turns ?? [])].reverse();
    for (const turn of turns) {
      const attempts = [...turn.attempts].reverse();
      for (const attempt of attempts) {
        if (attempt.status !== "done" || attempt.sources.length === 0) continue;
        const prepared = prepareCitationSource(attempt.text);
        const index = buildCitationIndex(prepared.source, attempt.sources);
        const sources = index.numbered.map(({ source }) => source);
        if (sources.length === 0) continue;
        return {
          turnId: turn.id,
          attemptId: attempt.requestId,
          sources,
          citedIds: sources.map((source) => source.id),
          searchedAt: attempt.searchedAt,
          searchCount: attempt.searchCount,
          query: state.searchDetails[attempt.requestId]?.queries.at(-1),
        };
      }
    }
    return undefined;
  }, [state.activeConversation, state.searchDetails]);

  const sourceSnapshotFor = useCallback(
    (turnId: string, attemptId: string): ChatSourceSnapshot | undefined => {
      const turn = state.activeConversation?.turns.find((candidate) => candidate.id === turnId);
      const attempt = turn?.attempts.find((candidate) => candidate.requestId === attemptId);
      if (!attempt || attempt.sources.length === 0) return undefined;
      const prepared = prepareCitationSource(attempt.text);
      const index = buildCitationIndex(prepared.source, attempt.sources);
      const sources = index.numbered.map(({ source }) => source);
      return {
        turnId,
        attemptId,
        sources,
        citedIds: sources.map((source) => source.id),
        searchedAt: attempt.searchedAt,
        searchCount: attempt.searchCount,
        query: state.searchDetails[attemptId]?.queries.at(-1),
      };
    },
    [state.activeConversation, state.searchDetails],
  );

  return {
    ...state,
    activeAttempt,
    latestSource,
    actions: {
      refreshConversations,
      openConversation,
      newConversation,
      sendMessage,
      confirmSearch,
      cancel,
      retry,
      updateConversation,
      deleteConversation,
      selectModel,
      setWebMode,
      refreshSearchSettings,
      updateSearchSettings,
      saveStandaloneSearchCredential,
      deleteStandaloneSearchCredential,
      testSearch,
      testModel,
      clearError,
      runningRequestIdForChat,
      sourceSnapshotFor,
    },
  };
}

export type ChatController = ReturnType<typeof useChatController>;
