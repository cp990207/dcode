import { DEFAULT_LAYOUT, type LayoutView } from "./layout";

export type Mode = "code" | "chat" | "work";
export type DraftKey = [mode: Mode, scopeId: string | null, sessionId: string];

export interface ModeUiState {
  sidebarCollapsed: boolean;
  sessionQuery: string;
  /** Chat-only fields are optional so older persisted layouts remain compatible. */
  activeChatId?: string | null;
  readingPositions?: Record<string, number>;
}

export interface ModeState {
  activeMode: Mode;
  modes: Record<Mode, ModeUiState>;
  drafts: Record<string, string>;
  // Legacy layout fields remain in the payload for migration compatibility.
  collapsed: boolean;
  tab: LayoutView;
}

export const MODE_STORAGE_KEY = "dcode-mode-state:v1";
const LEGACY_LAYOUT_STORAGE_KEY = "dcode-layout";

const MODES: Mode[] = ["code", "chat", "work"];
const LAYOUT_VIEWS: LayoutView[] = ["chat", "trace", "context", "mcp", "settings"];
const MAX_DRAFTS = 200;
const MAX_DRAFT_BYTES = 220 * 1024;

export const DEFAULT_MODE_STATE: ModeState = {
  activeMode: "code",
  modes: {
    code: { sidebarCollapsed: false, sessionQuery: "" },
    chat: { sidebarCollapsed: false, sessionQuery: "" },
    work: { sidebarCollapsed: false, sessionQuery: "" },
  },
  drafts: {},
  collapsed: false,
  tab: DEFAULT_LAYOUT.tab,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeReadingPositions(value: unknown): Record<string, number> | undefined {
  if (!isRecord(value)) return undefined;
  const positions: Record<string, number> = {};
  for (const [chatId, top] of Object.entries(value)) {
    if (Object.keys(positions).length >= 200) break;
    if (
      chatId.length > 0 &&
      chatId.length <= 128 &&
      typeof top === "number" &&
      Number.isFinite(top) &&
      top >= 0 &&
      top <= 1_000_000_000
    ) {
      positions[chatId] = top;
    }
  }
  return positions;
}

function isMode(value: unknown): value is Mode {
  return value === "code" || value === "chat" || value === "work";
}

function isLayoutView(value: unknown): value is LayoutView {
  return LAYOUT_VIEWS.includes(value as LayoutView);
}

function defaultModeState(): ModeState {
  return {
    ...DEFAULT_MODE_STATE,
    modes: {
      code: { ...DEFAULT_MODE_STATE.modes.code },
      chat: { ...DEFAULT_MODE_STATE.modes.chat },
      work: { ...DEFAULT_MODE_STATE.modes.work },
    },
    drafts: {},
  };
}

function draftStorageCost(key: string, value: string): number {
  const encoder = new TextEncoder();
  return encoder.encode(JSON.stringify(key)).length + encoder.encode(JSON.stringify(value)).length + 4;
}

export function canPersistDraft(key: string, value: string): boolean {
  return draftStorageCost(key, value) <= MAX_DRAFT_BYTES;
}

function trimDrafts(drafts: Record<string, string>): Record<string, string> {
  const kept: Array<[string, string]> = [];
  let bytes = 2;
  for (const [key, value] of Object.entries(drafts).reverse()) {
    if (kept.length >= MAX_DRAFTS) break;
    const cost = draftStorageCost(key, value);
    if (bytes + cost > MAX_DRAFT_BYTES) continue;
    kept.push([key, value]);
    bytes += cost;
  }
  return Object.fromEntries(kept.reverse());
}

export function draftKey(key: DraftKey): string;
export function draftKey(mode: Mode, scopeId: string | null, sessionId: string): string;
export function draftKey(
  modeOrKey: Mode | DraftKey,
  scopeId?: string | null,
  sessionId?: string,
): string {
  const key: DraftKey = Array.isArray(modeOrKey)
    ? modeOrKey
    : [modeOrKey, scopeId ?? null, sessionId ?? ""];
  return JSON.stringify(key);
}

function normalizedDraftKey(value: string): string | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      !Array.isArray(parsed) ||
      parsed.length !== 3 ||
      !isMode(parsed[0]) ||
      !(typeof parsed[1] === "string" || parsed[1] === null) ||
      typeof parsed[2] !== "string"
    ) {
      return null;
    }
    return draftKey([parsed[0], parsed[1], parsed[2]]);
  } catch {
    return null;
  }
}

function normalizeModeState(
  input: unknown,
  fallbackCollapsed?: Partial<Record<Mode, boolean>>,
): ModeState {
  const state = defaultModeState();
  if (!isRecord(input)) {
    for (const mode of MODES) {
      if (typeof fallbackCollapsed?.[mode] === "boolean") {
        state.modes[mode].sidebarCollapsed = fallbackCollapsed[mode];
      }
    }
    state.collapsed = state.modes[state.activeMode].sidebarCollapsed;
    return state;
  }

  state.activeMode = isMode(input.activeMode) ? input.activeMode : "code";
  state.tab = isLayoutView(input.tab) ? input.tab : DEFAULT_LAYOUT.tab;

  const storedModes = isRecord(input.modes) ? input.modes : null;
  for (const mode of MODES) {
    const stored = storedModes && isRecord(storedModes[mode]) ? storedModes[mode] : null;
    const fallback = fallbackCollapsed?.[mode];
    const storedActiveChatId = stored?.activeChatId;
    const readingPositions = normalizeReadingPositions(stored?.readingPositions);
    state.modes[mode] = {
      sidebarCollapsed:
        typeof stored?.sidebarCollapsed === "boolean"
          ? stored.sidebarCollapsed
          : typeof fallback === "boolean"
            ? fallback
            : false,
      sessionQuery: typeof stored?.sessionQuery === "string" ? stored.sessionQuery : "",
      ...(typeof storedActiveChatId === "string" && storedActiveChatId.length > 0
        ? { activeChatId: storedActiveChatId.slice(0, 128) }
        : storedActiveChatId === null
          ? { activeChatId: null }
          : {}),
      ...(readingPositions !== undefined ? { readingPositions } : {}),
    };
  }

  // The pre-mode layout stored one sidebar flag. It belongs to Code, the
  // original mode, and must remain effective after the first migration.
  if (!storedModes && !isMode(input.activeMode) && typeof input.collapsed === "boolean") {
    state.modes.code.sidebarCollapsed = input.collapsed;
  }

  if (isRecord(input.drafts)) {
    for (const [storedKey, draft] of Object.entries(input.drafts)) {
      const key = normalizedDraftKey(storedKey);
      if (key !== null && typeof draft === "string") state.drafts[key] = draft;
    }
    state.drafts = trimDrafts(state.drafts);
  }

  state.collapsed = state.modes[state.activeMode].sidebarCollapsed;
  return state;
}

export function loadModeState(
  storage?: Pick<Storage, "getItem">,
  fallbackCollapsed?: Partial<Record<Mode, boolean>>,
): ModeState {
  if (!storage) return normalizeModeState(null, fallbackCollapsed);
  try {
    const raw = storage.getItem(MODE_STORAGE_KEY);
    if (raw !== null) {
      return normalizeModeState(JSON.parse(raw), fallbackCollapsed);
    }
    const legacy = storage.getItem(LEGACY_LAYOUT_STORAGE_KEY);
    return normalizeModeState(legacy === null ? null : JSON.parse(legacy), fallbackCollapsed);
  } catch {
    return normalizeModeState(null, fallbackCollapsed);
  }
}

export function saveModeState(
  storage: Pick<Storage, "setItem"> | undefined,
  state: ModeState,
): void {
  if (!storage) return;
  try {
    // Normalization is also a whitelist: unknown preference fields, attachment
    // bodies, tool logs, and credentials never enter durable UI storage.
    storage.setItem(MODE_STORAGE_KEY, JSON.stringify(normalizeModeState(state)));
  } catch {
    /* ignore quota/security errors */
  }
}

export function updateDraft(state: ModeState, key: DraftKey, draft: string): ModeState {
  if (typeof draft !== "string") return state;
  const drafts = { ...state.drafts };
  const normalizedKey = draftKey(key);
  delete drafts[normalizedKey];
  if (draft.length > 0) drafts[normalizedKey] = draft;
  return {
    ...state,
    drafts,
  };
}

export function removeChatState(state: ModeState, chatId: string): ModeState {
  const drafts = { ...state.drafts };
  delete drafts[draftKey(["chat", null, chatId])];
  const readingPositions = { ...state.modes.chat.readingPositions };
  delete readingPositions[chatId];
  return {
    ...state,
    drafts,
    modes: {
      ...state.modes,
      chat: {
        ...state.modes.chat,
        activeChatId:
          state.modes.chat.activeChatId === chatId ? null : state.modes.chat.activeChatId,
        readingPositions,
      },
    },
  };
}

export function updateModeUi(
  state: ModeState,
  mode: Mode,
  update: Partial<ModeUiState>,
): ModeState {
  if (!isMode(mode)) return state;
  const current = state.modes[mode];
  const next: ModeUiState = {
    sidebarCollapsed:
      typeof update.sidebarCollapsed === "boolean"
        ? update.sidebarCollapsed
        : current.sidebarCollapsed,
    sessionQuery: typeof update.sessionQuery === "string" ? update.sessionQuery : current.sessionQuery,
  };
  if (current.activeChatId !== undefined || update.activeChatId !== undefined) {
    next.activeChatId =
      typeof update.activeChatId === "string"
        ? update.activeChatId.slice(0, 128)
        : update.activeChatId === null
          ? null
          : current.activeChatId;
  }
  if (current.readingPositions !== undefined || update.readingPositions !== undefined) {
    next.readingPositions = {
      ...current.readingPositions,
      ...update.readingPositions,
    };
  }
  return {
    ...state,
    modes: {
      ...state.modes,
      [mode]: next,
    },
    collapsed: mode === state.activeMode ? next.sidebarCollapsed : state.collapsed,
  };
}
