import type {
  ChatAttempt,
  ChatConversation,
  ChatConversationSummary,
  ChatEvent,
  ChatSource,
  ModelSelection,
  WebMode,
} from "./types";

export const TERMINAL_ATTEMPT_STATUSES = new Set<ChatAttempt["status"]>([
  "done",
  "cancelled",
  "error",
  "interrupted",
]);

export function isTerminalAttempt(attempt: ChatAttempt | undefined): boolean {
  return Boolean(attempt && TERMINAL_ATTEMPT_STATUSES.has(attempt.status));
}

export function temporaryChatTitle(text: string): string {
  const compact = text.replace(/\s+/g, " ").trim();
  return Array.from(compact).slice(0, 24).join("") || "新对话";
}

export function conversationSummary(conversation: ChatConversation): ChatConversationSummary {
  const lastTurn = conversation.turns.at(-1);
  const lastAttempt = lastTurn?.attempts.at(-1);
  return {
    id: conversation.id,
    title: conversation.title,
    preview: `${lastTurn?.userText ?? ""} ${lastAttempt?.text ?? ""}`
      .replace(/\s+/g, " ")
      .trim()
      .slice(-240),
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    pinned: conversation.pinned,
    archived: conversation.archived,
    webMode: conversation.webMode,
    messageCount: conversation.turns.length * 2,
  };
}

export function sortConversationSummaries(
  conversations: ChatConversationSummary[],
): ChatConversationSummary[] {
  return [...conversations].sort((left, right) => {
    if (left.pinned !== right.pinned) return left.pinned ? -1 : 1;
    return Date.parse(right.updatedAt) - Date.parse(left.updatedAt);
  });
}

function mergeSources(current: ChatSource[], incoming: ChatSource[]): ChatSource[] {
  const result = [...current];
  const ids = new Set(current.map((source) => source.id));
  const urls = new Set(current.map((source) => source.url));
  for (const source of incoming) {
    if (ids.has(source.id) || urls.has(source.url)) continue;
    ids.add(source.id);
    urls.add(source.url);
    result.push(source);
  }
  return result;
}

export interface ChatEventContext {
  userText?: string;
  model?: ModelSelection;
  webMode?: WebMode;
}

/** Pure event projection shared by live events and snapshot resync. */
export function applyChatEvent(
  current: ChatConversation | undefined,
  event: ChatEvent,
  context: ChatEventContext = {},
): ChatConversation {
  const now = new Date().toISOString();
  const conversation: ChatConversation = current
    ? {
        ...current,
        turns: current.turns.map((turn) => ({
          ...turn,
          attempts: turn.attempts.map((attempt) => ({ ...attempt, sources: [...attempt.sources] })),
        })),
      }
    : {
        id: event.chatId,
        title: temporaryChatTitle(context.userText ?? "新对话"),
        createdAt: now,
        updatedAt: now,
        pinned: false,
        archived: false,
        webMode: context.webMode ?? "auto",
        ...(context.model ? { model: context.model } : {}),
        turns: [],
      };

  conversation.updatedAt = now;
  let turn = conversation.turns.find((candidate) => candidate.id === event.turnId);
  if (!turn) {
    turn = {
      id: event.turnId,
      userText: context.userText ?? "",
      createdAt: now,
      attempts: [],
    };
    conversation.turns.push(turn);
  }
  turn.activeAttemptId = event.requestId;

  let attempt = turn.attempts.find((candidate) => candidate.requestId === event.requestId);
  if (!attempt) {
    attempt = {
      requestId: event.requestId,
      status: "accepted",
      text: "",
      createdAt: now,
      model: context.model ?? conversation.model ?? { providerId: "", modelId: "" },
      webMode: context.webMode ?? conversation.webMode,
      sources: [],
      citedIds: [],
      searchCount: 0,
    };
    turn.attempts.push(attempt);
  }

  switch (event.type) {
    case "accepted":
      // New attempts start accepted; duplicate ACKs must not regress a later phase.
      break;
    case "confirmSearch":
      attempt.status = "confirming";
      break;
    case "searching":
      attempt.status = "searching";
      attempt.searchCount = Math.max(attempt.searchCount, event.attempt);
      break;
    case "results":
      attempt.sources = mergeSources(attempt.sources, event.sources);
      break;
    case "delta":
      attempt.status = "streaming";
      attempt.text += event.text;
      break;
    case "done":
      attempt.status = "done";
      attempt.citedIds = [...event.citedIds];
      attempt.searchCount = event.searchCount;
      attempt.searchedAt = event.searchedAt;
      attempt.completedAt = now;
      break;
    case "cancelled":
      attempt.status = "cancelled";
      attempt.completedAt = now;
      break;
    case "error":
      attempt.status = "error";
      attempt.error = event.error;
      attempt.completedAt = now;
      break;
    case "notice":
      break;
  }

  return conversation;
}

export function activeAttempt(conversation: ChatConversation | undefined) {
  if (!conversation) return undefined;
  for (const turn of conversation.turns) {
    const attempt = turn.attempts.find(
      (candidate) => candidate.requestId === turn.activeAttemptId,
    );
    if (attempt && !isTerminalAttempt(attempt)) return { turn, attempt };
  }
  return undefined;
}

export function conversationHasSources(conversation: ChatConversation | undefined): boolean {
  return Boolean(
    conversation?.turns.some((turn) =>
      turn.attempts.some((attempt) => attempt.sources.length > 0 || attempt.citedIds.length > 0),
    ),
  );
}
