import { describe, expect, it } from "vitest";
import { DEFAULT_LAYOUT, loadLayout, saveLayout, type LayoutState } from "./layout";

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
});
