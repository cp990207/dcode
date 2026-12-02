import { describe, expect, it } from "vitest";
import {
  normalizeSubagentRow,
  subagentCounts,
  subagentDuration,
  subagentStatusLabel,
} from "./subagents";
import type { Row } from "./rows";

describe("subagent rows", () => {
  it("normalizes a running subagent row", () => {
    const item = normalizeSubagentRow({
      rowId: 7,
      kind: "subagent",
      subagentType: "Explore",
      status: "running",
      summaryText: "正在检索会话实现",
      childSessionId: "sess_child",
      startedAt: 1000,
      backgrounded: true,
    } as Row);

    expect(item).toEqual({
      rowId: 7,
      subagentType: "Explore",
      status: "running",
      summaryText: "正在检索会话实现",
      childSessionId: "sess_child",
      startedAt: 1000,
      backgrounded: true,
    });
  });

  it("falls back to safe defaults for unknown fields", () => {
    const item = normalizeSubagentRow({ rowId: 2, kind: "subagent", status: "mystery" } as Row);

    expect(item.subagentType).toBe("subagent");
    expect(item.status).toBe("running");
    expect(item.summaryText).toBe("");
    expect(item.childSessionId).toBeUndefined();
  });

  it("labels statuses and computes durations", () => {
    expect(subagentStatusLabel("success")).toBe("已完成");
    expect(subagentStatusLabel("cancelled")).toBe("已取消");
    expect(
      subagentDuration({
        rowId: 1,
        subagentType: "Explore",
        status: "success",
        summaryText: "",
        backgrounded: false,
        startedAt: 1000,
        endedAt: 4500,
      }),
    ).toBe("耗时 3.5s");
  });

  it("prefers the snapshot projection over windowed rows", () => {
    const projection = { running: [{ subagentId: "a" }], endedTotal: 4 };
    expect(subagentCounts(projection, [])).toEqual({ running: 1, ended: 4 });

    const rows = [
      { rowId: 1, kind: "subagent", status: "running" },
      { rowId: 2, kind: "subagent", status: "success" },
      { rowId: 3, kind: "assistantText" },
    ] as Row[];
    expect(subagentCounts(undefined, rows)).toEqual({ running: 1, ended: 1 });
  });
});
