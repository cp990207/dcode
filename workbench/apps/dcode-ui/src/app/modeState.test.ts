// @vitest-environment jsdom

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_MODE_STATE,
  MODE_STORAGE_KEY,
  draftKey,
  loadModeState,
  saveModeState,
  updateDraft,
  updateModeUi,
  type DraftKey,
  type ModeState,
} from "./modeState";
import { useModeState } from "./useModeState";
import { saveLayout } from "./layout";

function memoryStorage(initial?: string, key = "dcode-layout"): Storage {
  const values = new Map<string, string>();
  if (initial !== undefined) values.set(key, initial);
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, value),
  };
}

function storedState(target: Storage): ModeState {
  return loadModeState(target);
}

describe("mode state persistence", () => {
  it("returns fresh defaults without storage or data", () => {
    expect(loadModeState()).toEqual(DEFAULT_MODE_STATE);
    expect(loadModeState(memoryStorage())).toEqual(DEFAULT_MODE_STATE);
    expect(loadModeState()).not.toBe(loadModeState());
  });

  it("round-trips active mode, per-mode UI, drafts, and legacy layout fields", () => {
    const target = memoryStorage();
    let state = loadModeState(target);
    state = { ...state, activeMode: "chat" };
    state = updateModeUi(state, "chat", { sidebarCollapsed: true, sessionQuery: "today" });
    state = updateDraft(state, ["code", "/projects/alpha", "session-1"], "code draft");
    state = updateDraft(state, ["chat", null, "chat-1"], "chat draft");
    state = updateDraft(state, ["work", "/projects/alpha", "task-1"], "work draft");
    saveModeState(target, state);

    expect(storedState(target)).toEqual(state);
    expect(storedState(target).collapsed).toBe(true);
    expect(storedState(target).tab).toBe("chat");
  });

  it("isolates drafts across all three modes", () => {
    let state = loadModeState(memoryStorage());
    state = updateDraft(state, ["code", "/project", "shared"], "code only");
    state = updateDraft(state, ["chat", "/project", "shared"], "chat only");
    state = updateDraft(state, ["work", "/project", "shared"], "work only");

    expect(state.drafts[draftKey(["code", "/project", "shared"])]).toBe("code only");
    expect(state.drafts[draftKey(["chat", "/project", "shared"])]).toBe("chat only");
    expect(state.drafts[draftKey(["work", "/project", "shared"])]).toBe("work only");
  });

  it("isolates drafts for different projects and sessions in the same mode", () => {
    let state = loadModeState(memoryStorage());
    state = updateDraft(state, ["code", "/project/a", "session-1"], "project a");
    state = updateDraft(state, ["code", "/project/b", "session-1"], "project b");
    state = updateDraft(state, ["code", "/project/a", "session-2"], "session 2");

    expect(state.drafts[draftKey(["code", "/project/a", "session-1"])]).toBe("project a");
    expect(state.drafts[draftKey(["code", "/project/b", "session-1"])]).toBe("project b");
    expect(state.drafts[draftKey(["code", "/project/a", "session-2"])]).toBe("session 2");
  });

  it("builds unambiguous keys and accepts tuple or positional arguments", () => {
    const tuple: DraftKey = ["code", "/project|a", "session"];
    expect(draftKey(tuple)).toBe(draftKey("code", "/project|a", "session"));
    expect(draftKey(tuple)).not.toBe(draftKey(["code", "/project", "a|session"]));
    expect(JSON.parse(draftKey(tuple))).toEqual(tuple);
  });

  it("updates only the selected mode UI without mutating the input", () => {
    const state = loadModeState(memoryStorage());
    const next = updateModeUi(state, "work", { sidebarCollapsed: true, sessionQuery: "task" });

    expect(next).not.toBe(state);
    expect(next.modes.work).toEqual({ sidebarCollapsed: true, sessionQuery: "task" });
    expect(next.modes.code).toEqual(state.modes.code);
    expect(next.modes.chat).toEqual(state.modes.chat);
    expect(state.modes.work).toEqual(DEFAULT_MODE_STATE.modes.work);
  });

  it("ignores malformed JSON and non-object data", () => {
    expect(loadModeState(memoryStorage("{not json"))).toEqual(DEFAULT_MODE_STATE);
    expect(loadModeState(memoryStorage("42"))).toEqual(DEFAULT_MODE_STATE);
    expect(loadModeState(memoryStorage("null"))).toEqual(DEFAULT_MODE_STATE);
    expect(loadModeState(memoryStorage("[]"))).toEqual(DEFAULT_MODE_STATE);
  });

  it("sanitizes illegal fields and draft entries", () => {
    const validKey = draftKey(["chat", null, "chat-1"]);
    const target = memoryStorage(
      JSON.stringify({
        activeMode: "invalid",
        collapsed: "yes",
        tab: "invalid",
        apiKey: "secret",
        modes: {
          code: { sidebarCollapsed: "yes", sessionQuery: 42, toolLogs: ["secret"] },
          chat: null,
          work: { sidebarCollapsed: true, sessionQuery: "valid" },
        },
        drafts: {
          [validKey]: "keep me",
          [draftKey(["code", "/project", "session-1"])]: 42,
          "not-a-draft-key": "drop me",
        },
        attachments: [{ body: "secret" }],
      }),
    );

    const state = loadModeState(target);
    expect(state.activeMode).toBe("code");
    expect(state.collapsed).toBe(false);
    expect(state.tab).toBe("chat");
    expect(state.modes).toEqual({
      code: { sidebarCollapsed: false, sessionQuery: "" },
      chat: { sidebarCollapsed: false, sessionQuery: "" },
      work: { sidebarCollapsed: true, sessionQuery: "valid" },
    });
    expect(state.drafts).toEqual({ [validKey]: "keep me" });
  });

  it("migrates the legacy layout into Code while preserving collapsed and tab", () => {
    const state = loadModeState(memoryStorage(JSON.stringify({ collapsed: true, tab: "trace" })));

    expect(state.activeMode).toBe("code");
    expect(state.modes.code).toEqual({ sidebarCollapsed: true, sessionQuery: "" });
    expect(state.modes.chat).toEqual(DEFAULT_MODE_STATE.modes.chat);
    expect(state.modes.work).toEqual(DEFAULT_MODE_STATE.modes.work);
    expect(state.collapsed).toBe(true);
    expect(state.tab).toBe("trace");
  });

  it("migrates the legacy layout into an independent storage key", () => {
    const legacy = JSON.stringify({ collapsed: true, tab: "trace" });
    const target = memoryStorage(legacy);
    let state = loadModeState(target);
    expect(state.activeMode).toBe("code");
    expect(state.collapsed).toBe(true);
    expect(state.tab).toBe("trace");

    state = updateDraft(state, ["code", "/project", "session-1"], "persisted draft");
    saveModeState(target, state);

    expect(MODE_STORAGE_KEY).toBe("dcode-mode-state:v1");
    expect(target.getItem("dcode-layout")).toBe(legacy);
    expect(target.getItem(MODE_STORAGE_KEY)).not.toBeNull();

    saveLayout(target, { collapsed: false, tab: "settings" });
    expect(loadModeState(target)).toEqual(state);
  });

  it("prefers an existing mode state over the legacy layout", () => {
    const target = memoryStorage(JSON.stringify({ collapsed: true, tab: "trace" }));
    const state = updateDraft(loadModeState(target), ["chat", null, "chat-1"], "modern draft");
    saveModeState(target, { ...state, activeMode: "chat" });
    saveLayout(target, { collapsed: false, tab: "settings" });

    expect(loadModeState(target).activeMode).toBe("chat");
    expect(loadModeState(target).drafts[draftKey(["chat", null, "chat-1"])]).toBe("modern draft");
  });

  it("persists only the supported preference shape", () => {
    const target = memoryStorage();
    const state = updateDraft(loadModeState(target), ["code", "/project", "session-1"], "draft");
    const polluted = {
      ...state,
      apiKey: "secret-key",
      attachments: [{ body: "attachment-body" }],
      toolLogs: ["tool-log"],
      modes: {
        ...state.modes,
        code: { ...state.modes.code, apiKey: "nested-secret" },
      },
    } as ModeState;

    saveModeState(target, polluted);
    const raw = target.getItem(MODE_STORAGE_KEY) ?? "";
    expect(raw).not.toContain("secret-key");
    expect(raw).not.toContain("nested-secret");
    expect(raw).not.toContain("attachment-body");
    expect(raw).not.toContain("tool-log");
    expect(JSON.parse(raw)).toEqual(state);
  });

  it("deletes empty drafts instead of retaining unbounded empty keys", () => {
    let state = loadModeState(memoryStorage());
    state = updateDraft(state, ["code", "/project", "session"], "hello");
    state = updateDraft(state, ["code", "/project", "session"], "");
    expect(state.drafts[draftKey(["code", "/project", "session"])]).toBeUndefined();
  });

  it("bounds persisted draft count and serialized bytes below the desktop storage limit", () => {
    let state = loadModeState(memoryStorage());
    for (let index = 0; index < 260; index += 1) {
      state = updateDraft(state, ["code", "/project", `session-${index}`], "x".repeat(4096));
    }
    const target = memoryStorage();
    saveModeState(target, state);
    const persisted = loadModeState(target);
    expect(Object.keys(persisted.drafts).length).toBeLessThanOrEqual(200);
    const bytes = new TextEncoder().encode(JSON.stringify(persisted)).length;
    expect(bytes).toBeLessThanOrEqual(240 * 1024);
  });

  it("keeps an oversized active draft in memory while excluding it from durable storage", () => {
    const target = memoryStorage();
    let state = loadModeState(target);
    const huge = "x".repeat(220 * 1024 + 1);
    state = updateDraft(state, ["code", "/project", "session"], huge);
    expect(state.drafts[draftKey(["code", "/project", "session"])]?.length).toBe(huge.length);
    saveModeState(target, state);
    expect(loadModeState(target).drafts[draftKey(["code", "/project", "session"])]).toBeUndefined();
  });

  it("survives storage read and write failures", () => {
    const unreadable = {
      getItem: () => {
        throw new Error("blocked");
      },
    };
    const unwritable = {
      setItem: () => {
        throw new Error("blocked");
      },
    };

    expect(loadModeState(unreadable)).toEqual(DEFAULT_MODE_STATE);
    expect(() => saveModeState(unwritable, DEFAULT_MODE_STATE)).not.toThrow();
  });
});

describe("useModeState", () => {
  let container: HTMLDivElement;
  let root: Root;
  let current: ReturnType<typeof useModeState>;

  function Harness(props: Parameters<typeof useModeState>[0]) {
    current = useModeState(props);
    return null;
  }

  function render(props: Parameters<typeof useModeState>[0]) {
    act(() => root.render(createElement(Harness, props)));
  }

  function flushPersistence() {
    act(() => vi.advanceTimersByTime(300));
  }

  beforeEach(() => {
    vi.useFakeTimers();
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal("localStorage", memoryStorage());
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("uses fallbackCollapsed for a fresh mode and persists setter changes", () => {
    render({ mode: "code", scopeId: "/project", sessionId: "new", fallbackCollapsed: true });
    expect(current.collapsed).toBe(true);
    expect(current.activeMode).toBe("code");

    act(() => current.setDraft("hello"));
    act(() => current.setQuery("session"));
    act(() => current.setCollapsed(false));

    flushPersistence();
    const state = loadModeState(globalThis.localStorage);
    expect(state.drafts[draftKey(["code", "/project", "new"])]).toBe("hello");
    expect(state.modes.code).toEqual({ sidebarCollapsed: false, sessionQuery: "session" });
  });

  it("supports functional draft and sidebar updates", () => {
    render({ mode: "code", scopeId: "/project", sessionId: "new", fallbackCollapsed: false });
    act(() => current.setDraft("hello"));
    act(() => current.setDraft((value) => `${value} world`));
    act(() => current.setCollapsed((value) => !value));

    flushPersistence();
    const state = loadModeState(globalThis.localStorage);
    expect(state.drafts[draftKey(["code", "/project", "new"])]).toBe("hello world");
    expect(state.modes.code.sidebarCollapsed).toBe(true);
  });

  it("never copies an old draft into a newly selected key", () => {
    render({ mode: "code", scopeId: "/project/a", sessionId: "session-1", fallbackCollapsed: false });
    const setOldDraft = current.setDraft;
    act(() => setOldDraft("code draft"));

    render({ mode: "chat", scopeId: "/project/a", sessionId: "session-1", fallbackCollapsed: false });
    expect(current.draft).toBe("");
    act(() => current.setDraft("chat draft"));

    render({ mode: "work", scopeId: "/project/b", sessionId: "task-1", fallbackCollapsed: false });
    expect(current.draft).toBe("");
    act(() => current.setDraft("work draft"));

    act(() => setOldDraft("late code draft"));
    expect(current.draft).toBe("work draft");

    render({ mode: "code", scopeId: "/project/a", sessionId: "session-1", fallbackCollapsed: false });
    expect(current.draft).toBe("late code draft");

    flushPersistence();
    const state = loadModeState(globalThis.localStorage);
    expect(state.drafts[draftKey(["chat", "/project/a", "session-1"])]).toBe("chat draft");
    expect(state.drafts[draftKey(["work", "/project/b", "task-1"])]).toBe("work draft");
  });

  it("persists active mode changes and restores per-mode sidebar/query state", () => {
    render({ mode: "code", scopeId: null, sessionId: "new", fallbackCollapsed: false });
    act(() => current.setQuery("code query"));
    act(() => current.setCollapsed(true));
    act(() => current.setActiveMode("work"));
    expect(current.activeMode).toBe("work");

    render({ mode: "work", scopeId: null, sessionId: "new", fallbackCollapsed: false });
    expect(current.query).toBe("");
    expect(current.collapsed).toBe(false);
    act(() => current.setQuery("work query"));
    act(() => current.setCollapsed(true));

    render({ mode: "code", scopeId: null, sessionId: "new", fallbackCollapsed: false });
    expect(current.query).toBe("code query");
    expect(current.collapsed).toBe(true);
  });
});
