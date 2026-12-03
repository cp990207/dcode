export type SessionTone = "running" | "waiting" | "error" | "idle";

export interface SessionStatusView {
  tone: SessionTone;
  label: string;
}

type SessionLike = {
  phase?: string;
  lastOutcome?: string;
  hasBackgroundWork?: boolean;
  hasCompactWork?: boolean;
  pendingInteraction?: { permissionCount?: number; userInputCount?: number };
  pendingInteractionSummary?: { permissionCount?: number; userInputCount?: number };
};

/**
 * Derive the sidebar status from sessions-index fields. Pending interaction
 * outranks live work, which outranks a terminal error; the current session's
 * live control phase can override the index while a turn is streaming.
 */
export function sessionStatus(session: SessionLike, activeRunning = false): SessionStatusView {
  const pending = session.pendingInteraction ?? session.pendingInteractionSummary;
  if ((pending?.permissionCount ?? 0) > 0) return { tone: "waiting", label: "等待审批" };
  if ((pending?.userInputCount ?? 0) > 0) return { tone: "waiting", label: "等待回答" };
  if (activeRunning) return { tone: "running", label: "运行中" };
  if (session.phase === "error" || session.lastOutcome === "error") {
    return { tone: "error", label: "出错" };
  }
  if (session.phase === "running" || session.phase === "prewarming") {
    return { tone: "running", label: "运行中" };
  }
  if (session.hasBackgroundWork) return { tone: "running", label: "后台运行" };
  if (session.hasCompactWork) return { tone: "running", label: "压缩中" };
  if (session.phase === "completedInterrupted") return { tone: "idle", label: "已中断" };
  return { tone: "idle", label: "空闲" };
}
