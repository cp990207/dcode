import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { SessionInsights } from "../zcode/sessionInsights";
import {
  ContextTimelineView,
  nextTimelineIndex,
  type ContextTimelineViewProps,
} from "./ContextTimelineView";

const at = (minute: number) => Date.parse(`2026-12-14T07:${String(minute).padStart(2, "0")}:00Z`);

const insights: SessionInsights = {
  sessionId: "session-1",
  requests: [
    {
      id: "r1",
      messageId: "m1",
      partId: "p1",
      at: at(0),
      turn: 1,
      step: 1,
      input: 1_000,
      output: 100,
      reasoning: 20,
      cacheRead: 600,
      cacheWrite: 200,
      total: 1_100,
      summary: "读取配置 · Read",
    },
    {
      id: "r2",
      messageId: "m2",
      partId: "p2",
      at: at(1),
      turn: 1,
      step: 2,
      input: 1_500,
      output: 200,
      reasoning: 30,
      cacheRead: 900,
      cacheWrite: 300,
      total: 1_700,
      summary: "执行修改 · Edit",
    },
    {
      id: "r3",
      messageId: "m3",
      partId: "p3",
      at: at(2),
      turn: 2,
      step: 1,
      input: 800,
      output: 150,
      reasoning: 10,
      cacheRead: 500,
      cacheWrite: 100,
      total: 950,
      summary: "汇总结果",
    },
  ],
  toolCalls: 2,
  tools: [
    { name: "Read", count: 1 },
    { name: "Edit", count: 1 },
  ],
  commandRuns: 0,
  skillLoads: 0,
  skills: [],
  todos: [],
  events: [
    { id: "e1", at: at(1) + 30_000, kind: "compaction", label: "上下文压缩" },
    { id: "e2", at: at(2) + 30_000, kind: "model", label: "模型切换" },
  ],
  messageChars: { user: 20, assistant: 80, tool: 40 },
  messageCount: 3,
  truncated: false,
};

function render(overrides: Partial<ContextTimelineViewProps> = {}) {
  return renderToStaticMarkup(
    <ContextTimelineView
      insights={insights}
      loading={false}
      error={undefined}
      onRetry={() => undefined}
      {...overrides}
    />,
  );
}

describe("ContextTimelineView", () => {
  it("renders Step/Total controls, real request columns and all token buckets", () => {
    const html = render();

    expect(html).toContain("context-timeline-view");
    expect(html).toContain("timeline-controls");
    expect(html).toContain("timeline-chart");
    expect(html).toContain('data-control="granularity-step" aria-pressed="true"');
    expect(html).toContain('data-control="mode-total" aria-pressed="true"');
    expect(html).toContain('data-control="overview" aria-pressed="false"');
    expect(html.match(/data-testid="timeline-bar"/g)).toHaveLength(3);
    expect(html.match(/class="session-timeline__bar-slot timeline-column"/g)).toHaveLength(3);
    expect(html).toContain('data-bucket="input" data-value="300"');
    expect(html).toContain('data-bucket="cacheRead" data-value="900"');
    expect(html).toContain('data-bucket="cacheWrite" data-value="300"');
    expect(html).toContain('data-bucket="output" data-value="200"');
    expect(html).not.toContain('data-testid="timeline-details"');
  });

  it("renders signed adjacent deltas below and above the zero line", () => {
    const html = render({ initialMode: "delta" });

    expect(html).toContain('data-control="mode-delta" aria-pressed="true"');
    expect(html).toContain('data-mode="delta"');
    expect(html).toContain('data-sign="positive"');
    expect(html).toContain('data-sign="negative"');
    expect(html).toContain('data-bucket="cacheRead" data-value="-400"');
    expect(html).toContain("负值在零线下方");
    expect(html).toContain("基准");
  });

  it("aggregates columns by Turn and carries events to the nearest request", () => {
    const html = render({ initialGranularity: "turn" });

    expect(html).toContain('data-control="granularity-turn" aria-pressed="true"');
    expect(html.match(/data-testid="timeline-bar"/g)).toHaveLength(2);
    expect(html).toMatch(/data-request-id="turn:1"[^>]*data-request-count="2"/);
    expect(html).toContain("第 1 轮");
    expect(html).toContain("第 2 轮");
  });

  it("maps event flags onto the nearest preceding request column", () => {
    const html = render();
    const secondBarStart = html.indexOf('data-request-id="r2"');
    const secondBar = html.slice(secondBarStart, html.indexOf("</button>", secondBarStart));
    const thirdBarStart = html.indexOf('data-request-id="r3"');
    const thirdBar = html.slice(thirdBarStart, html.indexOf("</button>", thirdBarStart));

    expect(secondBar).toContain('data-event-kind="compaction"');
    expect(secondBar).toContain("上下文压缩");
    expect(thirdBar).toContain('data-event-kind="model"');
    expect(thirdBar).toContain("模型切换");
  });

  it("pins request details with exact token metrics, time and tool summary", () => {
    const html = render({
      initialSelectedId: "r2",
      now: at(5),
    });

    expect(html).toContain('data-testid="timeline-details"');
    expect(html).toContain("timeline-detail");
    expect(html).toMatch(/data-request-id="r2"[^>]*aria-pressed="true"/);
    expect(html).toContain('data-metric="input">1,500</dd>');
    expect(html).toContain('data-metric="output">200</dd>');
    expect(html).toContain('data-metric="reasoning">30</dd>');
    expect(html).toContain('data-metric="cacheRead">900</dd>');
    expect(html).toContain('data-metric="cacheWrite">300</dd>');
    expect(html).toContain('data-metric="total">1,700</dd>');
    expect(html).toContain("4 分钟前");
    expect(html).toContain("消息 / 工具摘要");
    expect(html).toContain("执行修改 · Edit");
  });

  it("shows signed bucket details in Delta mode", () => {
    const html = render({ initialMode: "delta", initialSelectedId: "r2" });

    expect(html).toContain("相邻变化");
    expect(html).toContain('data-delta-bucket="input">+100</dd>');
    expect(html).toContain('data-delta-bucket="cacheRead">+300</dd>');
    expect(html).toContain('data-delta-bucket="cacheWrite">+100</dd>');
    expect(html).toContain('data-delta-bucket="output">+100</dd>');
  });

  it("supports the fit-to-width overview control", () => {
    const html = render({ initialOverview: true });

    expect(html).toContain('data-control="overview" aria-pressed="true"');
    expect(html).toContain('data-overview="true"');
    expect(html).toContain("session-timeline__plot is-overview");
  });

  it("renders the honest empty state without request columns", () => {
    const html = render({
      insights: { ...insights, requests: [], events: [], messageCount: 0 },
    });

    expect(html).toContain("发起一轮对话后，这里会展示每次模型请求的上下文构成");
    expect(html).not.toContain('data-testid="timeline-bar"');
    expect(html).not.toContain('data-testid="timeline-details"');
  });

  it("labels a truncated message window instead of implying full history", () => {
    const html = render({ insights: { ...insights, truncated: true, messageCount: 40 } });
    const empty = render({
      insights: { ...insights, requests: [], events: [], messageCount: 40, truncated: true },
    });

    expect(html).toContain("统计范围：最近 40 条消息");
    expect(empty).toContain("统计范围：最近 40 条消息");
  });

  it("renders loading and error/retry states before data exists", () => {
    const loading = render({ insights: undefined, loading: true });
    const error = render({ insights: undefined, error: "读取会话失败" });

    expect(loading).toContain('role="status"');
    expect(loading).toContain('aria-busy="true"');
    expect(loading).toContain("正在加载会话洞察");
    expect(error).toContain('role="alert"');
    expect(error).toContain("读取会话失败");
    expect(error).toContain("重试");
  });

  it("keeps existing columns visible during refresh or refresh failure", () => {
    const loading = render({ loading: true });
    const error = render({ error: "刷新失败" });

    expect(loading).toContain('aria-busy="true"');
    expect(loading).toContain("正在刷新");
    expect(loading.match(/data-testid="timeline-bar"/g)).toHaveLength(3);
    expect(error).toContain('role="alert"');
    expect(error).toContain("重试");
    expect(error.match(/data-testid="timeline-bar"/g)).toHaveLength(3);
  });
});

describe("nextTimelineIndex", () => {
  it("moves left/right and clamps at both ends", () => {
    expect(nextTimelineIndex(1, "ArrowLeft", 3)).toBe(0);
    expect(nextTimelineIndex(0, "ArrowLeft", 3)).toBe(0);
    expect(nextTimelineIndex(1, "ArrowRight", 3)).toBe(2);
    expect(nextTimelineIndex(2, "ArrowRight", 3)).toBe(2);
  });

  it("supports Home/End and ignores unrelated keys", () => {
    expect(nextTimelineIndex(1, "Home", 3)).toBe(0);
    expect(nextTimelineIndex(1, "End", 3)).toBe(2);
    expect(nextTimelineIndex(1, "Enter", 3)).toBeNull();
    expect(nextTimelineIndex(0, "ArrowRight", 0)).toBeNull();
  });
});
