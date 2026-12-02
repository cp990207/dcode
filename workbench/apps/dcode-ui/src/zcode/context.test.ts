import { describe, expect, it } from "vitest";
import {
  compactStatusLabel,
  normalizeCompactMarker,
  normalizeContextUsage,
} from "./context";
import type { Row } from "./rows";

describe("context usage", () => {
  it("normalizes tokens, cache and breakdown", () => {
    const info = normalizeContextUsage({
      contextWindow: {
        usedTokens: 400,
        maxTokens: 1000,
        autoCompactThresholdTokens: 800,
        cache: {
          inputTokens: 100,
          cacheReadTokens: 80,
          cacheWriteTokens: 20,
          latestHitRate: 0.8,
          hitRate: 0.5,
        },
        breakdown: [
          { source: "messages", chars: 600 },
          { source: "system_prompt", chars: 200 },
          { source: "unknown_source", chars: 200 },
        ],
      },
      cumulative: {
        inputTokens: 1000,
        outputTokens: 200,
        cacheReadTokens: 300,
        cacheWriteTokens: 100,
      },
    });

    expect(info.used).toBe(400);
    expect(info.max).toBe(1000);
    expect(info.percent).toBe(40);
    expect(info.level).toBe("ok");
    expect(info.cache?.hitRate).toBe(0.8);
    expect(info.breakdown.map((item) => item.source)).toEqual([
      "messages",
      "system_prompt",
      "unknown_source",
    ]);
    expect(info.breakdown[0].share).toBeCloseTo(0.6);
    expect(info.breakdown[1].label).toBe("系统提示");
    expect(info.cumulative.outputTokens).toBe(200);
  });

  it("warns near the compact threshold and reports critical at it", () => {
    const warn = normalizeContextUsage({
      contextWindow: { usedTokens: 650, maxTokens: 1000, autoCompactThresholdTokens: 800 },
    });
    expect(warn.level).toBe("warn");
    expect(warn.thresholdPercent).toBe(80);

    const critical = normalizeContextUsage({
      contextWindow: { usedTokens: 800, maxTokens: 1000, autoCompactThresholdTokens: 800 },
    });
    expect(critical.level).toBe("critical");
  });

  it("falls back to 85% of max when the threshold is missing", () => {
    const info = normalizeContextUsage({
      contextWindow: { usedTokens: 850, maxTokens: 1000, autoCompactThresholdTokens: null },
    });

    expect(info.threshold).toBeUndefined();
    expect(info.level).toBe("critical");
  });

  it("keeps an empty usage safe", () => {
    const info = normalizeContextUsage(undefined);

    expect(info.used).toBe(0);
    expect(info.percent).toBe(0);
    expect(info.level).toBe("ok");
    expect(info.breakdown).toEqual([]);
  });
});

describe("compact markers", () => {
  it("parses a successful compaction and computes saved tokens", () => {
    const marker = normalizeCompactMarker({
      rowId: 9,
      kind: "timelineMarker",
      marker: {
        type: "compact",
        origin: "auto",
        status: "success",
        tokensBefore: 90000,
        tokensAfter: 30000,
      },
    } as Row);

    expect(marker).toEqual({
      origin: "auto",
      status: "success",
      tokensBefore: 90000,
      tokensAfter: 30000,
      saved: 60000,
    });
    expect(compactStatusLabel("success")).toBe("已压缩");
  });

  it("ignores non-compact markers", () => {
    expect(
      normalizeCompactMarker({
        rowId: 10,
        kind: "timelineMarker",
        marker: { type: "modelChange", toProvider: "deepseek", toModel: "m" },
      } as Row),
    ).toBeUndefined();
  });
});
