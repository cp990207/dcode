import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { SubagentListItem } from "../zcode/subagents";
import { SubagentList } from "./SubagentList";

const NOW = 1_000_000;

function item(overrides: Partial<SubagentListItem> = {}): SubagentListItem {
  return {
    id: "child:one",
    title: "独立验收 ZCode 修复",
    status: "running",
    childSessionId: "child-one",
    startedAt: NOW - 97_000,
    source: "projection",
    ...overrides,
  };
}

describe("SubagentList", () => {
  it("renders status, title, fixed elapsed time and an accessible open button", () => {
    const html = renderToStaticMarkup(
      <SubagentList items={[item()]} now={NOW} onOpen={() => undefined} />,
    );

    expect(html).toContain("独立验收 ZCode 修复");
    expect(html).toContain('aria-label="运行中"');
    expect(html).toContain("1分37秒");
    expect(html).toContain('aria-label="打开子 Agent：独立验收 ZCode 修复"');
    expect(html).toContain("insights-subagent-row");
  });

  it("renders settled duration and failure/cancellation states", () => {
    const html = renderToStaticMarkup(
      <SubagentList
        now={NOW}
        items={[
          item({
            id: "child:success",
            title: "已完成任务",
            status: "success",
            startedAt: NOW - 5_000,
            endedAt: NOW - 1_000,
          }),
          item({ id: "child:failed", title: "失败任务", status: "failed" }),
          item({ id: "child:cancelled", title: "取消任务", status: "cancelled" }),
        ]}
      />,
    );

    expect(html).toContain("4秒");
    expect(html).toContain('data-subagent-status="success"');
    expect(html).toContain('aria-label="失败"');
    expect(html).toContain('data-subagent-status="cancelled"');
  });

  it("does not make a row without a child session clickable", () => {
    const html = renderToStaticMarkup(
      <SubagentList items={[item({ childSessionId: undefined })]} now={NOW} onOpen={() => undefined} />,
    );
    expect(html).toContain("独立验收 ZCode 修复");
    expect(html).not.toContain("打开子 Agent");
  });

  it("renders an empty state", () => {
    const html = renderToStaticMarkup(<SubagentList items={[]} now={NOW} />);
    expect(html).toContain("暂无子 Agent");
  });
});
