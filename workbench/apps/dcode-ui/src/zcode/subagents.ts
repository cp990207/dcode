import type { Row } from "./rows";

export type SubagentStatus = "running" | "success" | "failed" | "cancelled";

export interface SubagentItem {
  rowId: number;
  subagentType: string;
  status: SubagentStatus;
  summaryText: string;
  childSessionId?: string;
  parentToolCallId?: string;
  startedAt?: number;
  endedAt?: number;
  backgrounded: boolean;
  workId?: string;
}

function toStatus(value: unknown): SubagentStatus {
  if (value === "running" || value === "success" || value === "failed" || value === "cancelled") {
    return value;
  }
  return "running";
}

/** 归一化 subagent 行；只读展示，不做任何子会话推导。 */
export function normalizeSubagentRow(row: Row): SubagentItem {
  return {
    rowId: row.rowId,
    subagentType: String(row.subagentType ?? "subagent"),
    status: toStatus(row.status),
    summaryText: String(row.summaryText ?? ""),
    ...(typeof row.childSessionId === "string" && row.childSessionId
      ? { childSessionId: row.childSessionId }
      : {}),
    ...(typeof row.parentToolCallId === "string" && row.parentToolCallId
      ? { parentToolCallId: row.parentToolCallId }
      : {}),
    ...(Number.isFinite(row.startedAt) ? { startedAt: Number(row.startedAt) } : {}),
    ...(Number.isFinite(row.endedAt) ? { endedAt: Number(row.endedAt) } : {}),
    backgrounded: row.backgrounded === true,
    ...(typeof row.workId === "string" && row.workId ? { workId: row.workId } : {}),
  };
}

export function subagentStatusLabel(status: SubagentStatus): string {
  switch (status) {
    case "running":
      return "运行中";
    case "success":
      return "已完成";
    case "failed":
      return "失败";
    case "cancelled":
      return "已取消";
    default:
      return status;
  }
}

export function subagentDuration(item: SubagentItem): string | undefined {
  if (!item.startedAt) return undefined;
  const end = item.endedAt ?? (item.status === "running" ? Date.now() : undefined);
  if (!end || end < item.startedAt) return undefined;
  return `${item.status === "running" ? "已运行" : "耗时"} ${formatMs(end - item.startedAt)}`;
}

function formatMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0s";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return `${minutes}m ${seconds}s`;
}

export interface SubagentCounts {
  running: number;
  ended: number;
}

/**
 * 优先用 snapshot.subagents 投影（覆盖窗口外历史）；
 * 旧快照缺投影时按当前 rows 退化统计。
 */
export function subagentCounts(projection: any, rows: Row[]): SubagentCounts {
  if (projection && (Array.isArray(projection.running) || typeof projection.endedTotal === "number")) {
    return {
      running: Array.isArray(projection.running) ? projection.running.length : 0,
      ended: Number(projection.endedTotal) || 0,
    };
  }
  const items = rows
    .filter((row) => row.kind === "subagent")
    .map((row) => normalizeSubagentRow(row));
  const running = items.filter((item) => item.status === "running").length;
  return { running, ended: items.length - running };
}
