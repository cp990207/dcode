import { describe, expect, it } from "vitest";
import { filterSessions, normalizeArchivedTasks } from "./sessions";

describe("session management helpers", () => {
  it("filters sessions by title case-insensitively", () => {
    const sessions = [{ title: "Fix Auth" }, { title: "README" }, { title: "" }];
    expect(filterSessions(sessions, "auth")).toHaveLength(1);
    expect(filterSessions(sessions, "  read  ")).toHaveLength(1);
    expect(filterSessions(sessions, "")).toHaveLength(3);
  });

  it("normalizes and sorts archived tasks by updatedAt", () => {
    const archived = normalizeArchivedTasks([
      { taskId: "a", title: "Old", updatedAt: 10 },
      { taskId: "b", title: "New", updatedAt: 20 },
      { taskId: "", title: "Broken", updatedAt: 30 },
    ]);

    expect(archived).toEqual([
      { sessionId: "b", title: "New", updatedAt: 20 },
      { sessionId: "a", title: "Old", updatedAt: 10 },
    ]);
  });

  it("falls back to a readable title", () => {
    expect(normalizeArchivedTasks([{ taskId: "x", title: "  ", updatedAt: 1 }])[0].title).toBe(
      "未命名会话",
    );
  });

  it("handles missing input", () => {
    expect(normalizeArchivedTasks(undefined as any)).toEqual([]);
  });
});
