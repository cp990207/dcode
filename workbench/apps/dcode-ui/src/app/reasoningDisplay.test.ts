import { describe, expect, it } from "vitest";
import {
  nextReasoningRevealLength,
  reasoningIsRevealing,
  reasoningState,
  reasoningSummary,
} from "./reasoningDisplay";

describe("reasoningIsRevealing", () => {
  it("treats non-prefix replacement as revealing even when lengths match", () => {
    expect(reasoningIsRevealing("abc", "abd")).toBe(true);
    expect(reasoningIsRevealing("abc", "abc")).toBe(false);
  });
});

describe("reasoningState", () => {
  it("preserves streaming and interrupted states", () => {
    expect(reasoningState("streaming")).toBe("streaming");
    expect(reasoningState("interrupted")).toBe("interrupted");
    expect(reasoningState("complete")).toBe("complete");
    expect(reasoningState(undefined)).toBe("complete");
  });
});

describe("reasoningSummary", () => {
  it("uses the newest non-empty line while streaming and the first once settled", () => {
    const text = "**First**\n\nMiddle\n\nNewest\nUnfinished";
    expect(reasoningSummary(text, true)).toBe("Unfinished");
    expect(reasoningSummary(text, false)).toBe("First");
  });

  it("normalizes CRLF and removes heading markers", () => {
    expect(reasoningSummary("## Heading\r\nDetails", false)).toBe("Heading");
    expect(reasoningSummary(" \n\t\r\n", true)).toBe("");
  });
});

describe("nextReasoningRevealLength", () => {
  it("reveals small suffixes without skipping to the end", () => {
    expect(nextReasoningRevealLength("abcdefghij", 0)).toBe(1);
    expect(nextReasoningRevealLength("abcdefghij", 8)).toBe(9);
    expect(nextReasoningRevealLength("abcdefghij", 9)).toBe(10);
  });

  it("accelerates large backlogs so playback cannot trail indefinitely", () => {
    const text = "x".repeat(10_000);
    const next = nextReasoningRevealLength(text, 0);
    expect(next).toBeGreaterThan(800);
    expect(next).toBeLessThan(text.length);
  });

  it("never splits a surrogate pair", () => {
    const text = "a😀b";
    expect(nextReasoningRevealLength(text, 1)).toBe(3);
  });

  it("handles shrunk and completed text", () => {
    expect(nextReasoningRevealLength("abc", 5)).toBe(3);
    expect(nextReasoningRevealLength("abc", 3)).toBe(3);
  });
});
