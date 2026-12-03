import { describe, expect, it } from "vitest";
import {
  ACCESS_MODES,
  accessModeInfo,
  normalizeAccessMode,
  readPreferredAccessMode,
  savePreferredAccessMode,
} from "./accessModes";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe("accessModes", () => {
  it("exposes the four requested modes in order", () => {
    expect(ACCESS_MODES.map((mode) => mode.id)).toEqual(["plan", "build", "guarded", "yolo"]);
    expect(ACCESS_MODES.map((mode) => mode.label)).toEqual([
      "计划模式",
      "变更前确认",
      "自主模式",
      "完全访问",
    ]);
    expect(ACCESS_MODES.find((mode) => mode.id === "yolo")?.confirm).toBe(true);
  });

  it("normalizes core/history values without inventing modes", () => {
    expect(normalizeAccessMode("plan")).toBe("plan");
    expect(normalizeAccessMode("guarded")).toBe("guarded");
    expect(normalizeAccessMode("auto")).toBe("guarded");
    expect(normalizeAccessMode("bypassPermissions")).toBe("yolo");
    expect(normalizeAccessMode("full-access")).toBe("yolo");
    expect(normalizeAccessMode("edit")).toBe("build");
    expect(normalizeAccessMode("acceptEdits")).toBe("build");
    expect(normalizeAccessMode("nonsense")).toBe("build");
    expect(normalizeAccessMode(undefined)).toBe("build");
  });

  it("falls back to build info for unknown ids", () => {
    expect(accessModeInfo("build").label).toBe("变更前确认");
  });

  it("persists preference per workspace", () => {
    const storage = memoryStorage();
    savePreferredAccessMode(storage, "D:/work/a", "guarded");
    savePreferredAccessMode(storage, "D:/work/b", "yolo");
    expect(readPreferredAccessMode(storage, "D:/work/a")).toBe("guarded");
    expect(readPreferredAccessMode(storage, "D:/work/b")).toBe("yolo");
    expect(readPreferredAccessMode(storage, "D:/work/c")).toBeUndefined();
    expect(readPreferredAccessMode(storage, "D:/work/a")).toBe("guarded");
  });

  it("ignores corrupt or unsupported stored values", () => {
    const corrupt = memoryStorage({ "dcode-access-mode:v1:D:/work/a": "{nope" });
    expect(readPreferredAccessMode(corrupt, "D:/work/a")).toBeUndefined();

    const unsupported = memoryStorage({
      "dcode-access-mode:v1:D:/work/a": JSON.stringify({ mode: "auto" }),
    });
    expect(readPreferredAccessMode(unsupported, "D:/work/a")).toBeUndefined();
  });

  it("survives storage errors", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readPreferredAccessMode(broken, "D:/work/a")).toBeUndefined();
    expect(() => savePreferredAccessMode(broken, "D:/work/a", "plan")).not.toThrow();
  });
});
