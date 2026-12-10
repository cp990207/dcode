import { describe, expect, it } from "vitest";
import { composerStats, countSteps, formatSpeed, honestPercent } from "./composerStats";
import type { Row } from "../zcode/rows";

function usage(overrides: Record<string, any> = {}) {
  return {
    contextWindow: { usedTokens: 2_000, maxTokens: 100_000 },
    cumulative: {
      inputTokens: 1_600_000,
      outputTokens: 80_000,
      cacheReadTokens: 1_488_000,
      cacheWriteTokens: 12_000,
    },
    ...overrides,
  };
}

function row(kind: string, extra: Record<string, any> = {}): Row {
  return { rowId: extra.rowId ?? 1, kind, ...extra } as Row;
}

describe("composerStats", () => {
  it("keeps an empty session at zero without NaN", () => {
    const stats = composerStats({ rows: [], usage: {} });
    expect(stats.turns).toBe(0);
    expect(stats.steps).toBe(0);
    expect(stats.sessionSpeed).toBeUndefined();
    expect(stats.speedSampleTurns).toBe(0);
    expect(stats.cumulativeTokens).toBe(0);
    expect(stats.cacheHitPercent).toBeUndefined();
    expect(stats.lastTurn).toBeUndefined();
    expect(stats.toolCalls).toBe(0);
    expect(stats.runningTool).toBeUndefined();
    expect(stats.loadedRows).toBe(0);
    expect(stats.totalRows).toBe(0);
    expect(stats.rowsTruncated).toBe(false);
    expect(stats.context.percent).toBe(0);
  });

  it("counts turns and dedupes assistant responses into steps", () => {
    const rows = [
      row("turnHeader", { rowId: 1, state: "completedSuccess" }),
      row("assistantText", { rowId: 2, assistantResponseId: "r1" }),
      row("reasoning", { rowId: 3, assistantResponseId: "r1" }),
      row("toolCall", { rowId: 4, assistantResponseId: "r1" }),
      row("assistantText", { rowId: 5, assistantResponseId: "r2" }),
      row("turnHeader", { rowId: 6, state: "completedSuccess" }),
      row("assistantText", { rowId: 7, assistantResponseId: "r3" }),
    ];
    const stats = composerStats({ rows, usage: {} });
    expect(stats.turns).toBe(2);
    expect(stats.steps).toBe(3);
    expect(countSteps([row("assistantText", { rowId: 1 })])).toBe(1);
  });

  it("computes session speed only from turns with both tokens and duration", () => {
    const rows = [
      row("turnHeader", {
        rowId: 1,
        state: "completedSuccess",
        outputTokens: 500,
        modelDurationMs: 5_000,
      }),
      row("turnHeader", {
        rowId: 2,
        state: "completedSuccess",
        outputTokens: 300,
        modelDurationMs: 3_000,
      }),
      row("turnHeader", {
        rowId: 3,
        state: "completedSuccess",
        outputTokens: 9_000,
      }),
    ];
    const stats = composerStats({ rows, usage: {} });
    expect(stats.sessionSpeed).toBe(100);
    expect(stats.speedSampleTurns).toBe(2);
    expect(stats.modelDurationMs).toBe(8_000);
    expect(stats.lastTurn?.rowId).toBe(3);
    expect(stats.lastTurn?.speed).toBeUndefined();
    expect(stats.lastTurn?.outputTokens).toBe(9_000);
  });

  it("computes cache hit against total input because cache is already included", () => {
    const stats = composerStats({ rows: [], usage: usage() });
    expect(stats.inputTokens).toBe(1_600_000);
    expect(stats.outputTokens).toBe(80_000);
    expect(stats.cumulativeTokens).toBe(1_680_000);
    expect(stats.uncachedInputTokens).toBe(100_000);
    expect(stats.cacheHitPercent).toBe(93);
  });

  it("hides cache hit when the provider reported no cache activity", () => {
    const stats = composerStats({
      rows: [],
      usage: usage({
        cumulative: {
          inputTokens: 500,
          outputTokens: 100,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
        },
      }),
    });
    expect(stats.cacheHitPercent).toBeUndefined();
    expect(stats.cumulativeTokens).toBe(600);
    expect(stats.uncachedInputTokens).toBe(500);
  });

  it("does not invent running-turn speed from whole-turn active time", () => {
    const active = composerStats({
      rows: [
        row("turnHeader", {
          rowId: 1,
          state: "running",
          outputTokens: 579,
          activeMs: 5_000,
          startedAt: 1_000,
        }),
      ],
      usage: {},
    });
    expect(active.lastTurn?.speed).toBeUndefined();
    expect(active.lastTurn?.activeMs).toBe(5_000);

    const noTiming = composerStats({
      rows: [
        row("turnHeader", {
          rowId: 2,
          state: "running",
          outputTokens: 579,
          startedAt: 1_000,
        }),
      ],
      usage: {},
    });
    expect(noTiming.lastTurn?.speed).toBeUndefined();
    expect(noTiming.lastTurn?.outputTokens).toBe(579);
  });

  it("tracks window tools, active time and model metadata without inventing totals", () => {
    const stats = composerStats({
      rows: [
        row("turnHeader", { rowId: 1, state: "running", outputTokens: 120, activeMs: 2_400 }),
        row("toolCall", { rowId: 2, toolName: "Read", status: "success" }),
        row("toolCall", { rowId: 3, toolName: "Bash", status: "running" }),
      ],
      usage: {},
      rowsWindow: { totalCount: 10, firstRowId: 91 },
      config: { provider: "deepseek", model: "deepseek-v4-pro", thought: "max" },
    });

    expect(stats.toolCalls).toBe(2);
    expect(stats.runningTool).toBe("Bash");
    expect(stats.activeMs).toBe(2_400);
    expect(stats.loadedRows).toBe(3);
    expect(stats.totalRows).toBe(10);
    expect(stats.rowsTruncated).toBe(true);
    expect(stats.provider).toBe("deepseek");
    expect(stats.model).toBe("deepseek-v4-pro");
    expect(stats.reasoning).toBe("max");
  });

  it("formats speed like DSH and suppresses empty values", () => {
    expect(formatSpeed(154.4)).toBe("154 tok/s");
    expect(formatSpeed(undefined)).toBe("");
    expect(formatSpeed(0)).toBe("");
  });

  it("never rounds a partial cache hit up to 100%", () => {
    expect(honestPercent(93, 100)).toBe(93);
    expect(honestPercent(999, 1000)).toBe(99.9);
    expect(honestPercent(1999, 2000)).toBe(99.95);
    expect(honestPercent(999_999, 1_000_000)).toBe(99.9999);
    expect(honestPercent(5, 0)).toBe(0);
    expect(honestPercent(5, 5)).toBe(100);
  });
});
