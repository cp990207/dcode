import { describe, expect, it } from "vitest";
import { emptyView, type Row, type SessionView } from "../zcode/rows";
import {
  estimateTextTokens,
  formatEstimateGap,
  formatExactTokens,
  formatLiveSpeed,
  LiveTokenTracker,
} from "./liveTokenStats";

function view(rows: Row[], overrides: Partial<SessionView> = {}): SessionView {
  return {
    ...emptyView(),
    sessionId: "session-1",
    logEpoch: "epoch-1",
    rows,
    ...overrides,
  };
}

function header(extra: Record<string, any> = {}): Row {
  return {
    rowId: 1,
    kind: "turnHeader",
    turnId: "turn-1",
    state: "running",
    outputTokens: 0,
    ...extra,
  } as Row;
}

function textRow(text: string, extra: Record<string, any> = {}): Row {
  return {
    rowId: 2,
    kind: "assistantText",
    turnId: "turn-1",
    assistantResponseId: "response-1",
    state: "streaming",
    text,
    ...extra,
  } as Row;
}

describe("live token estimation", () => {
  it("uses the reference plugin's ASCII/non-ASCII density and counts code points", () => {
    expect(estimateTextTokens("abc")).toBeCloseTo(0.9);
    expect(estimateTextTokens("中文")).toBeCloseTo(1.2);
    expect(estimateTextTokens("a中🙂")).toBeCloseTo(1.5);
    expect(estimateTextTokens("")).toBe(0);
  });

  it("formats speed, exact tokens and estimate gaps like the reference UI", () => {
    expect(formatLiveSpeed(53.04)).toBe("53 tok/s");
    expect(formatLiveSpeed(9.94)).toBe("9.9 tok/s");
    expect(formatLiveSpeed(undefined)).toBe("");
    expect(formatExactTokens(2_123)).toBe("2,123");
    expect(formatEstimateGap(2_123, 1_966)).toBe("+8%");
    expect(formatEstimateGap(1_966, 1_966)).toBe("±0%");
  });
});

describe("LiveTokenTracker", () => {
  it("keeps an empty session idle without NaN", () => {
    const snapshot = new LiveTokenTracker().sync(view([]), 1_000);
    expect(snapshot).toMatchObject({
      phase: "idle",
      outputTokens: 0,
      exact: false,
      elapsedMs: 0,
      stallMs: 0,
      windowMs: 3_000,
    });
    expect(snapshot.tokensPerSecond).toBeUndefined();
  });

  it("observes waiting, first content and a TTFT-inclusive window rate", () => {
    const tracker = new LiveTokenTracker();
    expect(tracker.sync(view([header()]), 1_000).phase).toBe("waiting");

    const first = tracker.sync(view([header(), textRow("hello")]), 1_100);
    expect(first.phase).toBe("generating");
    expect(first.outputTokens).toBeCloseTo(1.5);
    expect(first.firstTokenDelayMs).toBe(100);
    expect(first.tokensPerSecond).toBeCloseTo(15);

    const second = tracker.sync(view([header(), textRow("hello world")]), 2_100);
    expect(second.outputTokens).toBeCloseTo(3.3);
    expect(second.tokensPerSecond).toBeCloseTo(3);
    expect(second.avgTokensPerSecond).toBeCloseTo(3);
  });

  it("drops expired samples and accumulates a long stall", () => {
    const tracker = new LiveTokenTracker();
    tracker.sync(view([header()]), 1_000);
    tracker.sync(view([header(), textRow("hello")]), 1_100);
    tracker.sync(view([header(), textRow("hello world")]), 2_100);

    const stalled = tracker.snapshot(6_100);
    expect(stalled.phase).toBe("generating");
    expect(stalled.tokensPerSecond).toBeUndefined();
    expect(stalled.stallMs).toBe(5_000);
  });

  it("calibrates output tokens from the authoritative turnHeader delta", () => {
    const tracker = new LiveTokenTracker();
    tracker.sync(view([header()]), 1_000);
    tracker.sync(view([header(), textRow("hello world")]), 1_100);
    const settled = tracker.sync(
      view([header({ outputTokens: 10 }), textRow("hello world")]),
      2_500,
    );

    expect(settled.phase).toBe("waiting");
    expect(settled.lastSettled).toMatchObject({
      outputTokens: 10,
      exact: true,
      durationMs: 1_500,
    });
    expect(settled.lastSettled?.estimatedTokens).toBeCloseTo(3.3);
    expect(settled.lastSettled?.tokensPerSecond).toBeCloseTo(10 / 1.5);
  });

  it("starts a new step after tool execution without carrying old samples", () => {
    const tracker = new LiveTokenTracker();
    tracker.sync(view([header()]), 1_000);
    tracker.sync(view([header(), textRow("hello")]), 1_100);
    tracker.sync(
      view([
        header(),
        textRow("hello", { state: "complete" }),
        {
          rowId: 3,
          kind: "toolCall",
          turnId: "turn-1",
          assistantResponseId: "response-1",
          toolCallId: "call-1",
          toolName: "Read",
          status: "running",
          inputText: "{}",
        } as Row,
      ]),
      1_500,
    );
    const settled = tracker.sync(
      view([
        header({ outputTokens: 20 }),
        textRow("hello", { state: "complete" }),
        {
          rowId: 3,
          kind: "toolCall",
          turnId: "turn-1",
          assistantResponseId: "response-1",
          toolCallId: "call-1",
          toolName: "Read",
          status: "success",
          inputText: "{}",
        } as Row,
      ]),
      2_000,
    );
    expect(settled.lastSettled?.outputTokens).toBe(20);

    const next = tracker.sync(
      view([
        header({ outputTokens: 20 }),
        textRow("hello", { rowId: 2, state: "complete" }),
        {
          rowId: 3,
          kind: "toolCall",
          turnId: "turn-1",
          assistantResponseId: "response-1",
          toolCallId: "call-1",
          toolName: "Read",
          status: "success",
          inputText: "{}",
        } as Row,
        textRow("next", { rowId: 4, assistantResponseId: "response-2" }),
      ]),
      2_100,
    );
    expect(next.phase).toBe("generating");
    expect(next.outputTokens).toBeCloseTo(1.2);
    expect(next.lastSettled?.outputTokens).toBe(20);
  });

  it("does not double-count a full-row upsert with unchanged text", () => {
    const tracker = new LiveTokenTracker();
    tracker.sync(view([header()]), 1_000);
    tracker.sync(view([header(), textRow("hello")]), 1_100);
    const snapshot = tracker.sync(view([header(), textRow("hello", { state: "complete" })]), 1_200);
    expect(snapshot.outputTokens).toBeCloseTo(1.5);
  });

  it("hydrates mid-stream output without inventing a historical rate", () => {
    const snapshot = new LiveTokenTracker().sync(view([header(), textRow("hello world")]), 1_000);
    expect(snapshot.phase).toBe("generating");
    expect(snapshot.outputTokens).toBeCloseTo(3.3);
    expect(snapshot.tokensPerSecond).toBeUndefined();
    expect(snapshot.firstTokenDelayMs).toBeUndefined();
  });

  it("settles an estimate on turn completion and resets on session/epoch changes", () => {
    const tracker = new LiveTokenTracker();
    tracker.sync(view([header()]), 1_000);
    tracker.sync(view([header(), textRow("hello")]), 1_100);
    const completed = tracker.sync(
      view([header({ state: "completedSuccess" }), textRow("hello", { state: "complete" })]),
      1_500,
    );
    expect(completed.phase).toBe("idle");
    expect(completed.lastSettled).toMatchObject({ outputTokens: 1.5, exact: false });

    const reset = tracker.sync(view([], { sessionId: "session-2", logEpoch: "epoch-2" }), 2_000);
    expect(reset.phase).toBe("idle");
    expect(reset.lastSettled).toBeUndefined();
  });
});
