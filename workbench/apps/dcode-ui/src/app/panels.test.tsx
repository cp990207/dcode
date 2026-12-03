import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ContextPopover } from "./ContextPopover";
import { PlanPanel } from "./PlanPanel";
import type { ContextInfo } from "../zcode/context";

const contextInfo: ContextInfo = {
  used: 12_500,
  max: 200_000,
  percent: 6.25,
  threshold: 170_000,
  thresholdPercent: 85,
  level: "ok",
  cache: {
    inputTokens: 1000,
    cacheReadTokens: 600,
    cacheWriteTokens: 200,
    hitRate: 0.6,
  },
  breakdown: [{ source: "messages", label: "消息历史", chars: 5000, share: 0.5 }],
  cumulative: {
    inputTokens: 12_000,
    outputTokens: 3_000,
    cacheReadTokens: 600,
    cacheWriteTokens: 200,
  },
};

describe("PlanPanel", () => {
  it("renders items, progress and status classes", () => {
    const html = renderToStaticMarkup(
      <PlanPanel
        plan={{
          items: [
            { id: "1", content: "读取配置", status: "completed" },
            { id: "2", content: "执行修改", status: "in_progress" },
          ],
        }}
      />,
    );
    expect(html).toContain("计划");
    expect(html).toContain("1/2");
    expect(html).toContain("plan-meter");
    expect(html).toContain("plan-item completed");
    expect(html).toContain("plan-item inProgress");
  });

  it("shows an empty state", () => {
    const html = renderToStaticMarkup(<PlanPanel plan={{ items: [] }} />);
    expect(html).toContain("暂无计划");
  });
});

describe("ContextPopover", () => {
  it("shows a compact empty state", () => {
    const html = renderToStaticMarkup(
      <ContextPopover
        info={{
          used: 0,
          max: 0,
          percent: 0,
          level: "ok",
          breakdown: [],
          cumulative: {
            inputTokens: 0,
            outputTokens: 0,
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
          },
        }}
        inline
      />,
    );
    expect(html).toContain("暂无上下文数据");
    expect(html).not.toContain("cp-bar");
    expect(html).not.toContain("系统提示词");
  });

  it("renders the reading, segmented bar and three legend rows", () => {
    const html = renderToStaticMarkup(<ContextPopover info={contextInfo} inline />);
    expect(html).toContain("上下文已用");
    expect(html).toContain("6%");
    expect(html).toContain("~12.5K / 200K");
    expect(html).toContain("cp-bar");
    expect(html).toContain("系统提示词");
    expect(html).toContain("工具定义");
    expect(html).toContain("对话消息");
    expect(html).toContain("~12.5K");
    expect(html).toContain("缓存命中 60%");
    expect(html).not.toContain("暂无上下文数据");
  });

  it("shows a threshold warning only when the level is not ok", () => {
    const warn = renderToStaticMarkup(
      <ContextPopover info={{ ...contextInfo, level: "warn" }} inline />,
    );
    expect(warn).toContain("接近自动压缩阈值");
    const ok = renderToStaticMarkup(<ContextPopover info={contextInfo} inline />);
    expect(ok).not.toContain("接近自动压缩阈值");
  });
});
