import { describe, expect, it } from "vitest";
import type { Row } from "./rows";
import {
  toolArgsText,
  toolDurationMs,
  toolResultText,
  toolStatusLabel,
  toolSummary,
} from "./toolDisplay";

function row(extra: Record<string, unknown> = {}): Row {
  return { rowId: 1, kind: "toolCall", ...extra } as Row;
}

describe("toolSummary", () => {
  it("prefers a short path from structured input", () => {
    expect(toolSummary(row({ input: { file_path: "src/app/App.tsx" } }))).toBe("src/app/App.tsx");
  });

  it("uses a command for shell tools", () => {
    expect(toolSummary(row({ input: { command: "pnpm test" } }))).toBe("pnpm test");
  });

  it("parses partial inputText JSON", () => {
    expect(toolSummary(row({ inputText: '{"path":"README.md"}' }))).toBe("README.md");
  });

  it("falls back to raw input text", () => {
    expect(toolSummary(row({ inputText: '{"path": "READ' }))).toBe('{"path": "READ');
  });

  it("flattens and truncates long values", () => {
    const summary = toolSummary(row({ input: { command: `echo ${"x".repeat(120)}` } }));
    expect(summary.length).toBe(90);
    expect(summary.endsWith("…")).toBe(true);
    expect(summary).not.toContain("\n");
  });

  it("returns an empty string when there is no input", () => {
    expect(toolSummary(row())).toBe("");
  });
});

describe("toolArgsText", () => {
  it("pretty-prints object input", () => {
    expect(toolArgsText(row({ input: { a: 1 } }))).toBe('{\n  "a": 1\n}');
  });

  it("pretty-prints valid inputText and preserves invalid text", () => {
    expect(toolArgsText(row({ inputText: '{"a":1}' }))).toBe('{\n  "a": 1\n}');
    expect(toolArgsText(row({ inputText: "partial" }))).toBe("partial");
  });
});

describe("toolResultText", () => {
  it("unwraps a single text field so newlines render naturally", () => {
    const raw = JSON.stringify({ text: "line one\nline two" });
    expect(toolResultText(row({ outputPreview: { text: raw } }))).toBe("line one\nline two");
  });

  it("pretty-prints structured output", () => {
    const raw = JSON.stringify({ ok: true, count: 2 });
    expect(toolResultText(row({ outputPreview: { text: raw } }))).toBe(
      '{\n  "ok": true,\n  "count": 2\n}',
    );
  });

  it("returns plain output unchanged", () => {
    expect(toolResultText(row({ outputPreview: { text: "hello" } }))).toBe("hello");
  });

  it("prefers the error message", () => {
    expect(toolResultText(row({ error: { message: "boom" } }))).toBe("boom");
  });

  it("returns an empty string without output", () => {
    expect(toolResultText(row())).toBe("");
  });
});

describe("tool status and duration", () => {
  it("maps raw statuses to Chinese labels", () => {
    expect(toolStatusLabel("success")).toBe("成功");
    expect(toolStatusLabel("running")).toBe("运行中");
    expect(toolStatusLabel("inputStreaming")).toBe("输入中");
    expect(toolStatusLabel("waiting")).toBe("等待");
    expect(toolStatusLabel("blocked")).toBe("待确认");
    expect(toolStatusLabel("pendingApproval")).toBe("待审批");
    expect(toolStatusLabel("error")).toBe("失败");
    expect(toolStatusLabel("failed")).toBe("失败");
    expect(toolStatusLabel("cancelled")).toBe("已取消");
    expect(toolStatusLabel("mystery")).toBe("未知");
  });

  it("reads durationMs or started/ended timestamps", () => {
    expect(toolDurationMs(row({ durationMs: 1200 }))).toBe(1200);
    expect(toolDurationMs(row({ startedAt: 100, endedAt: 450 }))).toBe(350);
    expect(toolDurationMs(row({ startedAt: 100 }))).toBeUndefined();
    expect(toolDurationMs(row({ durationMs: Number.NaN }))).toBeUndefined();
  });
});
