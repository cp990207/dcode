import { describe, expect, it } from "vitest";
import { normalizeWorkspaceReference } from "../zcode/workspacePaths";

describe("normalizeWorkspaceReference", () => {
  it("accepts workspace-relative files and directories", () => {
    expect(normalizeWorkspaceReference("src/app.tsx")).toBe("src/app.tsx");
    expect(normalizeWorkspaceReference("Dockerfile")).toBe("Dockerfile");
    expect(normalizeWorkspaceReference("src/../README.md")).toBe("README.md");
  });

  it("rejects absolute paths and traversal outside the workspace", () => {
    expect(normalizeWorkspaceReference("../secret.txt")).toBeUndefined();
    expect(normalizeWorkspaceReference("src/../../secret.txt")).toBeUndefined();
    expect(normalizeWorkspaceReference("D:/secret.txt")).toBeUndefined();
    expect(normalizeWorkspaceReference("\\\\server\\share\\secret.txt")).toBeUndefined();
  });
});
