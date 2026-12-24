import { describe, expect, it } from "vitest";
import { DEFAULT_LAYOUT, DEFAULT_SIDEBAR_WIDTH, MAX_SIDEBAR_WIDTH, MIN_SIDEBAR_WIDTH, SIDEBAR_WIDTH_STORAGE_KEY, legacyDetailTab, loadLayout, loadSidebarWidth, normalizeLayoutTab, normalizeSidebarWidth, saveLayout, saveSidebarWidth, type LayoutState } from "./layout";

function storage(initial?: string) {
  let value = initial;
  return {
    getItem: () => value ?? null,
    setItem: (_key: string, next: string) => {
      value = next;
    },
    read: () => value,
  };
}

describe("layout persistence", () => {
  it("returns defaults without storage or data", () => {
    expect(loadLayout()).toEqual(DEFAULT_LAYOUT);
    expect(loadLayout(storage())).toEqual(DEFAULT_LAYOUT);
  });

  it("round-trips a layout", () => {
    const target = storage();
    const state: LayoutState = { collapsed: true, tab: "trace" };
    saveLayout(target, state);
    expect(loadLayout(target)).toEqual(state);
  });

  it("persists the context timeline view", () => {
    const target = storage();
    const state: LayoutState = { collapsed: false, tab: "context" };
    saveLayout(target, state);
    expect(loadLayout(target)).toEqual(state);
  });

  it("falls back to chat for an invalid view", () => {
    expect(loadLayout(storage(JSON.stringify({ collapsed: true, tab: "unknown" })))).toEqual({
      collapsed: true,
      tab: "chat",
    });
  });

  it("ignores invalid JSON and non-object data", () => {
    expect(loadLayout(storage("{not json"))).toEqual(DEFAULT_LAYOUT);
    expect(loadLayout(storage("42"))).toEqual(DEFAULT_LAYOUT);
  });

  it("treats missing booleans as false", () => {
    expect(loadLayout(storage(JSON.stringify({ tab: "mcp" })))).toEqual({
      collapsed: false,
      tab: "mcp",
    });
  });

  it("migrates legacy detail tabs to chat while preserving their drawer target", () => {
    expect(normalizeLayoutTab("trace")).toBe("chat");
    expect(normalizeLayoutTab("context")).toBe("chat");
    expect(normalizeLayoutTab("mcp")).toBe("chat");
    expect(normalizeLayoutTab("settings")).toBe("settings");
    expect(legacyDetailTab("trace")).toBe("trace");
    expect(legacyDetailTab("context")).toBe("context");
    expect(legacyDetailTab("mcp")).toBe("mcp");
    expect(legacyDetailTab("chat")).toBeUndefined();
  });
});

describe("sidebar width persistence", () => {
  it("defaults to 240 and clamps invalid or out-of-range values", () => {
    expect(DEFAULT_SIDEBAR_WIDTH).toBe(240);
    expect(loadSidebarWidth()).toBe(240);
    expect(normalizeSidebarWidth(undefined)).toBe(240);
    expect(normalizeSidebarWidth(null)).toBe(240);
    expect(normalizeSidebarWidth("")).toBe(240);
    expect(normalizeSidebarWidth("not-a-number")).toBe(240);
    expect(normalizeSidebarWidth(100)).toBe(MIN_SIDEBAR_WIDTH);
    expect(normalizeSidebarWidth(999)).toBe(MAX_SIDEBAR_WIDTH);
    expect(normalizeSidebarWidth(333.6)).toBe(334);
  });

  it("round-trips the width under an independent storage key", () => {
    const target = storage();
    saveSidebarWidth(target, 356);
    expect(target.read()).toBe("356");
    expect(loadSidebarWidth(target)).toBe(356);
    expect(SIDEBAR_WIDTH_STORAGE_KEY).toBe("dcode-sidebar-width");
  });

  it("ignores malformed JSON and invalid stored values", () => {
    expect(loadSidebarWidth(storage("{not json"))).toBe(240);
    expect(loadSidebarWidth(storage("42"))).toBe(200);
    expect(loadSidebarWidth(storage("not-a-number"))).toBe(240);
    expect(loadSidebarWidth(storage("380"))).toBe(360);
    expect(loadSidebarWidth(storage("304"))).toBe(240);
  });
});
