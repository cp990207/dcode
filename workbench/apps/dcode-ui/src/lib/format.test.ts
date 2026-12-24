import { describe, expect, it } from "vitest";
import {
  formatCompactTokens,
  formatDuration,
  formatFullTimestamp,
  formatPercent,
  formatRelativeTime,
  formatSessionTime,
  formatTokens,
} from "./format";

describe("format", () => {
  it("formats token counts", () => {
    expect(formatTokens(0)).toBe("0");
    expect(formatTokens(999)).toBe("999");
    expect(formatTokens(1200)).toBe("1.2k");
    expect(formatTokens(2_400_000)).toBe("2.4M");
  });

  it("formats compact context tokens with uppercase units", () => {
    expect(formatCompactTokens(0)).toBe("0");
    expect(formatCompactTokens(999)).toBe("999");
    expect(formatCompactTokens(3_500)).toBe("3.5K");
    expect(formatCompactTokens(10_400)).toBe("10.4K");
    expect(formatCompactTokens(138_000)).toBe("138K");
    expect(formatCompactTokens(1_000_000)).toBe("1M");
    expect(formatCompactTokens(1_250_000)).toBe("1.3M");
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

  it("formats relative times", () => {
    const now = 1_800_000_000_000;
    expect(formatRelativeTime(now - 5_000, now)).toBe("刚刚");
    expect(formatRelativeTime(now - 120_000, now)).toBe("2 分钟前");
    expect(formatRelativeTime(now - 7_200_000, now)).toBe("2 小时前");
  });

  it("formats compact session times and full tooltip timestamps", () => {
    const now = new Date(2026, 11, 23, 16, 30).getTime();
    expect(formatSessionTime(new Date(2026, 11, 23, 9, 5).getTime(), now)).toBe("09:05");
    expect(formatSessionTime(new Date(2026, 11, 20, 9, 5).getTime(), now)).toBe("12-20");
    expect(formatSessionTime(0, now)).toBe("");
    expect(formatFullTimestamp(0)).toBe("");
    expect(formatFullTimestamp(new Date(2026, 11, 20, 9, 5).getTime())).toContain("2026");
  });
});
