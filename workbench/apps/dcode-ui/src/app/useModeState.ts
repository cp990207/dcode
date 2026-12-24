import { useCallback, useEffect, useRef, useState, type SetStateAction } from "react";
import { onUiStorageFailure, uiStorage } from "../zcode/storage";
import {
  MODE_STORAGE_KEY,
  canPersistDraft,
  draftKey,
  loadModeState,
  saveModeState,
  updateDraft,
  updateModeUi,
  type Mode,
} from "./modeState";

export interface UseModeStateOptions {
  mode: Mode;
  scopeId: string | null;
  sessionId: string;
  fallbackCollapsed: boolean;
}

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
  const key = draftKey([mode, scopeId, sessionId]);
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
        const key = draftKey([mode, scopeId, sessionId]);
        const value = typeof draft === "function" ? draft(current.drafts[key] ?? "") : draft;
        return updateDraft(current, [mode, scopeId, sessionId], value);
      });
    },
    [mode, scopeId, sessionId],
  );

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
    collapsed: state.modes[mode].sidebarCollapsed,
    setCollapsed,
    query: state.modes[mode].sessionQuery,
    setQuery,
    activeMode: state.activeMode,
    setActiveMode,
    persistenceError,
  };
}
