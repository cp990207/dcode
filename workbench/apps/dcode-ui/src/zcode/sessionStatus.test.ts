import { describe, expect, it } from "vitest";
import { sessionStatus } from "./sessionStatus";

describe("sessionStatus", () => {
  it("prioritizes pending approvals and answers", () => {
    expect(sessionStatus({ phase: "running", pendingInteraction: { permissionCount: 1 } })).toEqual({
      tone: "waiting",
      label: "等待审批",
    });
    expect(
      sessionStatus({ phase: "running", pendingInteractionSummary: { userInputCount: 1 } }),
    ).toEqual({ tone: "waiting", label: "等待回答" });
  });

  it("reports the current session's live turn", () => {
    expect(sessionStatus({ phase: "completedSuccess" }, true)).toEqual({
      tone: "running",
      label: "运行中",
    });
  });

  it("maps terminal and live phases", () => {
    expect(sessionStatus({ phase: "error" })).toEqual({ tone: "error", label: "出错" });
    expect(sessionStatus({ lastOutcome: "error" })).toEqual({ tone: "error", label: "出错" });
    expect(sessionStatus({ phase: "prewarming" })).toEqual({ tone: "running", label: "运行中" });
    expect(sessionStatus({ hasBackgroundWork: true })).toEqual({
      tone: "running",
      label: "后台运行",
    });
    expect(sessionStatus({ hasCompactWork: true })).toEqual({ tone: "running", label: "压缩中" });
    expect(sessionStatus({ phase: "completedInterrupted" })).toEqual({
      tone: "idle",
      label: "已中断",
    });
    expect(sessionStatus({})).toEqual({ tone: "idle", label: "空闲" });
  });
});
