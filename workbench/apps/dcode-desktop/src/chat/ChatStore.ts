import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, readdir, rename, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import type {
  ChatAttempt,
  ChatConversation,
  ChatConversationPage,
  ChatConversationSummary,
  ChatError,
  ChatSource,
  ChatTurn,
  ModelSelection,
  WebMode,
} from "./types";

const DOCUMENT_VERSION = 1;
const CHECKPOINT_DELAY_MS = 150;
const PREVIEW_LENGTH = 160;
const TITLE_LENGTH = 24;
const CHAT_ID_PATTERN = /^chat_[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const TERMINAL_STATUSES = new Set<ChatAttempt["status"]>([
  "done",
  "cancelled",
  "error",
  "interrupted",
]);

interface ConversationDocument {
  version: number;
  conversation: ChatConversation;
}

interface ChatIndexEntry extends ChatConversationSummary {
  searchText: string;
}

interface ChatIndexDocument {
  version: number;
  conversations: ChatIndexEntry[];
}

export interface ChatStoreDiagnostic {
  code: "invalid_json" | "invalid_schema" | "duplicate_id" | "read_failed";
  file: string;
  message: string;
}

interface PendingFlush {
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: unknown) => void;
}

interface ChatState {
  id: string;
  file: string;
  conversation: ChatConversation;
  generation: number;
  queue: Promise<void>;
  dirty: boolean;
  timer?: ReturnType<typeof setTimeout>;
  pending?: PendingFlush;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isChatId(value: unknown): value is string {
  return typeof value === "string" && CHAT_ID_PATTERN.test(value);
}

function isIsoTimestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    ISO_TIMESTAMP_PATTERN.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

function isIsoDateOrTimestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    ((ISO_DATE_PATTERN.test(value) && Number.isFinite(Date.parse(value))) ||
      isIsoTimestamp(value))
  );
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isWebMode(value: unknown): value is WebMode {
  return value === "auto" || value === "always" || value === "off";
}

function isModelSelection(value: unknown): value is ModelSelection {
  return (
    isRecord(value) &&
    typeof value.providerId === "string" &&
    typeof value.modelId === "string"
  );
}

function isChatSource(value: unknown): value is ChatSource {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.url === "string" &&
    typeof value.title === "string" &&
    typeof value.domain === "string" &&
    typeof value.snippet === "string" &&
    (value.evidence === undefined || typeof value.evidence === "string") &&
    (value.publishedAt === undefined || isIsoDateOrTimestamp(value.publishedAt)) &&
    isIsoTimestamp(value.retrievedAt)
  );
}

function isChatError(value: unknown): value is ChatError {
  return (
    isRecord(value) &&
    typeof value.code === "string" &&
    typeof value.message === "string" &&
    typeof value.retryable === "boolean" &&
    (value.phase === "search" ||
      value.phase === "model" ||
      value.phase === "storage" ||
      value.phase === "validation")
  );
}

function isChatAttempt(value: unknown): value is ChatAttempt {
  return (
    isRecord(value) &&
    typeof value.requestId === "string" &&
    (value.status === "accepted" ||
      value.status === "confirming" ||
      value.status === "searching" ||
      value.status === "streaming" ||
      value.status === "done" ||
      value.status === "cancelled" ||
      value.status === "error" ||
      value.status === "interrupted") &&
    typeof value.text === "string" &&
    isIsoTimestamp(value.createdAt) &&
    (value.completedAt === undefined || isIsoTimestamp(value.completedAt)) &&
    isModelSelection(value.model) &&
    isWebMode(value.webMode) &&
    Array.isArray(value.sources) &&
    value.sources.every(isChatSource) &&
    isStringArray(value.citedIds) &&
    (value.searchedAt === undefined || isIsoTimestamp(value.searchedAt)) &&
    typeof value.searchCount === "number" &&
    Number.isInteger(value.searchCount) &&
    value.searchCount >= 0 &&
    (value.error === undefined || isChatError(value.error))
  );
}

function isChatTurn(value: unknown): value is ChatTurn {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.userText !== "string" ||
    !isIsoTimestamp(value.createdAt) ||
    !Array.isArray(value.attempts) ||
    !value.attempts.every(isChatAttempt) ||
    (value.activeAttemptId !== undefined && typeof value.activeAttemptId !== "string")
  ) {
    return false;
  }

  const attemptIds = new Set<string>();
  for (const attempt of value.attempts) {
    if (attemptIds.has(attempt.requestId)) return false;
    attemptIds.add(attempt.requestId);
  }
  return value.activeAttemptId === undefined || attemptIds.has(value.activeAttemptId);
}

function isChatConversation(value: unknown): value is ChatConversation {
  if (
    !isRecord(value) ||
    !isChatId(value.id) ||
    typeof value.title !== "string" ||
    !isIsoTimestamp(value.createdAt) ||
    !isIsoTimestamp(value.updatedAt) ||
    typeof value.pinned !== "boolean" ||
    typeof value.archived !== "boolean" ||
    !isWebMode(value.webMode) ||
    (value.model !== undefined && !isModelSelection(value.model)) ||
    !Array.isArray(value.turns) ||
    !value.turns.every(isChatTurn)
  ) {
    return false;
  }

  const turnIds = new Set<string>();
  for (const turn of value.turns) {
    if (turnIds.has(turn.id)) return false;
    turnIds.add(turn.id);
  }
  return true;
}

function isConversationDocument(value: unknown): value is ConversationDocument {
  return (
    isRecord(value) &&
    value.version === DOCUMENT_VERSION &&
    isChatConversation(value.conversation)
  );
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/gu, " ").trim();
}

function truncateCodePoints(value: string, length: number): string {
  const points = Array.from(value);
  return points.length <= length ? value : points.slice(0, length).join("");
}

function isTerminal(status: ChatAttempt["status"]): boolean {
  return TERMINAL_STATUSES.has(status);
}

function buildIndexEntry(conversation: ChatConversation): ChatIndexEntry {
  const searchParts: string[] = [conversation.title];
  let messageCount = conversation.turns.length;
  let preview = "";

  for (const turn of conversation.turns) {
    searchParts.push(turn.userText);
    for (const attempt of turn.attempts) {
      searchParts.push(attempt.text);
      if (attempt.text.trim().length > 0) messageCount += 1;
    }
  }

  outer: for (let turnIndex = conversation.turns.length - 1; turnIndex >= 0; turnIndex -= 1) {
    const turn = conversation.turns[turnIndex];
    for (let attemptIndex = turn.attempts.length - 1; attemptIndex >= 0; attemptIndex -= 1) {
      const text = normalizeWhitespace(turn.attempts[attemptIndex].text);
      if (text) {
        preview = truncateCodePoints(text, PREVIEW_LENGTH);
        break outer;
      }
    }
    const userText = normalizeWhitespace(turn.userText);
    if (userText) {
      preview = truncateCodePoints(userText, PREVIEW_LENGTH);
      break;
    }
  }

  return {
    id: conversation.id,
    title: conversation.title,
    preview,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    pinned: conversation.pinned,
    archived: conversation.archived,
    webMode: conversation.webMode,
    messageCount,
    searchText: searchParts.map(normalizeWhitespace).filter(Boolean).join("\n").toLowerCase(),
  };
}

function compareEntries(left: ChatIndexEntry, right: ChatIndexEntry): number {
  if (left.pinned !== right.pinned) return left.pinned ? -1 : 1;
  const byUpdatedAt = Date.parse(right.updatedAt) - Date.parse(left.updatedAt);
  return byUpdatedAt || left.id.localeCompare(right.id);
}

function nonNegativeInteger(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.trunc(value));
}

const RENAME_RETRY_DELAYS_MS = [20, 40, 60, 100, 150, 200, 300, 400];

async function renameWithRetry(source: string, destination: string): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await rename(source, destination);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      const retryable = code === "EPERM" || code === "EBUSY" || code === "EACCES";
      if (!retryable || attempt >= RENAME_RETRY_DELAYS_MS.length) throw error;
      await new Promise((resolve) => setTimeout(resolve, RENAME_RETRY_DELAYS_MS[attempt]));
    }
  }
}

async function writeJsonAtomic(file: string, value: unknown): Promise<void> {
  const data = `${JSON.stringify(value, null, 2)}\n`;
  const temp = `${file}.${process.pid}.${randomUUID()}.tmp`;
  try {
    const handle = await open(temp, "wx", 0o600);
    try {
      await handle.writeFile(data, "utf8");
      await handle.sync();
    } finally {
      await handle.close();
    }
    await renameWithRetry(temp, file);
  } finally {
    await rm(temp, { force: true }).catch(() => undefined);
  }
}

export class ChatStore {
  private readonly rootDir: string;
  private readonly conversationsDir: string;
  private readonly indexFile: string;
  private readonly conversations = new Map<string, ChatState>();
  private readonly index = new Map<string, ChatIndexEntry>();
  private diagnosticList: ChatStoreDiagnostic[] = [];
  private indexQueue: Promise<void> = Promise.resolve();
  private initPromise: Promise<void> | null = null;
  private closePromise: Promise<void> | null = null;
  private initialized = false;
  private closing = false;

  constructor(rootDir: string) {
    this.rootDir = resolve(rootDir);
    this.conversationsDir = join(this.rootDir, "conversations");
    this.indexFile = join(this.rootDir, "index.json");
  }

  init(): Promise<void> {
    if (this.closing) return Promise.reject(new Error("ChatStore is closed"));
    if (this.initialized) return Promise.resolve();
    if (this.initPromise) return this.initPromise;

    this.initPromise = this.initialize().catch((error: unknown) => {
      this.initPromise = null;
      throw error;
    });
    return this.initPromise;
  }

  async list(
    input: { query?: string; archived?: boolean; limit?: number; offset?: number } = {},
  ): Promise<ChatConversationPage> {
    this.requireInitialized();
    const query = normalizeWhitespace(input.query ?? "").toLowerCase();
    const archived = input.archived === true;
    const matches = [...this.index.values()].filter(
      (entry) => entry.archived === archived && (!query || entry.searchText.includes(query)),
    );
    matches.sort(compareEntries);

    const total = matches.length;
    const offset = nonNegativeInteger(input.offset, 0);
    const limit = nonNegativeInteger(input.limit, total);
    const items = matches.slice(offset, offset + limit).map((entry) => {
      const { searchText: _searchText, ...summary } = entry;
      return clone(summary);
    });
    return { items, total };
  }

  async get(chatId: string): Promise<ChatConversation> {
    this.requireInitialized();
    const state = this.conversations.get(chatId);
    if (!state) throw new Error(`Conversation not found: ${chatId}`);
    return clone(state.conversation);
  }

  async createAccepted(input: {
    requestId: string;
    text: string;
    model: ModelSelection;
    web: WebMode;
    now?: string;
  }): Promise<{ conversation: ChatConversation; turnId: string }> {
    this.requireInitialized();
    const now = input.now ?? new Date().toISOString();
    if (!isIsoTimestamp(now)) throw new Error("Invalid conversation timestamp");

    const chatId = `chat_${randomUUID()}`;
    const turnId = randomUUID();
    const conversation: ChatConversation = {
      id: chatId,
      title: truncateCodePoints(input.text, TITLE_LENGTH),
      createdAt: now,
      updatedAt: now,
      pinned: false,
      archived: false,
      webMode: input.web,
      model: clone(input.model),
      turns: [
        {
          id: turnId,
          userText: input.text,
          createdAt: now,
          activeAttemptId: input.requestId,
          attempts: [
            {
              requestId: input.requestId,
              status: "accepted",
              text: "",
              createdAt: now,
              model: clone(input.model),
              webMode: input.web,
              sources: [],
              citedIds: [],
              searchCount: 0,
            },
          ],
        },
      ],
    };

    const state: ChatState = {
      id: chatId,
      file: this.conversationFile(chatId),
      conversation,
      generation: 0,
      queue: Promise.resolve(),
      dirty: true,
    };
    this.conversations.set(chatId, state);
    this.refreshIndexEntry(state);

    try {
      await this.requestFlush(state, true);
      return { conversation: clone(conversation), turnId };
    } catch (error) {
      if (this.conversations.get(chatId) === state) {
        state.generation += 1;
        if (state.timer) clearTimeout(state.timer);
        this.conversations.delete(chatId);
        this.index.delete(chatId);
        await rm(state.file, { force: true }).catch(() => undefined);
        await this.persistIndex().catch(() => undefined);
      }
      throw error;
    }
  }

  async appendAccepted(
    chatId: string,
    input: {
      requestId: string;
      text: string;
      model: ModelSelection;
      web: WebMode;
      now?: string;
    },
  ): Promise<{ conversation: ChatConversation; turnId: string }> {
    this.requireInitialized();
    const state = this.conversations.get(chatId);
    if (!state) throw new Error(`Conversation not found: ${chatId}`);
    const now = input.now ?? new Date().toISOString();
    if (!isIsoTimestamp(now)) throw new Error("Invalid conversation timestamp");

    const turnId = randomUUID();
    const previousUpdatedAt = state.conversation.updatedAt;
    const previousModel = state.conversation.model === undefined
      ? undefined
      : clone(state.conversation.model);
    const previousWebMode = state.conversation.webMode;
    state.conversation.turns.push({
      id: turnId,
      userText: input.text,
      createdAt: now,
      activeAttemptId: input.requestId,
      attempts: [
        {
          requestId: input.requestId,
          status: "accepted",
          text: "",
          createdAt: now,
          model: clone(input.model),
          webMode: input.web,
          sources: [],
          citedIds: [],
          searchCount: 0,
        },
      ],
    });
    state.conversation.model = clone(input.model);
    state.conversation.webMode = input.web;
    state.conversation.updatedAt = now;
    state.dirty = true;
    this.refreshIndexEntry(state);
    try {
      await this.requestFlush(state, true);
    } catch (error) {
      await this.rollbackFailedAppend(state, () => {
        const turnIndex = state.conversation.turns.findIndex((turn) => turn.id === turnId);
        if (turnIndex >= 0) state.conversation.turns.splice(turnIndex, 1);
        if (state.conversation.updatedAt === now) {
          state.conversation.updatedAt = previousUpdatedAt;
          state.conversation.webMode = previousWebMode;
          if (previousModel === undefined) delete state.conversation.model;
          else state.conversation.model = previousModel;
        }
      });
      throw error;
    }

    if (this.conversations.get(chatId) !== state) {
      throw new Error(`Conversation not found: ${chatId}`);
    }
    return { conversation: clone(state.conversation), turnId };
  }

  async appendAttempt(
    chatId: string,
    turnId: string,
    input: { requestId: string; model: ModelSelection; web: WebMode; now?: string },
  ): Promise<ChatAttempt> {
    this.requireInitialized();
    const state = this.conversations.get(chatId);
    if (!state) throw new Error(`Conversation not found: ${chatId}`);
    const turn = state.conversation.turns.find((candidate) => candidate.id === turnId);
    if (!turn) throw new Error(`Conversation turn not found: ${turnId}`);
    const now = input.now ?? new Date().toISOString();
    if (!isIsoTimestamp(now)) throw new Error("Invalid conversation timestamp");

    const existing = turn.attempts.find((attempt) => attempt.requestId === input.requestId);
    if (existing) return clone(existing);

    const attempt: ChatAttempt = {
      requestId: input.requestId,
      status: "accepted",
      text: "",
      createdAt: now,
      model: clone(input.model),
      webMode: input.web,
      sources: [],
      citedIds: [],
      searchCount: 0,
    };
    const previousUpdatedAt = state.conversation.updatedAt;
    const previousActiveAttemptId = turn.activeAttemptId;
    turn.attempts.push(attempt);
    turn.activeAttemptId = attempt.requestId;
    state.conversation.updatedAt = now;
    state.dirty = true;
    this.refreshIndexEntry(state);
    try {
      await this.requestFlush(state, true);
    } catch (error) {
      await this.rollbackFailedAppend(state, () => {
        const attemptIndex = turn.attempts.findIndex(
          (candidate) => candidate.requestId === input.requestId,
        );
        if (attemptIndex >= 0) turn.attempts.splice(attemptIndex, 1);
        if (turn.activeAttemptId === input.requestId) {
          if (previousActiveAttemptId === undefined) delete turn.activeAttemptId;
          else turn.activeAttemptId = previousActiveAttemptId;
        }
        if (state.conversation.updatedAt === now) {
          state.conversation.updatedAt = previousUpdatedAt;
        }
      });
      throw error;
    }

    if (this.conversations.get(chatId) !== state) {
      throw new Error(`Conversation not found: ${chatId}`);
    }
    return clone(attempt);
  }

  saveAttempt(chatId: string, turnId: string, attempt: ChatAttempt): Promise<void> {
    this.requireInitialized();
    const state = this.conversations.get(chatId);
    if (!state) return Promise.reject(new Error(`Conversation not found: ${chatId}`));
    if (!isChatAttempt(attempt)) return Promise.reject(new Error("Invalid chat attempt"));

    const turn = state.conversation.turns.find((candidate) => candidate.id === turnId);
    if (!turn) return Promise.reject(new Error(`Conversation turn not found: ${turnId}`));

    const attemptIndex = turn.attempts.findIndex(
      (candidate) => candidate.requestId === attempt.requestId,
    );
    const existing = attemptIndex >= 0 ? turn.attempts[attemptIndex] : undefined;
    if (existing && isTerminal(existing.status)) return Promise.resolve();

    const next = clone(attempt);
    if (attemptIndex >= 0) {
      turn.attempts[attemptIndex] = next;
      if (!turn.activeAttemptId) turn.activeAttemptId = next.requestId;
    } else {
      turn.attempts.push(next);
      turn.activeAttemptId = next.requestId;
    }
    state.conversation.updatedAt = new Date().toISOString();
    state.dirty = true;
    this.refreshIndexEntry(state);
    return this.requestFlush(state, false);
  }

  async setTerminal(
    chatId: string,
    turnId: string,
    requestId: string,
    patch: {
      status: "done" | "cancelled" | "error" | "interrupted";
      text?: string;
      completedAt?: string;
      error?: ChatError;
      sources?: ChatSource[];
      citedIds?: string[];
      searchedAt?: string;
      searchCount?: number;
    },
  ): Promise<void> {
    this.requireInitialized();
    const state = this.conversations.get(chatId);
    if (!state) throw new Error(`Conversation not found: ${chatId}`);
    const turn = state.conversation.turns.find((candidate) => candidate.id === turnId);
    if (!turn) throw new Error(`Conversation turn not found: ${turnId}`);
    const attempt = turn.attempts.find((candidate) => candidate.requestId === requestId);
    if (!attempt) throw new Error(`Conversation attempt not found: ${requestId}`);
    if (isTerminal(attempt.status)) return;
    if (patch.completedAt !== undefined && !isIsoTimestamp(patch.completedAt)) {
      throw new Error("Invalid completion timestamp");
    }
    if (patch.searchedAt !== undefined && !isIsoTimestamp(patch.searchedAt)) {
      throw new Error("Invalid search timestamp");
    }
    if (
      patch.searchCount !== undefined &&
      (!Number.isInteger(patch.searchCount) || patch.searchCount < 0)
    ) {
      throw new Error("Invalid search count");
    }
    if (patch.citedIds !== undefined && !isStringArray(patch.citedIds)) {
      throw new Error("Invalid cited source ids");
    }
    if (patch.error !== undefined && !isChatError(patch.error)) {
      throw new Error("Invalid chat error");
    }
    if (
      patch.sources !== undefined &&
      (!Array.isArray(patch.sources) || !patch.sources.every(isChatSource))
    ) {
      throw new Error("Invalid chat sources");
    }

    const now = new Date().toISOString();
    attempt.status = patch.status;
    attempt.completedAt = patch.completedAt ?? now;
    if (patch.text !== undefined) attempt.text = patch.text;
    if (patch.error !== undefined) attempt.error = clone(patch.error);
    if (patch.sources !== undefined) attempt.sources = clone(patch.sources);
    if (patch.citedIds !== undefined) attempt.citedIds = clone(patch.citedIds);
    if (patch.searchedAt !== undefined) attempt.searchedAt = patch.searchedAt;
    if (patch.searchCount !== undefined) attempt.searchCount = patch.searchCount;
    state.conversation.updatedAt = now;
    state.dirty = true;
    this.refreshIndexEntry(state);
    await this.requestFlush(state, true);
  }

  async updateConversation(
    chatId: string,
    patch: {
      title?: string;
      pinned?: boolean;
      archived?: boolean;
      webMode?: WebMode;
      model?: ModelSelection;
    },
  ): Promise<ChatConversationSummary> {
    this.requireInitialized();
    const state = this.conversations.get(chatId);
    if (!state) throw new Error(`Conversation not found: ${chatId}`);

    if (patch.title !== undefined) state.conversation.title = patch.title;
    if (patch.pinned !== undefined) state.conversation.pinned = patch.pinned;
    if (patch.archived !== undefined) state.conversation.archived = patch.archived;
    if (patch.webMode !== undefined) state.conversation.webMode = patch.webMode;
    if (patch.model !== undefined) state.conversation.model = clone(patch.model);
    state.conversation.updatedAt = new Date().toISOString();
    state.dirty = true;
    this.refreshIndexEntry(state);
    await this.requestFlush(state, true);

    if (this.conversations.get(chatId) !== state) {
      throw new Error(`Conversation not found: ${chatId}`);
    }
    const { searchText: _searchText, ...summary } = this.index.get(chatId)!;
    return clone(summary);
  }

  async deleteConversation(chatId: string): Promise<void> {
    this.requireInitialized();
    if (!isChatId(chatId)) throw new Error(`Conversation not found: ${chatId}`);

    const state = this.conversations.get(chatId);
    this.index.delete(chatId);
    if (!state) {
      await rm(this.conversationFile(chatId), { force: true });
      await this.persistIndex();
      return;
    }

    state.generation += 1;
    if (state.timer) clearTimeout(state.timer);
    state.timer = undefined;
    const pending = state.pending;
    state.pending = undefined;
    state.dirty = false;
    this.conversations.delete(chatId);

    const task = state.queue.then(async () => {
      await rm(state.file, { force: true });
      await this.persistIndex();
    });
    state.queue = task.catch(() => undefined);
    try {
      await task;
      pending?.resolve();
    } catch (error) {
      pending?.reject(error);
      throw error;
    }
  }

  diagnostics(): ChatStoreDiagnostic[] {
    return this.diagnosticList.map((diagnostic) => ({ ...diagnostic }));
  }

  close(): Promise<void> {
    if (this.closePromise) return this.closePromise;
    this.closing = true;
    this.closePromise = this.flushAll();
    return this.closePromise;
  }

  private async initialize(): Promise<void> {
    this.conversations.clear();
    this.index.clear();
    this.diagnosticList = [];

    await mkdir(this.rootDir, { recursive: true, mode: 0o700 });
    await mkdir(this.conversationsDir, { recursive: true, mode: 0o700 });
    const entries = await readdir(this.conversationsDir, { withFileTypes: true });
    entries.sort((left, right) => left.name.localeCompare(right.name));
    const repairedAt = new Date().toISOString();

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
      const fileId = entry.name.slice(0, -".json".length);
      if (!isChatId(fileId)) continue;

      let raw: string;
      try {
        raw = await readFile(join(this.conversationsDir, entry.name), "utf8");
      } catch {
        this.diagnosticList.push({
          code: "read_failed",
          file: entry.name,
          message: "Conversation document could not be read.",
        });
        continue;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(raw) as unknown;
      } catch {
        this.diagnosticList.push({
          code: "invalid_json",
          file: entry.name,
          message: "Conversation document is not valid JSON.",
        });
        continue;
      }
      if (!isConversationDocument(parsed)) {
        this.diagnosticList.push({
          code: "invalid_schema",
          file: entry.name,
          message: "Conversation document failed schema validation.",
        });
        continue;
      }

      const conversation = parsed.conversation;
      const id = fileId.toLowerCase();
      if (conversation.id.toLowerCase() !== id) {
        this.diagnosticList.push({
          code: "invalid_schema",
          file: entry.name,
          message: "Conversation document id does not match its filename.",
        });
        continue;
      }
      if (this.conversations.has(id)) {
        this.diagnosticList.push({
          code: "duplicate_id",
          file: entry.name,
          message: "Conversation document duplicates an already loaded id.",
        });
        continue;
      }

      conversation.id = id;
      let repaired = false;
      for (const turn of conversation.turns) {
        for (const attempt of turn.attempts) {
          if (isTerminal(attempt.status)) continue;
          attempt.status = "interrupted";
          attempt.completedAt = repairedAt;
          repaired = true;
        }
      }
      if (repaired) {
        conversation.updatedAt = repairedAt;
        await writeJsonAtomic(join(this.conversationsDir, entry.name), {
          version: DOCUMENT_VERSION,
          conversation,
        } satisfies ConversationDocument);
      }

      const state: ChatState = {
        id,
        file: join(this.conversationsDir, entry.name),
        conversation,
        generation: 0,
        queue: Promise.resolve(),
        dirty: false,
      };
      this.conversations.set(id, state);
      this.index.set(id, buildIndexEntry(conversation));
    }

    await writeJsonAtomic(this.indexFile, this.indexDocument());
    this.initialized = true;
  }

  private requireInitialized(): void {
    if (this.closing) throw new Error("ChatStore is closed");
    if (!this.initialized) throw new Error("ChatStore is not initialized");
  }

  private conversationFile(chatId: string): string {
    return join(this.conversationsDir, `${chatId}.json`);
  }

  private isCurrent(state: ChatState, generation: number): boolean {
    return state.generation === generation && this.conversations.get(state.id) === state;
  }

  private refreshIndexEntry(state: ChatState): void {
    this.index.set(state.id, buildIndexEntry(state.conversation));
  }

  private async rollbackFailedAppend(state: ChatState, rollback: () => void): Promise<void> {
    if (!this.isCurrent(state, state.generation)) return;
    rollback();
    state.dirty = true;
    this.refreshIndexEntry(state);
    await this.requestFlush(state, true).catch(() => undefined);
  }

  private indexDocument(): ChatIndexDocument {
    return {
      version: DOCUMENT_VERSION,
      conversations: [...this.index.values()].sort(compareEntries).map(clone),
    };
  }

  private persistIndex(): Promise<void> {
    const task = this.indexQueue.then(async () => {
      await writeJsonAtomic(this.indexFile, this.indexDocument());
    });
    this.indexQueue = task.catch(() => undefined);
    return task;
  }

  private ensurePending(state: ChatState): PendingFlush {
    if (state.pending) return state.pending;
    let resolvePromise!: () => void;
    let rejectPromise!: (error: unknown) => void;
    const promise = new Promise<void>((resolvePromiseFn, rejectPromiseFn) => {
      resolvePromise = resolvePromiseFn;
      rejectPromise = rejectPromiseFn;
    });
    state.pending = { promise, resolve: resolvePromise, reject: rejectPromise };
    return state.pending;
  }

  private requestFlush(state: ChatState, immediate: boolean): Promise<void> {
    const generation = state.generation;
    if (!this.isCurrent(state, generation)) return Promise.resolve();
    const pending = this.ensurePending(state);
    if (state.timer) clearTimeout(state.timer);
    state.timer = undefined;

    if (immediate || this.closing) {
      this.startFlush(state, generation);
    } else {
      state.timer = setTimeout(() => {
        state.timer = undefined;
        this.startFlush(state, generation);
      }, CHECKPOINT_DELAY_MS);
    }
    return pending.promise;
  }

  private startFlush(state: ChatState, generation: number): void {
    const pending = state.pending;
    if (!pending) return;
    state.pending = undefined;

    if (!this.isCurrent(state, generation) || !state.dirty) {
      pending.resolve();
      return;
    }

    state.dirty = false;
    const snapshot = clone(state.conversation);
    const task = state.queue.then(async () => {
      if (!this.isCurrent(state, generation)) return;
      await writeJsonAtomic(state.file, {
        version: DOCUMENT_VERSION,
        conversation: snapshot,
      } satisfies ConversationDocument);
      await this.persistIndex();
    });
    state.queue = task.catch(() => undefined);

    void task.then(
      () => {
        if (!this.isCurrent(state, generation)) {
          pending.resolve();
          return;
        }
        if (state.dirty) this.requestFlush(state, this.closing);
        else pending.resolve();
      },
      (error: unknown) => {
        if (this.isCurrent(state, generation)) state.dirty = true;
        pending.reject(error);
      },
    );
  }

  private async flushAll(): Promise<void> {
    if (this.initPromise) await this.initPromise.catch(() => undefined);

    let failure: unknown;
    let failed = false;
    for (let round = 0; round < 2; round += 1) {
      const waits: Promise<void>[] = [];
      let hasWork = false;
      for (const state of this.conversations.values()) {
        if (state.timer) clearTimeout(state.timer);
        state.timer = undefined;
        if (state.dirty || state.pending) {
          hasWork = true;
          const pending = this.ensurePending(state);
          this.startFlush(state, state.generation);
          waits.push(pending.promise);
        }
        waits.push(state.queue);
      }
      if (!hasWork) break;

      const results = await Promise.allSettled(waits);
      for (const result of results) {
        if (result.status === "rejected" && !failed) {
          failure = result.reason;
          failed = true;
        }
      }
      if (failed) break;
      const hasMore = [...this.conversations.values()].some(
        (state) => state.dirty || state.pending !== undefined || state.timer !== undefined,
      );
      if (!hasMore) break;
    }

    for (const state of this.conversations.values()) {
      if (state.timer) clearTimeout(state.timer);
      state.timer = undefined;
    }
    await this.indexQueue;
    if (failed) throw failure;
  }
}
