import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ContextInfo } from "../zcode/context";
import type { InsightRequest, SessionInsights } from "../zcode/sessionInsights";
import type { SubagentListItem } from "../zcode/subagents";
import {
  SessionInsightsPopover,
  type SessionInsightsPopoverProps,
} from "./SessionInsightsPopover";

const NOW = 1_700_000_000_000;

const info: ContextInfo = {
  used: 235_800,
  max: 1_000_000,
  percent: 23.58,
  level: "ok",
  breakdown: [],
  cumulative: {
    inputTokens: 235_800,
    outputTokens: 12_000,
    cacheReadTokens: 100_000,
    cacheWriteTokens: 10_000,
  },
};

function request(index: number): InsightRequest {
  return {
    id: `request-${index}`,
    messageId: `message-${index}`,
    partId: `part-${index}`,
    at: NOW - (21 - index) * 1_000,
    turn: 1,
    step: index + 1,
    input: 10_000 + index * 10,
    output: 100,
    reasoning: 20,
    cacheRead: 200,
    cacheWrite: 50,
    total: 10_100 + index * 10,
    summary: `请求 ${index}`,
  };
}

const insights: SessionInsights = {
  sessionId: "session-one",
  composition: {
    categories: [
      { id: "system_prompt", tokens: 1_000 },
      { id: "tool_prompt", tokens: 2_000 },
      { id: "skills", tokens: 500 },
      { id: "messages", tokens: 10_000 },
    ],
  },
  requests: Array.from({ length: 21 }, (_, index) => request(index)),
  toolCalls: 118,
  tools: [{ name: "Read", count: 118 }],
  commandRuns: 14,
  skillLoads: 4,
  skills: ["review"],
  todos: [],
  events: [],
  messageChars: { user: 1_000, assistant: 1_000, tool: 1_000 },
  messageCount: 42,
  truncated: false,
};

const subagents: SubagentListItem[] = [
  {
    id: "child:one",
    title: "独立验收 ZCode 修复",
    status: "running",
    childSessionId: "child-one",
    startedAt: NOW - 97_000,
    source: "projection",
  },
];

function props(overrides: Partial<SessionInsightsPopoverProps> = {}): SessionInsightsPopoverProps {
  return {
    info,
    insights,
    insightsLoading: false,
    subagents,
    workspaceLabel: "deepseek-harness",
    workspacePath: "D:\\project-dev\\deepseek-harness",
    anchorRef: { current: null },
    onClose: () => undefined,
    onOpenTimeline: () => undefined,
    onOpenSubagent: () => undefined,
    onRetry: () => undefined,
    inline: true,
    now: NOW,
    ...overrides,
  };
}

function render(overrides: Partial<SessionInsightsPopoverProps> = {}): string {
  return renderToStaticMarkup(<SessionInsightsPopover {...props(overrides)} />);
}

describe("SessionInsightsPopover", () => {
  it("renders the complete environment, context, chart, stats and subagent structure", () => {
    const html = render();

    expect(html).toContain("session-insights-popover");
    expect(html).toContain("insights-environment");
    expect(html).toContain("insights-context");
    expect(html).toContain("insights-context-head");
    expect(html).toContain("insights-subagents");
    expect(html).toContain('data-insights-section="environment"');
    expect(html).toContain('data-insights-section="context"');
    expect(html).toContain('data-insights-section="subagents"');
    expect(html).toContain("deepseek-harness");
    expect(html).toContain("D:\\project-dev");
    expect(html).toContain("<strong>235.8k</strong> / 1M tokens");
    expect(html).toContain("23.6%");
    expect(html.match(/data-context-part=/g)).toHaveLength(7);
    expect(html).toContain("insights-composition-bar");
    expect(html.match(/insights-delta-column/g)).toHaveLength(20);
    expect(html).toContain("insights-stats");
    expect(html.match(/insights-stat"/g)).toHaveLength(4);
    expect(html).toContain("<b>118</b> 工具");
    expect(html).toContain("<b>14</b> 命令");
    expect(html).toContain("<b>4</b> 技能");
    expect(html).toContain("<b>1</b> 子 Agent");
    expect(html).toContain("1分37秒");
    expect(html).toContain('aria-label="打开子 Agent：独立验收 ZCode 修复"');
    expect(html).toContain('aria-label="打开上下文时间线"');
    expect(html).toContain('data-si-context-summary=""');
    expect(html).toContain('data-context-usage-summary=""');
    expect(html).toContain("上下文已用");
    expect(html).toContain("~236K / 1M");
    expect(html).toContain("系统提示词");
    expect(html).toContain("工具定义");
    expect(html).toContain("对话消息");
    expect(html.indexOf('data-si-section="subagents"')).toBeLessThan(
      html.indexOf('data-si-context-summary=""'),
    );
    expect(html.match(/role="dialog"/g)).toHaveLength(1);
  });

  it("shows an empty context state without fabricating a card or subagent section", () => {
    const html = render({
      info: { ...info, used: 0, percent: 0 },
      insights: undefined,
      subagents: [],
    });

    expect(html).toContain("发起一轮对话后，这里会展示每次模型请求的上下文构成");
    expect(html).not.toContain("data-si-context-card");
    expect(html).not.toContain("insights-composition-bar");
    expect(html).not.toContain("insights-subagents");
    expect(html).not.toContain("data-si-context-summary");
  });

  it("shows twenty skeleton columns while insights load", () => {
    const html = render({
      info: { ...info, used: 0, percent: 0 },
      insights: undefined,
      insightsLoading: true,
      subagents: [],
    });

    expect(html.match(/data-delta-skeleton=/g)).toHaveLength(20);
    expect(html).toContain("正在读取会话洞察");
    expect(html).toContain('aria-busy="true"');
  });

  it("surfaces a retryable error even when no context data exists", () => {
    const html = render({
      info: { ...info, used: 0, percent: 0 },
      insights: undefined,
      insightsError: "读取会话洞察失败",
      subagents: [],
    });

    expect(html).toContain('role="alert"');
    expect(html).toContain("读取会话洞察失败");
    expect(html).toContain('aria-label="重试读取会话洞察"');
    expect(html).not.toContain("data-si-context-card");
  });

  it("caps the displayed percentage at 100.0", () => {
    const html = render({ info: { ...info, used: 1_200_000, percent: 120 } });
    expect(html).toContain("100.0%");
    expect(html).not.toContain("120.0%");
  });

  it("labels truncated statistics as a recent message window", () => {
    const html = render({
      insights: { ...insights, truncated: true, messageCount: 80 },
    });
    expect(html).toContain("统计范围：最近 80 条消息");
  });
});
