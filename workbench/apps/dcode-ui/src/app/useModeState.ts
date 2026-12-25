import { useCallback, useEffect, useRef, useState, type SetStateAction } from "react";
import { onUiStorageFailure, uiStorage } from "../zcode/storage";
import {
  MODE_STORAGE_KEY,
  canPersistDraft,
  draftKey,
  loadModeState,
  removeChatState,
  saveModeState,
  updateDraft,
  updateModeUi,
  type DraftKey,
  type Mode,
} from "./modeState";

export interface UseModeStateOptions {
  mode: Mode;
  scopeId: string | null;
  /** Fallback session ID. Chat resolves its persisted activeChatId at read/update time. */
  sessionId: string;
  fallbackCollapsed: boolean;
}

const EMPTY_READING_POSITIONS: Record<string, number> = {};

export function useModeState({
  mode,
  scopeId,
  sessionId,
  fallbackCollapsed,
}: UseModeStateOptions) {
  const [state, setState] = useState(() => {
    const loaded = loadModeState(uiStorage, { [mode]: fallbackCollapsed });
    return {
      ...loaded,
      activeMode: mode,
      collapsed: loaded.modes[mode].sidebarCollapsed,
    };
  });
  const activeChatId = mode === "chat" ? state.modes.chat.activeChatId ?? null : null;
  const key = draftKey([mode, scopeId, activeChatId ?? sessionId]);
  const previousKeyRef = useRef(key);
  const stateRef = useRef(state);
  stateRef.current = state;
  const [persistenceError, setPersistenceError] = useState(false);

  useEffect(() => {
    if (previousKeyRef.current === key) return;
    previousKeyRef.current = key;
    // Drafts are already stored by their full key. Switching only moves the
    // active key; it never copies the previous draft into the new session.
    setState((current) => ({
      ...current,
      activeMode: mode,
      collapsed: current.modes[mode].sidebarCollapsed,
    }));
  }, [key, mode]);

  useEffect(() => {
    const activeDraft = state.drafts[key] ?? "";
    setPersistenceError(!canPersistDraft(key, activeDraft));
    const timer = window.setTimeout(() => saveModeState(uiStorage, state), 250);
    return () => window.clearTimeout(timer);
  }, [key, state]);

  useEffect(() => {
    const flush = () => saveModeState(uiStorage, stateRef.current);
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      flush();
    };
  }, []);

  useEffect(() => onUiStorageFailure((failure) => {
    if (failure.key === MODE_STORAGE_KEY) setPersistenceError(true);
  }), []);

  const setDraft = useCallback(
    (draft: SetStateAction<string>) => {
      setState((current) => {
        const targetSessionId =
          mode === "chat" ? current.modes.chat.activeChatId ?? sessionId : sessionId;
        const targetKey = draftKey([mode, scopeId, targetSessionId]);
        const value = typeof draft === "function" ? draft(current.drafts[targetKey] ?? "") : draft;
        return updateDraft(current, [mode, scopeId, targetSessionId], value);
      });
    },
    [mode, scopeId, sessionId],
  );

  const setDraftForKey = useCallback((target: DraftKey, value: string) => {
    setState((current) => updateDraft(current, target, value));
  }, []);

  const setActiveChatId = useCallback((chatId: string | null) => {
    setState((current) => updateModeUi(current, "chat", { activeChatId: chatId }));
  }, []);

  const setReadingPosition = useCallback((chatId: string, top: number) => {
    if (!chatId || !Number.isFinite(top) || top < 0) return;
    setState((current) =>
      updateModeUi(current, "chat", {
        readingPositions: { [chatId]: Math.min(Math.round(top), 1_000_000_000) },
      }),
    );
  }, []);

  const clearChatState = useCallback((chatId: string) => {
    setState((current) => removeChatState(current, chatId));
  }, []);

  const setCollapsed = useCallback(
    (collapsed: SetStateAction<boolean>) => {
      setState((current) => updateModeUi(current, mode, {
        sidebarCollapsed: typeof collapsed === "function" ? collapsed(current.modes[mode].sidebarCollapsed) : collapsed,
      }));
    },
    [mode],
  );

  const setQuery = useCallback(
    (query: string) => {
      setState((current) => updateModeUi(current, mode, { sessionQuery: query }));
    },
    [mode],
  );

  const setActiveMode = useCallback((activeMode: Mode) => {
    setState((current) => ({
      ...current,
      activeMode,
      collapsed: current.modes[activeMode].sidebarCollapsed,
    }));
  }, []);

  return {
    draft: state.drafts[key] ?? "",
    setDraft,
    setDraftForKey,
    activeChatId,
    setActiveChatId,
    readingPositions: state.modes.chat.readingPositions ?? EMPTY_READING_POSITIONS,
    setReadingPosition,
    clearChatState,
    collapsed: state.modes[mode].sidebarCollapsed,
    setCollapsed,
    query: state.modes[mode].sessionQuery,
    setQuery,
    activeMode: state.activeMode,
    setActiveMode,
    persistenceError,
  };
}
