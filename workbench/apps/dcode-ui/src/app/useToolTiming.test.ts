import { describe, expect, it } from "vitest";
import { observeToolTime } from "./useToolTiming";

describe("observeToolTime", () => {
  it("starts a new observation for each row", () => {
    const first = observeToolTime(undefined, true, 1000, "row-1");
    const second = observeToolTime(first, true, 5000, "row-2");
    expect(second.at).toBe(5000);
  });

  it("does not reset while the same row remains active", () => {
    const first = observeToolTime(undefined, true, 1000, "row-1");
    expect(observeToolTime(first, true, 5000, "row-1").at).toBe(1000);
  });

  it("resets when an inactive period becomes active again", () => {
    const active = observeToolTime(undefined, true, 1000, "row-1");
    const inactive = observeToolTime(active, false, 2000, "row-1");
    expect(observeToolTime(inactive, true, 5000, "row-1").at).toBe(5000);
  });

  it("resets when the clock domain changes", () => {
    const local = observeToolTime(undefined, true, 1000, "local");
    expect(observeToolTime(local, true, 9000, "server:12").at).toBe(9000);
  });
});
