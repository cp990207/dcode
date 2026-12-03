import { describe, expect, it } from "vitest";
import { isStaleAck, staleWatermark } from "./cas";

describe("cas", () => {
  it("recognizes stale acks only", () => {
    expect(isStaleAck({ status: "stale" })).toBe(true);
    expect(isStaleAck({ status: "rejected" })).toBe(false);
    expect(isStaleAck(undefined)).toBe(false);
  });

  it("converges to the revision reported by a stale ack", () => {
    const next = staleWatermark(
      { status: "stale", revisionAtDecision: 12 },
      { baseRevision: 9, baseLogEpoch: "epoch-a" },
    );
    expect(next).toEqual({ baseRevision: 12, baseLogEpoch: "epoch-a" });
  });

  it("does not retry without a newer revision", () => {
    const current = { baseRevision: 9, baseLogEpoch: "epoch-a" };
    expect(staleWatermark({ status: "stale" }, current)).toBeUndefined();
    expect(staleWatermark({ status: "stale", revisionAtDecision: 9 }, current)).toBeUndefined();
    expect(staleWatermark({ status: "stale", revisionAtDecision: 3 }, current)).toBeUndefined();
    expect(staleWatermark({ status: "stale", revisionAtDecision: "x" }, current)).toBeUndefined();
  });
});
