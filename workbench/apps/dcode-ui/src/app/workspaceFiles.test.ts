import { describe, expect, it } from "vitest";
import { normalizeWorkspaceFiles, workspaceFilesMissing } from "./workspaceFiles";

describe("workspace file references", () => {
  it("normalizes and deduplicates bounded search results", () => {
    expect(
      normalizeWorkspaceFiles([
        { name: "App.tsx", path: "D:/p/src/App.tsx", relativePath: "src/App.tsx", type: "file" },
        { name: "App.tsx", path: "D:/p/src/App.tsx", relativePath: "src/App.tsx", type: "file" },
        { name: "", path: "", relativePath: "", type: "file" },
      ]),
    ).toEqual([{ name: "App.tsx", path: "D:/p/src/App.tsx", relativePath: "src/App.tsx", type: "file" }]);
  });

  it("reports missing references without treating directories as files", () => {
    expect(
      workspaceFilesMissing(
        [
          { path: "D:/p/src/App.tsx", exists: true },
          { path: "D:/p/src/missing.ts", exists: false },
        ],
        ["D:/p/src/App.tsx", "D:/p/src/missing.ts"],
      ),
    ).toEqual(["D:/p/src/missing.ts"]);
  });
});
