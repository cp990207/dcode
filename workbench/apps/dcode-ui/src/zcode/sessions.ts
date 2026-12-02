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
