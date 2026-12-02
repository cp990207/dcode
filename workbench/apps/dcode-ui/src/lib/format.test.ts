import { describe, expect, it } from "vitest";
import { formatDuration, formatPercent, formatTokens } from "./format";

describe("format", () => {
  it("formats token counts", () => {
    expect(formatTokens(0)).toBe("0");
    expect(formatTokens(999)).toBe("999");
    expect(formatTokens(1200)).toBe("1.2k");
    expect(formatTokens(2_400_000)).toBe("2.4M");
  });

  it("formats durations", () => {
    expect(formatDuration(0)).toBe("0s");
    expect(formatDuration(420)).toBe("420ms");
    expect(formatDuration(1500)).toBe("1.5s");
    expect(formatDuration(65_000)).toBe("1m 5s");
  });

  it("formats percentages", () => {
    expect(formatPercent(64, 200_000)).toBe("0%");
    expect(formatPercent(100, 200)).toBe("50%");
    expect(formatPercent(300, 200)).toBe("100%");
  });
});
