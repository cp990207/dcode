import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Row } from "../zcode/rows";
import { DEMO_TOOL_NOW } from "./visualFixture";
import { ToolCard, ToolGroup } from "./ToolCall";

function row(rowId: number, extra: Record<string, unknown> = {}): Row {
  return { rowId, kind: "toolCall", ...extra } as Row;
}

describe("ToolGroup", () => {
  it("shows the completed state and remaining names while collapsed", () => {
    const html = renderToStaticMarkup(
      <ToolGroup
        open={false}
        onToggle={() => undefined}
        rows={[
          row(1, { toolName: "Read", status: "success" }),
          row(2, { toolName: "Write", status: "success" }),
          row(3, { toolName: "Edit", status: "success" }),
          row(4, { toolName: "Bash", status: "success" }),
        ]}
      />,
    );

    expect(html).toContain("4 个工具调用");
    expect(html).toContain("Read · Write · Edit +1");
    expect(html).toContain("全部成功");
    expect(html).toContain('aria-label="展开工具调用（4 个，4/4 已返回，全部成功）"');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("tool-group-body");
  });

  it("keeps the active target visible while a running group is collapsed", () => {
    const html = renderToStaticMarkup(
      <ToolGroup
        open={false}
        onToggle={() => undefined}
        rows={[
          row(1, { toolName: "Read", status: "success" }),
          row(2, {
            toolName: "Bash",
            status: "running",
            startedAt: 1000,
            input: { description: "run unit tests", command: "pnpm test" },
          }),
        ]}
        fixedNow={2000}
      />,
    );

    expect(html).toContain("Bash · run unit tests");
    expect(html).toContain("1 执行中");
    expect(html).toContain("1/2 已返回");
    expect(html).toContain('data-state="running"');
  });

  it("shows one executing call and three waiting-to-start calls", () => {
    const html = renderToStaticMarkup(
      <ToolGroup
        open={false}
        onToggle={() => undefined}
        fixedNow={DEMO_TOOL_NOW}
        rows={[
          row(1, { toolName: "Bash", status: "running", startedAt: DEMO_TOOL_NOW - 12_000 }),
          row(2, { toolName: "Bash", status: "inputStreaming", input: { command: "git status" } }),
          row(3, { toolName: "Bash", status: "inputStreaming", input: { command: "git tag" } }),
          row(4, { toolName: "Bash", status: "inputStreaming", input: { command: "du -sh ." } }),
        ]}
      />,
    );

    expect(html).toContain("1 执行中");
    expect(html).toContain("3 等待开始");
    expect(html).toContain("0/4 已返回");
    expect(html).not.toContain("4 运行中");
  });

  it("shows multiple executing calls without a singular current summary", () => {
    const html = renderToStaticMarkup(
      <ToolGroup
        open={false}
        onToggle={() => undefined}
        fixedNow={DEMO_TOOL_NOW}
        rows={[
          row(1, {
            toolName: "Bash",
            status: "running",
            startedAt: DEMO_TOOL_NOW - 12_000,
            input: { command: "ls -la" },
          }),
          row(2, {
            toolName: "Bash",
            status: "running",
            startedAt: DEMO_TOOL_NOW - 10_000,
            input: { command: "du -sh ." },
          }),
          row(3, {
            toolName: "Bash",
            status: "inputStreaming",
            input: { command: "touch out.txt" },
          }),
        ]}
      />,
    );

    expect(html).toContain("2 执行中");
    expect(html).toContain("1 等待开始");
    expect(html).toContain("0/3 已返回");
    expect(html).not.toContain("当前 Bash");
  });

  it("surfaces failures while collapsed", () => {
    const html = renderToStaticMarkup(
      <ToolGroup
        open={false}
        onToggle={() => undefined}
        rows={[row(1, { toolName: "Write", status: "failed" })]}
      />,
    );

    expect(html).toContain("1 失败");
    expect(html).toContain('data-state="error"');
  });

  it("does not claim all success when one call was cancelled", () => {
    const html = renderToStaticMarkup(
      <ToolGroup
        open={false}
        onToggle={() => undefined}
        rows={[
          row(1, { toolName: "Read", status: "success" }),
          row(2, { toolName: "Bash", status: "cancelled" }),
        ]}
      />,
    );

    expect(html).toContain('data-state="cancelled"');
    expect(html).toContain("1 已取消");
    expect(html).not.toContain("全部成功");
  });

  it("keeps authoritative background Bash work visible below the tool rows", () => {
    const html = renderToStaticMarkup(
      <ToolGroup
        open
        onToggle={() => undefined}
        fixedNow={DEMO_TOOL_NOW}
        rows={[row(1, { toolName: "Bash", status: "success", startedAt: 1, endedAt: 2 })]}
        backgroundWorks={[
          {
            workId: "work-1",
            kind: "bash",
            title: "Run integration tests",
            status: "running",
            startedAt: DEMO_TOOL_NOW - 45_000,
            cancellable: true,
            anchorRowId: 1,
          },
        ]}
        actions={{ onCancelBackground: async () => undefined }}
      />,
    );

    expect(html).toContain("后台 Bash");
    expect(html).toContain("后台运行中");
    expect(html).toContain("已运行 45.0s");
    expect(html).toContain("停止后台任务");
    expect(html).not.toContain("全部成功");
  });

  it("does not count a matched background cancellation twice", () => {
    const html = renderToStaticMarkup(
      <ToolGroup
        open={false}
        onToggle={() => undefined}
        fixedNow={DEMO_TOOL_NOW}
        rows={[row(1, { toolName: "Bash", status: "cancelled", startedAt: 1, endedAt: 2 })]}
        backgroundWorks={[
          {
            workId: "work-1",
            kind: "bash",
            title: "cancelled tests",
            status: "cancelled",
            startedAt: 1,
            endedAt: 2,
            anchorRowId: 1,
          },
        ]}
      />,
    );

    expect(html).toContain("1 已取消");
    expect(html).not.toContain("2 已取消");
  });

  it("counts a matched running background operation once", () => {
    const html = renderToStaticMarkup(
      <ToolGroup
        open={false}
        onToggle={() => undefined}
        fixedNow={DEMO_TOOL_NOW}
        rows={[
          row(1, {
            toolName: "Bash",
            status: "running",
            createdAt: DEMO_TOOL_NOW - 5_000,
            startedAt: DEMO_TOOL_NOW - 5_000,
            input: { command: "pnpm test" },
          }),
        ]}
        backgroundWorks={[
          {
            workId: "work-1",
            kind: "bash",
            title: "running tests",
            status: "running",
            startedAt: DEMO_TOOL_NOW - 5_000,
            cancellable: true,
            anchorRowId: 1,
          },
        ]}
      />,
    );

    expect(html).toContain("1 后台运行");
    expect(html).not.toContain("1 执行中");
  });

  it("does not report an unknown tool status as returned", () => {
    const html = renderToStaticMarkup(
      <ToolGroup
        open={false}
        onToggle={() => undefined}
        rows={[row(1, { toolName: "Mystery", status: "future-status" })]}
      />,
    );

    expect(html).toContain("1 状态未知");
    expect(html).toContain("0/1 已返回");
    expect(html).not.toContain("已返回）");
  });
});

describe("ToolCard", () => {
  it("opens error details by default and uses the error tone", () => {
    const html = renderToStaticMarkup(
      <ToolCard
        row={row(1, {
          toolName: "Write",
          status: "failed",
          input: { file_path: "src/app.ts" },
          error: { message: "permission denied" },
        })}
      />,
    );

    expect(html).toContain('data-status="failed"');
    expect(html).toContain("is-error");
    expect(html).toContain('data-phase="error"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("permission denied");
    expect(html).toContain("复制工具结果");
  });

  it("keeps successful cards collapsed and exposes the full path to assistive tech", () => {
    const path = `very/long/workspace/path/${"segment/".repeat(12)}important-file.ts`;
    const html = renderToStaticMarkup(
      <ToolCard
        row={row(1, {
          toolName: "Read",
          status: "success",
          input: { file_path: path },
          outputPreview: { text: "ok" },
        })}
      />,
    );

    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('data-phase="success"');
    expect(html).not.toContain("data-completed");
    expect(html).toContain(path);
    expect(html).toContain("important-file.ts");
    expect(html).not.toContain("tool-body");
  });

  it("marks pending approval as busy without claiming it is running", () => {
    const html = renderToStaticMarkup(
      <ToolCard row={row(1, { toolName: "Write", status: "pendingApproval" })} />,
    );

    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("待审批");
    expect(html).toContain("is-pending");
  });

  it("renders live timing, bounded output and an honest timeout boundary", () => {
    const html = renderToStaticMarkup(
      <ToolCard
        fixedNow={DEMO_TOOL_NOW}
        row={row(1, {
          toolName: "Bash",
          status: "running",
          createdAt: DEMO_TOOL_NOW - 12_000,
          startedAt: DEMO_TOOL_NOW - 12_000,
          input: { command: "pnpm test", timeout: 30_000 },
          outputPreview: {
            text: "10 tests passed\n11 tests passed",
            fullText: "10 tests passed\n11 tests passed",
            totalBytes: 2048,
            totalLines: 11,
            linesEstimated: false,
          },
        })}
      />,
    );

    expect(html).toContain("tool-live-strip");
    expect(html).toContain('data-phase="running"');
    expect(html).toContain('data-active="true"');
    expect(html).toContain("已运行 12.0s");
    expect(html).toContain("请求时限 30s");
    expect(html).toContain("11 tests passed");
    expect(html).not.toContain("100%");
  });

  it("reports stale state without claiming the process is hung", () => {
    const html = renderToStaticMarkup(
      <ToolCard
        fixedNow={DEMO_TOOL_NOW}
        row={row(1, {
          toolName: "Bash",
          status: "running",
          createdAt: DEMO_TOOL_NOW - 120_000,
          startedAt: DEMO_TOOL_NOW - 120_000,
          input: { command: "pnpm test" },
        })}
      />,
    );

    expect(html).toContain('data-stale="urgent"');
    expect(html).toContain("未收到新状态");
    expect(html).not.toContain("卡死");
  });

  it("marks disconnected tool state as unconfirmed and disables stopping", () => {
    const html = renderToStaticMarkup(
      <ToolCard
        fixedNow={DEMO_TOOL_NOW}
        actions={{ connected: false, onStop: async () => undefined }}
        row={row(1, {
          toolName: "Bash",
          status: "running",
          createdAt: DEMO_TOOL_NOW - 1000,
          startedAt: DEMO_TOOL_NOW - 1000,
          input: { command: "pnpm test" },
        })}
      />,
    );

    expect(html).toContain('data-connected="false"');
    expect(html).toContain("连接已断开");
    expect(html).not.toContain("停止本轮");
  });
});
