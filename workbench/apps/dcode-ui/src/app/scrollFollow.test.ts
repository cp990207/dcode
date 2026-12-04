import { describe, expect, it } from "vitest";
import {
  FOLLOW_THRESHOLD,
  isNearBottom,
  nextFollowState,
  scrollFloor,
  scrollMetrics,
  shouldOfferJump,
} from "./scrollFollow";

const metrics = (scrollTop: number, scrollHeight = 1000, clientHeight = 400) => ({
  scrollTop,
  scrollHeight,
  clientHeight,
});

describe("scrollFollow", () => {
  it("computes the physical floor and clamps short content", () => {
    expect(scrollFloor(metrics(0, 1000, 400))).toBe(600);
    expect(scrollFloor(metrics(0, 200, 400))).toBe(0);
    expect(scrollMetrics({ scrollTop: -5, scrollHeight: 10, clientHeight: 20 })).toEqual({
      scrollTop: 0,
      scrollHeight: 10,
      clientHeight: 20,
    });
  });

  it("treats the last 24px as following the tail", () => {
    expect(isNearBottom(metrics(600))).toBe(true);
    expect(isNearBottom(metrics(600 - FOLLOW_THRESHOLD))).toBe(true);
    expect(isNearBottom(metrics(600 - FOLLOW_THRESHOLD - 1))).toBe(false);
  });

  it("keeps follow intent on content growth but adopts reader movement", () => {
    expect(nextFollowState(true, metrics(100), false)).toBe(true);
    expect(nextFollowState(false, metrics(600), false)).toBe(false);
    expect(nextFollowState(false, metrics(590), true)).toBe(true);
    expect(nextFollowState(true, metrics(200), true)).toBe(false);
  });

  it("offers the jump button only when content is above and the reader left", () => {
    expect(shouldOfferJump(metrics(300))).toBe(true);
    expect(shouldOfferJump(metrics(600))).toBe(false);
    expect(shouldOfferJump(metrics(0, 200, 400))).toBe(false);
  });
});
