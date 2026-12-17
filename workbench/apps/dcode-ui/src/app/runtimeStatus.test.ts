import { describe, expect, it } from "vitest";
import { composerStats } from "./composerStats";
import { deriveRuntimeStatus } from "./runtimeStatus";

function stats(overrides: Record<string, any> = {}) {
  return composerStats({ rows: [], usage: {}, ...overrides });
}

describe("deriveRuntimeStatus", () => {
  it("stays silent for a connected idle session", () => {
    expect(deriveRuntimeStatus({ control: { phase: "completedSuccess" } }, true, stats())).toBeUndefined();
  });

  it("prioritizes a disconnected transport over stale session facts", () => {
    const status = deriveRuntimeStatus(
      { control: { phase: "running" }, pendingInteractions: [{ kind: "permission" }] },
      false,
      stats(),
    );
    expect(status?.kind).toBe("disconnected");
    expect(status?.label).toBe("连接已断开");
  });

  it("shows pending permission before retry or running state", () => {
    const status = deriveRuntimeStatus(
      {
        control: { phase: "running", apiRetry: { attempt: 2, maxAttempts: 5 } },
        pendingInteractions: [{ kind: "permission" }, { kind: "other" }],
      },
      true,
      stats(),
    );
    expect(status?.kind).toBe("permission");
    expect(status?.label).toBe("待审批");
  });

  it("shows pending user input before retry or running state", () => {
    const status = deriveRuntimeStatus(
      {
        control: { phase: "running", apiRetry: { attempt: 2, maxAttempts: 5 } },
        pendingInteractions: [{ kind: "userInput" }],
      },
      true,
      stats(),
    );
    expect(status?.kind).toBe("userInput");
    expect(status?.label).toBe("待回答");
    expect(status?.details).toContainEqual({ label: "待回答", value: "1 项" });
  });

  it("formats API retry details", () => {
    const status = deriveRuntimeStatus(
      { control: { phase: "running", apiRetry: { attempt: 2, maxAttempts: 5, reasonCode: "rate_limit" } } },
      true,
      stats(),
    );
    expect(status?.kind).toBe("retry");
    expect(status?.label).toBe("API 重试 2/5");
    expect(status?.details).toContainEqual({ label: "原因", value: "rate_limit" });
  });

  it("shows the current tool and active time while running", () => {
    const current = stats({
      rows: [
        { rowId: 1, kind: "turnHeader", state: "running", outputTokens: 10, activeMs: 2_400 },
        { rowId: 2, kind: "toolCall", toolName: "Read", status: "running" },
      ],
    });
    const status = deriveRuntimeStatus(
      { control: { phase: "running", activeWorks: [{ kind: "primaryTurn" }] }, subagents: { running: [{}], endedTotal: 2 } },
      true,
      current,
    );
    expect(status?.kind).toBe("running");
    expect(status?.label).toBe("Read · 2.4s");
    expect(status?.details).toContainEqual({ label: "当前工具", value: "Read" });
    expect(status?.details).toContainEqual({ label: "运行目标", value: "主任务" });
    expect(status?.details).toContainEqual({ label: "子 Agent", value: "1 运行 / 2 结束" });
  });

  it("labels prewarming without claiming a running tool or stale duration", () => {
    const status = deriveRuntimeStatus({ control: { phase: "prewarming" } }, true, stats());
    expect(status?.kind).toBe("running");
    expect(status?.label).toBe("准备中");
  });

  it("does not reuse primary-turn timing for compact or subagent work", () => {
    const current = stats({
      rows: [{ rowId: 1, kind: "turnHeader", state: "running", outputTokens: 10, activeMs: 2_400 }],
    });
    const status = deriveRuntimeStatus(
      { control: { phase: "running", activeWorks: [{ kind: "compact" }] } },
      true,
      current,
    );
    expect(status?.label).toBe("上下文压缩中");
    expect(status?.details.some((row) => row.label === "活跃用时")).toBe(false);
  });
});
