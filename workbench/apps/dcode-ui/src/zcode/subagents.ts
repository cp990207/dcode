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

export interface SubagentListItem {
  id: string;
  title: string;
  status: SubagentStatus;
  summary?: string;
  childSessionId?: string;
  startedAt?: number;
  endedAt?: number;
  source: "projection" | "row";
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

function activeStatus(value: unknown): SubagentStatus {
  return value === "failed" || value === "cancelled" || value === "success"
    ? value
    : "running";
}

/**
 * Merge the authoritative running/ended projection with the loaded row window.
 * Projection entries own identity and title; rows fill summaries and timestamps.
 */
export function subagentItems(projection: any, rows: Row[]): SubagentListItem[] {
  const byIdentity = new Map<string, SubagentListItem>();
  const identityOf = (childSessionId: unknown, fallback: string): string =>
    typeof childSessionId === "string" && childSessionId
      ? `child:${childSessionId}`
      : fallback;

  for (const entry of Array.isArray(projection?.running) ? projection.running : []) {
    const childSessionId = typeof entry?.childSessionId === "string" ? entry.childSessionId : undefined;
    const id = identityOf(childSessionId, `projection:${String(entry?.toolCallId ?? entry?.agentId ?? "")}`);
    byIdentity.set(id, {
      id,
      title: String(entry?.title || entry?.subagentType || "子 Agent"),
      status: activeStatus(entry?.status),
      ...(typeof entry?.summary === "string" && entry.summary ? { summary: entry.summary } : {}),
      ...(childSessionId ? { childSessionId } : {}),
      ...(Number.isFinite(entry?.startedAt) ? { startedAt: Number(entry.startedAt) } : {}),
      source: "projection",
    });
  }

  const endedEntries = Array.isArray(projection?.ended)
    ? projection.ended
    : Array.isArray(projection?.ended?.items)
      ? projection.ended.items
      : [];
  for (const entry of endedEntries) {
    const childSessionId = typeof entry?.childSessionId === "string" ? entry.childSessionId : undefined;
    const id = identityOf(childSessionId, `ended:${String(entry?.toolCallId ?? entry?.agentId ?? "")}`);
    byIdentity.set(id, {
      id,
      title: String(entry?.title || entry?.subagentType || "子 Agent"),
      status: activeStatus(entry?.status),
      ...(typeof entry?.summary === "string" && entry.summary ? { summary: entry.summary } : {}),
      ...(childSessionId ? { childSessionId } : {}),
      ...(Number.isFinite(entry?.startedAt) ? { startedAt: Number(entry.startedAt) } : {}),
      ...(Number.isFinite(entry?.endedAt) ? { endedAt: Number(entry.endedAt) } : {}),
      source: "projection",
    });
  }

  for (const row of rows) {
    if (row.kind !== "subagent") continue;
    const item = normalizeSubagentRow(row);
    const id = identityOf(item.childSessionId, `row:${item.rowId}`);
    const existing = byIdentity.get(id);
    byIdentity.set(id, {
      id,
      title: existing?.title || item.subagentType,
      status: existing?.status === "running" ? item.status : existing?.status ?? item.status,
      ...(item.summaryText ? { summary: item.summaryText } : existing?.summary ? { summary: existing.summary } : {}),
      ...(item.childSessionId ? { childSessionId: item.childSessionId } : {}),
      ...(item.startedAt !== undefined ? { startedAt: item.startedAt } : existing?.startedAt !== undefined ? { startedAt: existing.startedAt } : {}),
      ...(item.endedAt !== undefined ? { endedAt: item.endedAt } : existing?.endedAt !== undefined ? { endedAt: existing.endedAt } : {}),
      source: existing?.source ?? "row",
    });
  }

  return [...byIdentity.values()].sort((left, right) => {
    if (left.status === "running" && right.status !== "running") return -1;
    if (right.status === "running" && left.status !== "running") return 1;
    return (right.startedAt ?? right.endedAt ?? 0) - (left.startedAt ?? left.endedAt ?? 0);
  });
}

/** Compact elapsed duration for Session Panel rows, matching DSH's Chinese copy. */
export function subagentElapsedLabel(item: SubagentListItem, now = Date.now()): string | undefined {
  if (!item.startedAt) return undefined;
  const end = item.endedAt ?? (item.status === "running" ? now : undefined);
  if (!end || end < item.startedAt) return undefined;
  const seconds = Math.max(0, Math.round((end - item.startedAt) / 1000));
  if (seconds < 60) return `${seconds}秒`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest > 0 ? `${minutes}分${rest}秒` : `${minutes}分`;
}
