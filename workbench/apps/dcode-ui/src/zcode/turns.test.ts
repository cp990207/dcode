import { describe, expect, it } from "vitest";
import type { Row } from "./rows";
import { groupTurnBody, splitTurns, summarizeToolRun } from "./turns";

function row(rowId: number, kind: string, extra: Record<string, unknown> = {}): Row {
  return { rowId, kind, ...extra } as Row;
}

describe("splitTurns", () => {
  it("groups rows by turn header", () => {
    const rows = [
      row(1, "unreadable"),
      row(2, "turnHeader", { state: "completed" }),
      row(3, "userInput", { text: "hello" }),
      row(4, "assistantText", { text: "hi" }),
      row(5, "turnHeader", { state: "running" }),
      row(6, "assistantText", { text: "working" }),
    ];

    const result = splitTurns(rows);
    expect(result.leading.map((item) => item.rowId)).toEqual([1]);
    expect(result.turns).toHaveLength(2);
    expect(result.turns[0].header.rowId).toBe(2);
    expect(result.turns[0].body.map((item) => item.rowId)).toEqual([3, 4]);
    expect(result.turns[1].body.map((item) => item.rowId)).toEqual([6]);
  });

  it("keeps all rows as leading when there is no turn header", () => {
    const rows = [row(1, "userInput"), row(2, "assistantText")];
    const result = splitTurns(rows);
    expect(result.turns).toEqual([]);
    expect(result.leading).toHaveLength(2);
  });

  it("handles empty turns", () => {
    const result = splitTurns([row(1, "turnHeader"), row(2, "turnHeader")]);
    expect(result.turns.map((turn) => turn.body.length)).toEqual([0, 0]);
  });
});

describe("groupTurnBody", () => {
  it("groups consecutive tool calls without reordering other rows", () => {
    const rows = [
      row(1, "userInput"),
      row(2, "toolCall", { toolName: "Read" }),
      row(3, "toolCall", { toolName: "Read" }),
      row(4, "assistantText"),
      row(5, "toolCall", { toolName: "Write" }),
    ];

    const items = groupTurnBody(rows);
    expect(items.map((item) => item.type)).toEqual(["row", "tools", "row", "tools"]);
    expect(items[1].type === "tools" ? items[1].rows.map((item) => item.rowId) : []).toEqual([
      2, 3,
    ]);
    expect(items[3].type === "tools" ? items[3].rows.map((item) => item.rowId) : []).toEqual([5]);
  });

  it("does not merge tool calls across non-tool rows", () => {
    const rows = [
      row(1, "toolCall"),
      row(2, "subagent"),
      row(3, "toolCall"),
    ];
    const items = groupTurnBody(rows);
    expect(items.map((item) => item.type)).toEqual(["tools", "row", "tools"]);
  });

  it("keeps a final assistant conclusion outside the tool group", () => {
    const rows = [
      row(1, "toolCall", { toolName: "Read" }),
      row(2, "toolCall", { toolName: "Write" }),
      row(3, "assistantText", { text: "最终结论" }),
    ];

    const items = groupTurnBody(rows);
    expect(items.map((item) => item.type)).toEqual(["tools", "row"]);
    expect(items[0].type === "tools" ? items[0].rows.map((item) => item.rowId) : []).toEqual([1, 2]);
    expect(items[1].type === "row" ? items[1].row.text : "").toBe("最终结论");
  });

  it("keeps multiple tool groups independent across assistant text", () => {
    const rows = [
      row(1, "toolCall"),
      row(2, "assistantText", { text: "中间说明" }),
      row(3, "toolCall"),
      row(4, "assistantText", { text: "最终结论" }),
    ];

    const items = groupTurnBody(rows);
    expect(items.map((item) => item.type)).toEqual(["tools", "row", "tools", "row"]);
    expect(items[0].type === "tools" ? items[0].rows.map((item) => item.rowId) : []).toEqual([1]);
    expect(items[2].type === "tools" ? items[2].rows.map((item) => item.rowId) : []).toEqual([3]);
  });

  it("returns an empty list for an empty turn", () => {
    expect(groupTurnBody([])).toEqual([]);
  });
});

describe("summarizeToolRun", () => {
  it("counts every lifecycle state", () => {
    const rows = [
      row(1, "toolCall", { status: "success" }),
      row(2, "toolCall", { status: "running" }),
      row(3, "toolCall", { status: "inputStreaming" }),
      row(4, "toolCall", { status: "resultPending" }),
      row(5, "toolCall", { status: "error" }),
      row(6, "toolCall", { status: "failed" }),
      row(7, "toolCall", { status: "cancelled" }),
      row(8, "toolCall", { status: "pendingApproval" }),
    ];
    expect(summarizeToolRun(rows)).toEqual({
      total: 8,
      input: 1,
      queued: 0,
      approval: 1,
      starting: 1,
      running: 0,
      resultPending: 1,
      succeeded: 1,
      failed: 2,
      cancelled: 1,
      unknown: 0,
      backgroundUnknown: 0,
      returned: 4,
      active: 4,
    });
  });

  it("separates scheduled calls from parameter streaming and execution", () => {
    const rows = [
      row(1, "toolCall", { status: "inputStreaming" }),
      row(2, "toolCall", { status: "inputStreaming", input: { command: "pnpm test" } }),
      row(3, "toolCall", { status: "running", startedAt: 1000 }),
    ];
    expect(summarizeToolRun(rows)).toMatchObject({
      total: 3,
      input: 1,
      queued: 1,
      running: 1,
      starting: 0,
      active: 3,
      returned: 0,
    });
  });

  it("returns zero counts for an empty run", () => {
    expect(summarizeToolRun([])).toEqual({
      total: 0,
      input: 0,
      queued: 0,
      approval: 0,
      starting: 0,
      running: 0,
      resultPending: 0,
      succeeded: 0,
      failed: 0,
      cancelled: 0,
      unknown: 0,
      backgroundUnknown: 0,
      returned: 0,
      active: 0,
    });
  });
});
