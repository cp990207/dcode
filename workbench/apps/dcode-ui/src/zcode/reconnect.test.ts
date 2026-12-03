import { describe, expect, it } from "vitest";
import {
  DEFAULT_RECONNECT_POLICY,
  nextReconnectDelay,
  reconnectLabel,
  type ReconnectPolicy,
} from "./reconnect";

const policy: ReconnectPolicy = {
  baseMs: 500,
  maxMs: 8000,
  maxAttempts: 8,
  jitterRatio: 0.2,
};

describe("nextReconnectDelay", () => {
  it("grows exponentially without jitter", () => {
    const middle = () => 0.5;
    expect(nextReconnectDelay(1, policy, middle)).toBe(500);
    expect(nextReconnectDelay(2, policy, middle)).toBe(1000);
    expect(nextReconnectDelay(3, policy, middle)).toBe(2000);
    expect(nextReconnectDelay(4, policy, middle)).toBe(4000);
    expect(nextReconnectDelay(5, policy, middle)).toBe(8000);
  });

  it("caps at maxMs", () => {
    expect(nextReconnectDelay(20, policy, () => 0.5)).toBe(8000);
  });

  it("keeps jitter within the configured ratio", () => {
    expect(nextReconnectDelay(2, policy, () => 0)).toBe(800);
    expect(nextReconnectDelay(2, policy, () => 1)).toBe(1200);
    expect(nextReconnectDelay(6, policy, () => 0)).toBe(6400);
    expect(nextReconnectDelay(6, policy, () => 1)).toBe(9600);
  });

  it("normalizes invalid attempts and never returns negative", () => {
    expect(nextReconnectDelay(0, policy, () => 0.5)).toBe(500);
    expect(nextReconnectDelay(-3, policy, () => 0.5)).toBe(500);
    expect(nextReconnectDelay(Number.NaN, policy, () => 0.5)).toBe(500);
    expect(nextReconnectDelay(1, { ...policy, jitterRatio: 2 }, () => 0)).toBe(0);
  });

  it("uses the default policy", () => {
    expect(nextReconnectDelay(1, DEFAULT_RECONNECT_POLICY, () => 0.5)).toBe(
      DEFAULT_RECONNECT_POLICY.baseMs,
    );
  });
});

describe("reconnectLabel", () => {
  it("formats attempt progress", () => {
    expect(reconnectLabel({ attempt: 3, maxAttempts: 8 })).toBe("重连中 3/8");
    expect(reconnectLabel({ attempt: 0, maxAttempts: 8 })).toBe("重连中 0/8");
    expect(reconnectLabel({ attempt: 99, maxAttempts: 8 })).toBe("重连中 8/8");
    expect(reconnectLabel()).toBe("重连中");
  });
});
