import type { IconName } from "../components/Icon";
import { formatDuration } from "../lib/format";
import type { SessionView } from "../zcode/rows";
import { subagentCounts } from "../zcode/subagents";
import type { ComposerStats } from "./composerStats";

export interface RuntimeStatusDetail {
  label: string;
  value: string;
}

export interface RuntimeStatus {
  kind: "disconnected" | "permission" | "userInput" | "retry" | "running";
  tone: "neutral" | "warning" | "danger" | "active";
  icon: IconName;
  label: string;
  title: string;
  details: RuntimeStatusDetail[];
}

const ACTIVE_WORK_LABELS: Record<string, string> = {
  primaryTurn: "主任务",
  foregroundSubagent: "前台子 Agent",
  compact: "上下文压缩",
  goalVerifier: "目标验证",
  goalContinuation: "目标续跑",
  turnSteer: "转向处理",
};

function activeWorkLabel(kind: unknown): string {
  return typeof kind === "string" ? ACTIVE_WORK_LABELS[kind] ?? kind : "任务";
}

/**
 * Derive the single operational status that belongs in the compact dock.
 * Session facts remain owned by the V4 projection; this function only chooses
 * the most actionable reading and formats it for display.
 */
export function deriveRuntimeStatus(
  view: Partial<Pick<SessionView, "control" | "pendingInteractions" | "subagents" | "rows">>,
  connected: boolean,
  stats: ComposerStats,
): RuntimeStatus | undefined {
  const control = view.control ?? {};
  const subagents = subagentCounts(view.subagents, view.rows ?? []);
  const subagentDetail = {
    label: "子 Agent",
    value: `${subagents.running} 运行 / ${subagents.ended} 结束`,
  };

  if (!connected) {
    return {
      kind: "disconnected",
      tone: "danger",
      icon: "alert",
      label: "连接已断开",
      title: "连接状态",
      details: [
        { label: "状态", value: "未连接" },
        { label: "说明", value: "恢复连接后状态栏会重新读取会话投影" },
        subagentDetail,
      ],
    };
  }

  const pendingInteractions = view.pendingInteractions ?? [];
  const pendingPermissions = pendingInteractions.filter(
    (interaction) => interaction?.kind === "permission",
  ).length;
  const pendingUserInputs = pendingInteractions.filter(
    (interaction) => interaction?.kind === "userInput",
  ).length;
  if (pendingPermissions > 0 || pendingUserInputs > 0) {
    const onlyInput = pendingPermissions === 0;
    const onlyPermission = pendingUserInputs === 0;
    return {
      kind: onlyInput ? "userInput" : "permission",
      tone: "warning",
      icon: onlyInput ? "info" : "shield",
      label: onlyInput
        ? pendingUserInputs === 1
          ? "待回答"
          : `${pendingUserInputs} 项待回答`
        : onlyPermission
          ? pendingPermissions === 1
            ? "待审批"
            : `${pendingPermissions} 项待审批`
          : "待审批与回答",
      title: onlyInput ? "回答状态" : "交互状态",
      details: [
        ...(pendingPermissions > 0
          ? [{ label: "待审批", value: `${pendingPermissions} 项` }]
          : []),
        ...(pendingUserInputs > 0
          ? [{ label: "待回答", value: `${pendingUserInputs} 项` }]
          : []),
        { label: "说明", value: "处理阻塞交互后当前任务才会继续" },
        subagentDetail,
      ],
    };
  }

  const retry = control.apiRetry;
  if (retry && Number.isFinite(retry.attempt) && Number.isFinite(retry.maxAttempts)) {
    return {
      kind: "retry",
      tone: "warning",
      icon: "refresh",
      label: `API 重试 ${retry.attempt}/${retry.maxAttempts}`,
      title: "API 重试",
      details: [
        { label: "尝试", value: `${retry.attempt}/${retry.maxAttempts}` },
        ...(typeof retry.reasonCode === "string" ? [{ label: "原因", value: retry.reasonCode }] : []),
        ...(Number.isFinite(retry.nextRetryAt)
          ? [{ label: "下次重试", value: new Date(Number(retry.nextRetryAt)).toLocaleTimeString() }]
          : []),
        subagentDetail,
      ],
    };
  }

  const activeWorks = Array.isArray(control.activeWorks) ? control.activeWorks : [];
  const running = control.phase === "running" || control.phase === "prewarming" || activeWorks.length > 0;
  if (running) {
    const workKind = activeWorks[0]?.kind;
    const primaryActive =
      control.phase === "running" &&
      (activeWorks.length === 0 || activeWorks.some((work) => work?.kind === "primaryTurn"));
    const currentTool = primaryActive ? stats.runningTool : undefined;
    const activeMs = primaryActive ? stats.activeMs : undefined;
    const workLabel = activeWorks.length > 0 ? activeWorkLabel(workKind) : "主任务";
    const statusLabel =
      control.phase === "prewarming" ? "准备中" : workLabel === "主任务" ? "运行中" : `${workLabel}中`;
    const label = currentTool
      ? `${currentTool}${activeMs !== undefined ? ` · ${formatDuration(activeMs)}` : ""}`
      : `${statusLabel}${activeMs !== undefined ? ` · ${formatDuration(activeMs)}` : ""}`;
    return {
      kind: "running",
      tone: "active",
      icon: currentTool ? "tool" : "gauge",
      label,
      title: "运行状态",
      details: [
        { label: "状态", value: statusLabel },
        ...(currentTool ? [{ label: "当前工具", value: currentTool }] : []),
        ...(activeMs !== undefined
          ? [{ label: "活跃用时", value: formatDuration(activeMs) }]
          : []),
        ...(activeWorks.length > 0
          ? [{ label: "运行目标", value: activeWorkLabel(workKind) }]
          : []),
        { label: "工具调用", value: `${stats.toolCalls} 次（当前窗口）` },
        subagentDetail,
      ],
    };
  }

  return undefined;
}
