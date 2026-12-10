import { afterEach, describe, expect, it, vi } from "vitest";
import { ConversationSnapshotBarrier } from "./conversationSnapshotBarrier";

afterEach(() => {
  vi.useRealTimers();
});

describe("ConversationSnapshotBarrier", () => {
  it("resolves only for the matching topic and subscription snapshot", async () => {
    const barrier = new ConversationSnapshotBarrier();
    const wait = barrier.begin("sess-a");
    expect(barrier.bind(wait, "sub-a")).toEqual({});

    const accepted = barrier.accept("conversation/sess-a", "sub-a", { logEpoch: "epoch-a" });
    expect(accepted.kind).toBe("ready");
    if (accepted.kind === "ready") barrier.resolve(accepted.wait);

    await expect(wait.promise).resolves.toBeUndefined();
    expect(barrier.current).toBeUndefined();
  });

  it("stages a pre-ACK snapshot and returns it when the subscription ID matches", () => {
    const barrier = new ConversationSnapshotBarrier();
    const wait = barrier.begin("sess-a");
    const snapshot = { logEpoch: "epoch-a" };

    expect(barrier.accept("conversation/sess-a", "sub-a", snapshot)).toEqual({ kind: "staged" });
    expect(barrier.current).toBe(wait);
    expect(barrier.bind(wait, "sub-a")).toEqual({ snapshot });
    expect(barrier.bind(wait, "sub-a")).toEqual({});
  });

  it("ignores frames from another topic or an older subscription", () => {
    const barrier = new ConversationSnapshotBarrier();
    const wait = barrier.begin("sess-a");
    barrier.bind(wait, "sub-new");

    expect(barrier.accept("conversation/sess-b", "sub-new", {})).toEqual({ kind: "ignored" });
    expect(barrier.accept("conversation/sess-a", "sub-old", {})).toEqual({ kind: "ignored" });
    expect(barrier.accept("conversation/sess-a", undefined, {})).toEqual({ kind: "ignored" });
    expect(barrier.current).toBe(wait);
  });

  it("cancels the pending wait and clears the active barrier", async () => {
    const barrier = new ConversationSnapshotBarrier();
    const wait = barrier.begin("sess-a");

    barrier.cancel(wait, new Error("cancelled"));
    await expect(wait.promise).rejects.toThrow("cancelled");
    expect(barrier.current).toBeUndefined();
  });

  it("replaces a previous wait without letting it resolve the new session", async () => {
    const barrier = new ConversationSnapshotBarrier();
    const first = barrier.begin("sess-a");
    const second = barrier.begin("sess-b");

    await expect(first.promise).rejects.toThrow("会话快照屏障已替换");
    expect(barrier.current).toBe(second);
    barrier.cancelAll(new Error("done"));
    await expect(second.promise).rejects.toThrow("done");
  });

  it("times out instead of waiting forever for a missing snapshot", async () => {
    vi.useFakeTimers();
    const barrier = new ConversationSnapshotBarrier(50);
    const wait = barrier.begin("sess-a");
    const rejected = expect(wait.promise).rejects.toThrow("会话快照等待超时");

    await vi.advanceTimersByTimeAsync(50);
    await rejected;
    expect(barrier.current).toBeUndefined();
  });
});
