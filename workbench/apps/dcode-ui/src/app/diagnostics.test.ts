import { describe, expect, it } from "vitest";
import {
  DIAGNOSTICS_KEY,
  MAX_DIAGNOSTIC_EVENTS,
  buildCrashReport,
  clearEvents,
  collectDiagnostics,
  normalizeEvent,
  readEvents,
  recordEvent,
  redactSecrets,
  type StorageLike,
} from "./diagnostics";

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe("redactSecrets", () => {
  it("redacts common credential shapes", () => {
    expect(redactSecrets("apiKey=abc123")).toBe("apiKey=[redacted]");
    expect(redactSecrets('"access_key": "secret-value"')).toContain("[redacted]");
    expect(redactSecrets("token: sk-abcdefgh12345678")).toBe("token: [redacted]");
    expect(redactSecrets("no secrets here")).toBe("no secrets here");
  });
});

describe("normalizeEvent", () => {
  it("accepts valid events and redacts", () => {
    const event = normalizeEvent({
      kind: "error",
      message: "password=hunter2",
      detail: "token=abc",
    });
    expect(event?.message).toBe("password=[redacted]");
    expect(event?.detail).toBe("token=[redacted]");
    expect(event?.at).toBeTruthy();
  });

  it("rejects malformed events", () => {
    expect(normalizeEvent(null)).toBeUndefined();
    expect(normalizeEvent({ kind: "other", message: "x" })).toBeUndefined();
    expect(normalizeEvent({ kind: "error", message: "   " })).toBeUndefined();
  });
});

describe("readEvents / recordEvent / clearEvents", () => {
  it("keeps only the newest events and survives invalid storage", () => {
    const storage = memoryStorage();
    for (let index = 0; index < MAX_DIAGNOSTIC_EVENTS + 5; index += 1) {
      recordEvent({ kind: "action", message: `event-${index}` }, storage);
    }
    const events = readEvents(storage);
    expect(events).toHaveLength(MAX_DIAGNOSTIC_EVENTS);
    expect(events[0].message).toBe("event-5");
    expect(events.at(-1)?.message).toBe(`event-${MAX_DIAGNOSTIC_EVENTS + 4}`);

    storage.setItem(DIAGNOSTICS_KEY, "not-json");
    expect(readEvents(storage)).toEqual([]);

    recordEvent({ kind: "error", message: "one" }, storage);
    clearEvents(storage);
    expect(readEvents(storage)).toEqual([]);
  });

  it("does not throw when storage is missing", () => {
    expect(readEvents(undefined)).toEqual([]);
    expect(recordEvent({ kind: "error", message: "x" }, undefined)).toEqual([]);
    expect(() => clearEvents(undefined)).not.toThrow();
  });
});

describe("collectDiagnostics", () => {
  it("includes versions and sanitized events", () => {
    const report = collectDiagnostics({
      build: {
        app: "dcode-ui",
        version: "0.4.0",
        gitCommit: "abc123",
        gitBranch: "phase/4-stability",
        gitDirty: false,
        builtAt: "",
        coreVersion: "4.0.0",
        coreCommit: "def456",
        coreSource: "demo",
        nodeVersion: "v24.23.0",
      },
      server: { version: "4.0.0", protocolVersion: "1" },
      events: [{ at: "2026-12-03T00:00:00.000Z", kind: "error", message: "apiKey=abc" }],
      now: new Date("2026-12-03T01:00:00.000Z"),
      location: "http://127.0.0.1:3030/?x=1",
      userAgent: "test-agent",
    });
    expect(report.app.uiVersion).toBe("0.4.0");
    expect(report.app.coreCommit).toBe("def456");
    expect(report.app.protocolVersion).toBe("1");
    expect(report.events[0].message).toBe("apiKey=[redacted]");
    expect(report.collectedAt).toBe("2026-12-03T01:00:00.000Z");
  });
});

describe("buildCrashReport", () => {
  it("includes a bounded, redacted stack", () => {
    const error = new Error("token=abc");
    error.stack = `${error.message}\nline1\nline2`;
    const report = JSON.parse(buildCrashReport(error, []));
    expect(report.crash.message).toBe("token=[redacted]");
    expect(report.crash.stack).toContain("line1");
    expect(report.schemaVersion).toBe(1);
  });
});
