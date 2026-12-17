import { describe, expect, it } from "vitest";
import {
  excludeArchivedSessions,
  filterSessions,
  normalizeArchivedTasks,
  upsertArchivedSession,
} from "./sessions";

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

  it("excludes archived session ids from the normal list without mutating it", () => {
    const sessions = [
      { sessionId: "a", title: "Archived" },
      { sessionId: "b", title: "Active" },
      { title: "Local placeholder" },
    ];
    const archived = [{ sessionId: "a", title: "Archived", updatedAt: 1 }];

    expect(excludeArchivedSessions(sessions, archived)).toEqual([
      { sessionId: "b", title: "Active" },
      { title: "Local placeholder" },
    ]);
    expect(sessions).toHaveLength(3);
    expect(excludeArchivedSessions(sessions, [])).toEqual(sessions);
  });

  it("upserts archived membership idempotently and keeps newest first", () => {
    const first = { sessionId: "a", title: "A", updatedAt: 1 };
    const second = { sessionId: "b", title: "B", updatedAt: 2 };
    const renamed = { sessionId: "a", title: "A2", updatedAt: 3 };

    expect(upsertArchivedSession([first, second], renamed)).toEqual([renamed, second]);
    expect(upsertArchivedSession([renamed, second], renamed)).toEqual([renamed, second]);
  });
});
