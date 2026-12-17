import { describe, expect, it } from "vitest";
import type { ModelRequestMetricsFact } from "@zcode/shared/zcode-protocol-v4";
import { normalizeGenerationRequestMetrics } from "./generationMetrics";

function fact(overrides: Partial<ModelRequestMetricsFact> = {}): ModelRequestMetricsFact {
  return {
    version: 1,
    kind: "model.request.metrics",
    eventId: "event-1",
    eventSeq: 1,
    occurredAt: 1_000,
    sessionId: "session-1",
    requestId: "request-1",
    providerId: "mock",
    modelId: "mock-model",
    querySource: "main_turn",
    durationMs: 5_000,
    timeToFirstContentMs: 1_000,
    outputTokens: 1_000,
    ...overrides,
  };
}

describe("normalizeGenerationRequestMetrics", () => {
  it("uses the core decode-only TPS formula", () => {
    const metrics = normalizeGenerationRequestMetrics(fact(), "session-1");
    expect(metrics).toMatchObject({
      eventId: "event-1",
      eventSeq: 1,
      outputTokens: 1_000,
      ttftMs: 1_000,
      decodeDurationMs: 4_000,
      tps: 250,
    });
  });

  it("does not invent TPS when TTFT is missing", () => {
    const metrics = normalizeGenerationRequestMetrics(
      fact({ timeToFirstContentMs: undefined }),
      "session-1",
    );
    expect(metrics?.ttftMs).toBeUndefined();
    expect(metrics?.decodeDurationMs).toBeUndefined();
    expect(metrics?.tps).toBeUndefined();
  });

  it("rejects invalid timing and bypass requests", () => {
    expect(
      normalizeGenerationRequestMetrics(fact({ timeToFirstContentMs: 5_000 }), "session-1")?.tps,
    ).toBeUndefined();
    expect(
      normalizeGenerationRequestMetrics(fact({ querySource: "session_title" }), "session-1"),
    ).toBeUndefined();
    expect(
      normalizeGenerationRequestMetrics(fact({ querySource: undefined }), "session-1"),
    ).toBeUndefined();
    expect(normalizeGenerationRequestMetrics(fact(), "other-session")).toBeUndefined();
  });

  it("keeps valid zero output without producing a negative rate", () => {
    const metrics = normalizeGenerationRequestMetrics(fact({ outputTokens: 0 }), "session-1");
    expect(metrics?.outputTokens).toBe(0);
    expect(metrics?.tps).toBe(0);
  });
});
