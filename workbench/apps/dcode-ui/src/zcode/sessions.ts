export type ArchivedSession = {
  sessionId: string;
  title: string;
  updatedAt: number;
};

export function filterSessions<T extends { title?: string }>(sessions: T[], query: string): T[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return sessions;
  return sessions.filter((session) => String(session.title ?? "").toLowerCase().includes(needle));
}

export function normalizeArchivedTasks(tasks: any[]): ArchivedSession[] {
  return (tasks ?? [])
    .map((task) => ({
      sessionId: String(task?.taskId ?? ""),
      title: String(task?.title ?? "").trim() || "未命名会话",
      updatedAt: Number(task?.updatedAt ?? 0),
    }))
    .filter((task) => task.sessionId.length > 0)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/** sessions-index 不含归档标记，普通列表必须按 tasks-index 的归档成员关系排除。 */
export function excludeArchivedSessions<T extends { sessionId?: string }>(
  sessions: T[],
  archived: ArchivedSession[],
): T[] {
  const archivedIds = new Set(archived.map((session) => session.sessionId));
  return sessions.filter((session) => !session.sessionId || !archivedIds.has(session.sessionId));
}

/** 归档事件与手动刷新可能并发返回同一任务，按 sessionId 去重并保持时间排序。 */
export function upsertArchivedSession(
  sessions: ArchivedSession[],
  session: ArchivedSession,
): ArchivedSession[] {
  const byId = new Map(sessions.map((item) => [item.sessionId, item]));
  byId.set(session.sessionId, session);
  return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}
