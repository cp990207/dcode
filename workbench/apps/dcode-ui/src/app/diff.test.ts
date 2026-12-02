import { describe, expect, it } from "vitest";
import { buildSideBySide, parseDiffLines } from "./diff";

describe("parseDiffLines", () => {
  it("classifies hunk, add, delete and context lines", () => {
    const lines = parseDiffLines({
      filePath: "README.md",
      additions: 1,
      deletions: 1,
      structuredPatch: [
        {
          lines: ["@@ -1,3 +1,3 @@", " # title", "-old", "+new", " tail"],
        },
      ],
    });

    expect(lines).toEqual([
      { type: "hunk", text: "@@ -1,3 +1,3 @@" },
      { type: "context", text: "# title" },
      { type: "del", text: "old" },
      { type: "add", text: "new" },
      { type: "context", text: "tail" },
    ]);
  });
});

describe("buildSideBySide", () => {
  it("pairs deletions and additions into replace rows", () => {
    const rows = buildSideBySide([
      { type: "hunk", text: "@@" },
      { type: "context", text: "same" },
      { type: "del", text: "old" },
      { type: "add", text: "new" },
    ]);

    expect(rows).toEqual([
      { type: "hunk", text: "@@" },
      { type: "context", text: "same" },
      { type: "change", left: "old", right: "new", change: "replace" },
    ]);
  });

  it("renders pure deletions with an empty right side", () => {
    expect(buildSideBySide([{ type: "del", text: "old" }])).toEqual([
      { type: "change", left: "old", right: undefined, change: "del" },
    ]);
  });

  it("renders pure additions with an empty left side", () => {
    expect(buildSideBySide([{ type: "add", text: "new" }])).toEqual([
      { type: "change", left: undefined, right: "new", change: "add" },
    ]);
  });

  it("handles uneven deletion/addition runs", () => {
    const rows = buildSideBySide([
      { type: "del", text: "old 1" },
      { type: "del", text: "old 2" },
      { type: "add", text: "new 1" },
    ]);
    expect(rows).toEqual([
      { type: "change", left: "old 1", right: "new 1", change: "replace" },
      { type: "change", left: "old 2", right: undefined, change: "del" },
    ]);
  });

  it("keeps hunks and contexts between change runs", () => {
    const rows = buildSideBySide([
      { type: "del", text: "a" },
      { type: "add", text: "b" },
      { type: "hunk", text: "@@ -10 +10 @@" },
      { type: "context", text: "middle" },
      { type: "add", text: "c" },
    ]);
    expect(rows.map((row) => row.type)).toEqual(["change", "hunk", "context", "change"]);
  });

  it("returns an empty list for empty input", () => {
    expect(buildSideBySide([])).toEqual([]);
  });
});
