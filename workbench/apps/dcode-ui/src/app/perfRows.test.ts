import { describe, expect, it } from "vitest";
import { makePerfRows } from "./perfRows";
import { messageFoldMeta } from "../markdown/messageFold";
import { splitTurns } from "../zcode/turns";

describe("makePerfRows", () => {
  it("creates the requested number of turns with unique row ids", () => {
    const rows = makePerfRows(500);
    const { turns } = splitTurns(rows);
    expect(turns).toHaveLength(500);
    expect(new Set(rows.map((row) => row.rowId)).size).toBe(rows.length);
  });

  it("includes tool calls and long outputs in a deterministic pattern", () => {
    const rows = makePerfRows(10);
    expect(rows.filter((row) => row.kind === "toolCall")).toHaveLength(4);
    const assistant = rows.filter((row) => row.kind === "assistantText");
    expect(assistant).toHaveLength(10);
    expect(messageFoldMeta(String(assistant[0].text)).long).toBe(true);
    expect(messageFoldMeta(String(assistant[1].text)).long).toBe(false);
  });
});
