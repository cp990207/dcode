import { describe, expect, it } from "vitest";
import { approvalRisk, approvalShortcut } from "./approvals";

describe("approvalRisk", () => {
  it("marks shell commands as high risk", () => {
    expect(approvalRisk({ toolName: "Bash" })).toMatchObject({ level: "high" });
    expect(approvalRisk({ toolName: "Shell" }).reason).toContain("命令");
  });

  it("marks file writes and edits as medium risk", () => {
    expect(approvalRisk({ toolName: "Write" })).toMatchObject({ level: "medium" });
    expect(approvalRisk({ toolName: "Edit" }).reason).toContain("文件");
  });

  it("marks reads as low risk", () => {
    expect(approvalRisk({ toolName: "Read" })).toMatchObject({ level: "low" });
  });

  it("uses file diff size to escalate risk", () => {
    expect(
      approvalRisk({
        toolName: "Write",
        display: { kind: "file_diff", filePath: "a.ts", additions: 2, deletions: 1 },
      }),
    ).toEqual({ level: "medium", reason: "将修改 a.ts（+2 −1）。" });

    expect(
      approvalRisk({
        toolName: "Write",
        display: { kind: "file_diff", filePath: "large.ts", additions: 300, deletions: 0 },
      }),
    ).toEqual({ level: "high", reason: "将修改 large.ts，共 300 行变更。" });
  });

  it("falls back to a generic medium-risk explanation", () => {
    expect(approvalRisk({ toolName: "CustomTool" })).toMatchObject({ level: "medium" });
  });
});

describe("approvalShortcut", () => {
  it("maps A / Shift+A / D", () => {
    expect(approvalShortcut({ key: "a" })).toBe("allowOnce");
    expect(approvalShortcut({ key: "A", shiftKey: true })).toBe("allowAlways");
    expect(approvalShortcut({ key: "d" })).toBe("deny");
  });

  it("ignores typing, repeat and modifier combinations", () => {
    expect(approvalShortcut({ key: "a", typing: true })).toBeUndefined();
    expect(approvalShortcut({ key: "a", repeat: true })).toBeUndefined();
    expect(approvalShortcut({ key: "a", ctrlKey: true })).toBeUndefined();
    expect(approvalShortcut({ key: "a", metaKey: true })).toBeUndefined();
    expect(approvalShortcut({ key: "a", altKey: true })).toBeUndefined();
  });

  it("ignores unrelated keys", () => {
    expect(approvalShortcut({ key: "Escape" })).toBeUndefined();
  });
});
