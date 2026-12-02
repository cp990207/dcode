import { describe, expect, it } from "vitest";
import {
  describeRewindError,
  normalizeFileRewindPreview,
  rewindEligibility,
  summarizeRewind,
} from "./rewind";
import type { Row } from "./rows";

describe("file rewind preview", () => {
  it("normalizes and sorts safe, unsafe and ignored files", () => {
    const preview = normalizeFileRewindPreview({
      canApply: true,
      safeFiles: [
        { path: "src/b.ts", action: "delete", operationCount: 1, toolNames: ["Write"] },
        { path: "src/a.ts", action: "restore", operationCount: 2, toolNames: ["Edit", "Write"] },
      ],
      unsafeFiles: [
        {
          path: "src/c.ts",
          operationCount: 1,
          toolNames: ["Edit"],
          reason: "external_modified",
          currentHash: "abc",
        },
      ],
      ignoredFiles: [
        { path: "src/d.ts", operationCount: 1, toolNames: ["Bash"], reason: "bash_ignored" },
      ],
    });

    expect(preview.canApply).toBe(true);
    expect(preview.safeFiles.map((file) => file.path)).toEqual(["src/a.ts", "src/b.ts"]);
    expect(preview.unsafeFiles[0].reason).toBe("external_modified");
    expect(preview.ignoredFiles[0].reason).toBe("bash_ignored");
  });

  it("keeps malformed payloads safe", () => {
    const preview = normalizeFileRewindPreview({ safeFiles: [{ action: "restore" }, null] });

    expect(preview.canApply).toBe(false);
    expect(preview.safeFiles).toEqual([]);
    expect(preview.unsafeFiles).toEqual([]);
    expect(preview.ignoredFiles).toEqual([]);
  });

  it("summarizes restore and delete counts", () => {
    const preview = normalizeFileRewindPreview({
      canApply: true,
      safeFiles: [
        { path: "a", action: "restore", operationCount: 1, toolNames: [] },
        { path: "b", action: "delete", operationCount: 1, toolNames: [] },
        { path: "c", action: "delete", operationCount: 2, toolNames: ["Write"] },
      ],
      unsafeFiles: [{ path: "d", reason: "file_read_failed", operationCount: 1, toolNames: [] }],
      ignoredFiles: [],
    });

    expect(summarizeRewind(preview)).toEqual({
      safe: 3,
      unsafe: 1,
      ignored: 0,
      restores: 1,
      deletes: 2,
    });
  });
});

describe("rewind eligibility", () => {
  const baseRow = {
    rowId: 3,
    kind: "turnHeader",
    state: "completedSuccess",
    entityId: "turn-3",
    fileChanges: { additions: 2, deletions: 0, files: 1 },
    actions: { canRewindFiles: true },
  } as Row;
  const allowed = { rewindFiles: { allowed: true } };

  it("allows a completed turn with file changes when the session lock is open", () => {
    expect(rewindEligibility(baseRow, allowed)).toEqual({ allowed: true });
  });

  it("rejects rows without file changes or the canRewindFiles flag", () => {
    expect(rewindEligibility({ ...baseRow, fileChanges: undefined }, allowed)).toEqual({
      allowed: false,
      reason: "no-file-changes",
    });
    expect(rewindEligibility({ ...baseRow, actions: {} }, allowed)).toEqual({
      allowed: false,
      reason: "not-rewindable",
    });
  });

  it("rejects reverted turns and a locked session", () => {
    expect(
      rewindEligibility(
        { ...baseRow, fileChanges: { additions: 2, deletions: 0, files: 1, state: "reverted" } },
        allowed,
      ),
    ).toEqual({ allowed: false, reason: "reverted" });
    expect(
      rewindEligibility(baseRow, { rewindFiles: { allowed: false, reasonCode: "session.running" } }),
    ).toEqual({ allowed: false, reason: "locked" });
  });
});

describe("rewind error messages", () => {
  it("maps stale CAS watermarks to a retry hint", () => {
    expect(describeRewindError(new Error("proto.staleRevision"))).toContain("重新打开");
    expect(describeRewindError(new Error("proto.staleLogEpoch"))).toContain("重新打开");
  });

  it("keeps unknown errors for troubleshooting", () => {
    expect(describeRewindError(new Error("fault.fileRewindPreview.unsupported"))).toBe(
      "fault.fileRewindPreview.unsupported",
    );
  });
});
