import { afterEach, describe, expect, it, vi } from "vitest";
import { recordEvent } from "../app/diagnostics";
import { onUiStorageFailure, uiStorage } from "./storage";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("desktop UI storage", () => {
  it("uses localStorage when no desktop bridge exists", () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("localStorage", memoryStorage());
    uiStorage.setItem("dcode-test", "web");
    expect(uiStorage.getItem("dcode-test")).toBe("web");
  });

  it("prefers main-process storage and migrates a legacy origin value once", () => {
    const local = memoryStorage();
    const durable = new Map<string, string>([["dcode-existing", "durable"]]);
    local.setItem("dcode-existing", "stale");
    local.setItem("dcode-legacy", "migrate-me");
    vi.stubGlobal("localStorage", local);
    vi.stubGlobal("window", {
      dcodeDesktop: {
        getStorageItem: (key: string) => durable.get(key) ?? null,
        setStorageItem: (key: string, value: string) => {
          durable.set(key, value);
          return true;
        },
        removeStorageItem: (key: string) => durable.delete(key),
      },
    });

    expect(uiStorage.getItem("dcode-existing")).toBe("durable");
    expect(uiStorage.getItem("dcode-legacy")).toBe("migrate-me");
    expect(durable.get("dcode-legacy")).toBe("migrate-me");
  });

  it("reports durable write failures while keeping the browser fallback usable", () => {
    const local = memoryStorage();
    const failures: string[] = [];
    const unsubscribe = onUiStorageFailure(({ operation, key }) => failures.push(`${operation}:${key}`));
    vi.stubGlobal("localStorage", local);
    vi.stubGlobal("window", {
      dcodeDesktop: {
        getStorageItem: () => null,
        setStorageItem: () => false,
        removeStorageItem: () => false,
      },
    });

    try {
      uiStorage.setItem("dcode-test", "fallback");
      expect(local.getItem("dcode-test")).toBe("fallback");
      uiStorage.removeItem("dcode-test");
      expect(failures).toEqual(["set:dcode-test", "remove:dcode-test"]);
    } finally {
      unsubscribe();
    }
  });

  it("does not recurse when diagnostics persist through the same failing adapter", () => {
    const local = memoryStorage();
    let durableWrites = 0;
    const unsubscribe = onUiStorageFailure(() => {
      recordEvent({ kind: "error", message: "UI 状态保存失败" });
    });
    vi.stubGlobal("localStorage", local);
    vi.stubGlobal("window", {
      dcodeDesktop: {
        getStorageItem: () => null,
        setStorageItem: () => {
          durableWrites += 1;
          return false;
        },
        removeStorageItem: () => false,
      },
    });

    try {
      uiStorage.setItem("dcode-test", "fallback");
      // One original write plus one best-effort diagnostic write; the reentrant
      // report is suppressed instead of recursively retrying forever.
      expect(durableWrites).toBe(2);
      expect(local.getItem("dcode-diagnostics:v1")).toContain("UI 状态保存失败");
    } finally {
      unsubscribe();
    }
  });

  it("removes both durable and browser copies", () => {
    const local = memoryStorage();
    const durable = new Map<string, string>([["dcode-test", "value"]]);
    local.setItem("dcode-test", "value");
    vi.stubGlobal("localStorage", local);
    vi.stubGlobal("window", {
      dcodeDesktop: {
        getStorageItem: (key: string) => durable.get(key) ?? null,
        setStorageItem: (key: string, value: string) => durable.set(key, value),
        removeStorageItem: (key: string) => durable.delete(key),
      },
    });

    uiStorage.removeItem("dcode-test");
    expect(durable.has("dcode-test")).toBe(false);
    expect(local.getItem("dcode-test")).toBeNull();
  });
});
