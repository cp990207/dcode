import { describe, expect, it } from "vitest";
import type { BackgroundWorkSummary } from "@zcode/shared/zcode-protocol-v4";
import type { Row } from "./rows";
import {
  backgroundWorkElapsedMs,
  classifyToolStage,
  findToolBackgroundWork,
  formatToolBytes,
  toolActivity,
  unmatchedBackgroundWorks,
  type ToolTiming,
} from "./toolActivity";

const NOW = 1_800_000_000_000;
const aligned: ToolTiming = { now: NOW, aligned: true, observedAt: NOW - 12_000 };
const observed: ToolTiming = { now: NOW, aligned: false, observedAt: NOW - 12_000 };

function row(extra: Record<string, unknown> = {}): Row {
  return { rowId: 1, kind: "toolCall", toolName: "Bash", ...extra } as Row;
}

function work(extra: Partial<BackgroundWorkSummary> = {}): BackgroundWorkSummary {
  return {
    workId: "work-1",
    kind: "bash",
    title: "background tests",
    status: "running",
    startedAt: NOW - 45_000,
    cancellable: true,
    anchorRowId: null,
    ...extra,
  };
}

describe("tool stage classification", () => {
  it("separates parameter input, scheduled waiting, approval and execution", () => {
    expect(classifyToolStage(row({ status: "inputStreaming" }))).toBe("input");
    expect(classifyToolStage(row({ status: "inputStreaming", input: { command: "pnpm test" } }))).toBe(
      "queued",
    );
    expect(classifyToolStage(row({ status: "pendingApproval" }))).toBe("approval");
    expect(classifyToolStage(row({ status: "running" }))).toBe("starting");
    expect(classifyToolStage(row({ status: "running", startedAt: NOW - 1000 }))).toBe("running");
    expect(classifyToolStage(row({ status: "resultPending" }))).toBe("resultPending");
  });

  it("uses structured background identities only", () => {
    const background = work({ anchorRowId: 7 });
    expect(
      findToolBackgroundWork(row({ rowId: 7, workId: "other" }), [background]),
    ).toBeUndefined();
    expect(findToolBackgroundWork(row({ rowId: 7 }), [background])?.workId).toBe("work-1");
    expect(findToolBackgroundWork(row({ rowId: 8, workId: "work-1" }), [background])?.workId).toBe(
      "work-1",
    );
    expect(
      findToolBackgroundWork(row({ rowId: 9, input: { command: "background tests" } }), [background]),
    ).toBeUndefined();
    expect(classifyToolStage(row({ status: "success" }), background)).toBe("backgroundRunning");
  });

  it("maps background terminal states without reviving the tool row", () => {
    expect(classifyToolStage(row({ status: "success" }), work({ status: "failed" }))).toBe("error");
    expect(classifyToolStage(row({ status: "success" }), work({ status: "cancelled" }))).toBe(
      "cancelled",
    );
    expect(classifyToolStage(row({ status: "success", backgrounded: true }))).toBe(
      "backgroundUnknown",
    );
  });

  it("keeps background work visible when no tool rows are loaded", () => {
    const background = work();
    expect(unmatchedBackgroundWorks([], [background])).toEqual([background]);
    expect(unmatchedBackgroundWorks([row({ rowId: 1 })], [background])).toEqual([background]);
    expect(
      unmatchedBackgroundWorks([row({ rowId: 1, workId: "work-1" })], [background]),
    ).toEqual([]);
  });
});

describe("tool activity timing", () => {
  it("uses calibrated protocol time for live elapsed time", () => {
    const activity = toolActivity(
      row({ status: "running", createdAt: NOW - 20_000, startedAt: NOW - 12_000 }),
      aligned,
    );
    expect(activity.elapsedMs).toBe(12_000);
    expect(activity.active).toBe(true);
  });

  it("falls back to observation time when calibration is unavailable", () => {
    const activity = toolActivity(
      row({ status: "running", createdAt: NOW - 20_000, startedAt: NOW - 12_000 }),
      observed,
    );
    expect(activity.elapsedMs).toBe(12_000);
  });

  it("freezes terminal duration from server timestamps", () => {
    const activity = toolActivity(
      row({ status: "success", startedAt: NOW - 5000, endedAt: NOW - 1000 }),
      aligned,
    );
    expect(activity.durationMs).toBe(4000);
    expect(activity.elapsedMs).toBe(4000);
    expect(activity.active).toBe(false);
    expect(activity.returned).toBe(true);
  });

  it("prefers the background process duration over the foreground launcher duration", () => {
    const activity = toolActivity(
      row({ status: "success", durationMs: 3200, startedAt: NOW - 3200, endedAt: NOW }),
      aligned,
      work({ status: "cancelled", startedAt: NOW - 987, endedAt: NOW }),
    );
    expect(activity.stage).toBe("cancelled");
    expect(activity.durationMs).toBe(987);
  });

  it("calculates background elapsed time from the work entry", () => {
    expect(backgroundWorkElapsedMs(work(), aligned)).toBe(45_000);
    expect(backgroundWorkElapsedMs(work({ endedAt: NOW - 1000 }), aligned)).toBe(44_000);
    expect(
      backgroundWorkElapsedMs(
        work({ status: "resultPending", startedAt: NOW - 45_000, endedAt: NOW - 5_000 }),
        aligned,
      ),
    ).toBe(5_000);
  });

  it("uses the task observation start when the clock is not calibrated", () => {
    expect(
      backgroundWorkElapsedMs(work(), { ...observed, observedAt: NOW - 5_000 }),
    ).toBe(5_000);
  });

  it("measures result-pending wait from the end of execution", () => {
    const activity = toolActivity(
      row({ status: "success" }),
      aligned,
      work({ status: "resultPending", startedAt: NOW - 45_000, endedAt: NOW - 5_000 }),
    );
    expect(activity.stage).toBe("backgroundResult");
    expect(activity.elapsedMs).toBe(5_000);
  });
});

describe("Bash timeout boundaries", () => {
  it("reports an explicit request without inventing a completion promise", () => {
    const activity = toolActivity(
      row({ status: "running", startedAt: NOW - 12_000, input: { command: "pnpm test", timeout: 30_000 } }),
      aligned,
    );
    expect(activity.timeout).toMatchObject({
      kind: "explicit",
      requestedMs: 30_000,
      effectiveMs: 30_000,
      overdue: false,
    });
    expect(activity.timeout?.note).toContain("可能转后台");
    expect(activity.timeout?.note).toContain("不代表命令完成");
  });

  it("labels the default policy as approximate", () => {
    const activity = toolActivity(
      row({ status: "running", startedAt: NOW - 1000, input: { command: "pnpm test" } }),
      aligned,
    );
    expect(activity.timeout?.kind).toBe("default");
    expect(activity.timeout?.label).toContain("默认");
    expect(activity.timeout?.label).toContain("2m");
  });

  it("does not attach a foreground deadline to explicit background commands", () => {
    const activity = toolActivity(
      row({
        status: "running",
        startedAt: NOW - 1000,
        input: { command: "pnpm test", run_in_background: true },
      }),
      aligned,
    );
    expect(activity.timeout?.kind).toBe("background");
    expect(activity.timeout?.effectiveMs).toBeUndefined();
  });

  it("flags an overdue request without declaring a timeout terminal state", () => {
    const activity = toolActivity(
      row({ status: "running", startedAt: NOW - 40_000, input: { command: "pnpm test", timeout: 30_000 } }),
      aligned,
    );
    expect(activity.stage).toBe("running");
    expect(activity.timeout?.overdue).toBe(true);
    expect(activity.detail).toContain("已超过请求时限");
  });
});

describe("output, progress and stale state", () => {
  it("keeps the bounded preview separate from the final result", () => {
    const activity = toolActivity(
      row({
        status: "running",
        startedAt: NOW - 1000,
        outputPreview: {
          text: "line 9\nline 10",
          fullText: "line 1\nline 10",
          totalBytes: 2048,
          totalLines: 10,
          linesEstimated: true,
        },
      }),
      aligned,
    );
    expect(activity.outputPreview).toMatchObject({
      text: "line 1\nline 10",
      tail: "line 9\nline 10",
      totalBytes: 2048,
      totalLines: 10,
      linesEstimated: true,
    });
    expect(activity.latestOutputLine).toBe("line 10");
  });

  it("accepts only real MCP progress values", () => {
    const activity = toolActivity(
      row({
        status: "running",
        startedAt: NOW - 1000,
        progress: { fraction: 0.25, total: 4, message: "1/4", updatedAt: NOW - 500 },
      }),
      aligned,
    );
    expect(activity.progress).toEqual({ fraction: 0.25, total: 4, message: "1/4", updatedAt: NOW - 500 });
    expect(
      toolActivity(row({ status: "running", startedAt: NOW - 1000, progress: { fraction: 4 } }), aligned)
        .progress?.fraction,
    ).toBe(1);
  });

  it("escalates stale notices without claiming the process is hung", () => {
    const notice = toolActivity(
      row({ status: "running", startedAt: NOW - 30_000 }),
      aligned,
      undefined,
      NOW - 30_000,
    );
    const urgent = toolActivity(
      row({ status: "running", startedAt: NOW - 120_000 }),
      aligned,
      undefined,
      NOW - 120_000,
    );
    expect(notice.staleLevel).toBe("notice");
    expect(urgent.staleLevel).toBe("urgent");
    expect(urgent.detail).toContain("未收到新状态");
    expect(urgent.detail).not.toContain("卡死");
  });

  it("formats bounded byte counts", () => {
    expect(formatToolBytes(0)).toBe("0 B");
    expect(formatToolBytes(1024)).toBe("1 KB");
    expect(formatToolBytes(1024 * 1024)).toBe("1 MB");
  });
});
