import { describe, expect, it } from "vitest";
import { parseDiffLines } from "./diff";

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
