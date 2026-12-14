import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { InsightTodo } from "../zcode/sessionInsights";
import { TaskDock } from "./TaskDock";

const todos: InsightTodo[] = [
  { content: "读取配置", status: "completed" },
  { content: "定位入口", status: "completed" },
  { content: "补充回归", status: "completed" },
  { content: "实现时间线", status: "in_progress" },
  { content: "运行测试", status: "pending" },
  { content: "更新文档", status: "pending" },
];

describe("TaskDock", () => {
  it("renders the ordered status counts with wide-space separators", () => {
    const html = renderToStaticMarkup(<TaskDock todos={todos} />);

    expect(html).toContain('data-testid="task-dock"');
    expect(html).toContain('aria-label="任务"');
    expect(html).toContain("3 已完成\u2002·\u20021 进行中\u2002·\u20022 待处理");
  });

  it("starts collapsed and exposes stable integration selectors", () => {
    const html = renderToStaticMarkup(<TaskDock todos={todos} />);

    expect(html).toContain("task-dock");
    expect(html).toContain("task-dock-header");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("task-dock-list");
    expect(html).not.toContain("实现时间线");
  });

  it("omits zero-count segments", () => {
    const html = renderToStaticMarkup(
      <TaskDock
        todos={[
          { content: "等待处理", status: "pending" },
          { content: "同样等待", status: "pending" },
        ]}
      />,
    );

    expect(html).toContain("2 待处理");
    expect(html).not.toContain("已完成");
    expect(html).not.toContain("进行中");
  });

  it("renders the scrollable checklist only when expanded", () => {
    const longContent = "这是一个需要单行省略而不是换行占用输入区高度的很长任务描述";
    const html = renderToStaticMarkup(
      <TaskDock
        initialExpanded
        todos={[...todos, { content: longContent, status: "pending" }]}
      />,
    );

    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("task-dock-list");
    expect(html).toContain('data-status="completed"');
    expect(html).toContain('data-status="in_progress"');
    expect(html).toContain('data-status="pending"');
    expect(html).toContain(longContent);
    expect(html).toContain(`title="${longContent}"`);
  });

  it("renders nothing for an empty task list", () => {
    expect(renderToStaticMarkup(<TaskDock todos={[]} />)).toBe("");
  });

  it("keeps the 180px list and reduced-motion rules in the isolated sheet", () => {
    const css = readFileSync(
      new URL("./styles-session-timeline.css", import.meta.url),
      "utf8",
    );

    expect(css).toMatch(/\.session-task-dock__list\s*\{[^}]*max-height:\s*180px/s);
    expect(css).toMatch(/\.session-task-dock__content\s*\{[^}]*text-overflow:\s*ellipsis/s);
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });
});
