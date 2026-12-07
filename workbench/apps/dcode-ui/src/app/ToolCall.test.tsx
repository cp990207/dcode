import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Row } from "../zcode/rows";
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
    expect(html).toContain('aria-label="展开工具调用（4 个，全部成功）"');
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
            input: { description: "run unit tests", command: "pnpm test" },
          }),
        ]}
      />,
    );

    expect(html).toContain("Bash · run unit tests");
    expect(html).toContain("1 运行中");
    expect(html).toContain("1/2");
    expect(html).toContain('data-state="running"');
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
    expect(html).toContain("已结束");
    expect(html).not.toContain("全部成功");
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
});
