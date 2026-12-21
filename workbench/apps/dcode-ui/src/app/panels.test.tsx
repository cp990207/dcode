import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ContextPopover } from "./ContextPopover";
import { PlanPanel } from "./PlanPanel";
import { ComposerStatsDock } from "./ComposerStatsDock";
import { StatPopoverButton } from "./StatPopoverButton";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { OverlayPortal } from "../components/OverlayPortal";
import type { ContextInfo } from "../zcode/context";
import type { GenerationRequestMetrics } from "../zcode/generationMetrics";
import type { Row } from "../zcode/rows";
import type { LiveTokenSnapshot } from "./liveTokenStats";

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
  const plan = {
    items: [
      { id: "1", content: "读取配置", status: "completed" },
      { id: "2", content: "执行修改", status: "inProgress" },
    ],
  };

  it("starts collapsed with progress and the current step in the header", () => {
    const html = renderToStaticMarkup(<PlanPanel plan={plan} />);
    expect(html).toContain("计划");
    expect(html).toContain("1/2");
    expect(html).toContain("plan-panel collapsed");
    expect(html).toContain("执行修改");
    expect(html).not.toContain("plan-meter");
    expect(html).not.toContain("plan-item");
  });

  it("renders items, progress and status classes when expanded", () => {
    const html = renderToStaticMarkup(<PlanPanel plan={plan} initialExpanded />);
    expect(html).toContain("1/2");
    expect(html).toContain("plan-meter");
    expect(html).toContain("plan-item completed");
    expect(html).toContain("plan-item inProgress");
  });

  it("shows an empty state when expanded", () => {
    const html = renderToStaticMarkup(<PlanPanel plan={{ items: [] }} initialExpanded />);
    expect(html).toContain("暂无计划");
  });

  it("keeps the collapsed strip small for an empty plan", () => {
    const html = renderToStaticMarkup(<PlanPanel plan={{ items: [] }} />);
    expect(html).toContain("暂无进行中步骤");
    expect(html).not.toContain("暂无计划");
  });
});

describe("ConfirmDialog", () => {
  it("requires the acknowledgement before enabling confirm", () => {
    const html = renderToStaticMarkup(
      <ConfirmDialog
        title="要启用完全访问吗？"
        acknowledgement="我已了解风险"
        confirmLabel="确认启用"
        danger
        onConfirm={() => undefined}
        onCancel={() => undefined}
      />,
    );
    expect(html).toContain("我已了解风险");
    expect(html).toContain("disabled");
  });
});

describe("OverlayPortal", () => {
  it("keeps static markup available without a browser document", () => {
    const html = renderToStaticMarkup(
      <OverlayPortal>
        <span>overlay content</span>
      </OverlayPortal>,
    );
    expect(html).toContain("overlay content");
  });
});

describe("ComposerStatsDock", () => {
  function row(kind: string, extra: Record<string, any> = {}): Row {
    return { rowId: extra.rowId ?? 1, kind, ...extra } as Row;
  }

  const usage = {
    contextWindow: { usedTokens: 4_000, maxTokens: 200_000 },
    cumulative: {
      inputTokens: 1_600_000,
      outputTokens: 80_000,
      cacheReadTokens: 1_488_000,
      cacheWriteTokens: 12_000,
    },
  };

  it("renders activity, usage and the live fallback readings", () => {
    const rows = [
      row("turnHeader", {
        rowId: 1,
        state: "completedSuccess",
        outputTokens: 520,
        modelDurationMs: 5_120,
        toolDurationMs: 842,
      }),
      row("assistantText", { rowId: 2, assistantResponseId: "r1" }),
      row("turnHeader", {
        rowId: 3,
        state: "completedSuccess",
        outputTokens: 310,
        modelDurationMs: 2_980,
      }),
      row("assistantText", { rowId: 4, assistantResponseId: "r2" }),
    ];
    const html = renderToStaticMarkup(<ComposerStatsDock view={{ rows, usage }} />);
    expect(html).toContain("2 轮 2 步");
    expect(html).toContain("102 tok/s");
    expect(html).toContain("1.7M tok");
    expect(html).toContain("缓存命中 93%");
    expect(html).toContain("310 token");
    expect(html).toContain("实时 Token");
    expect(html).toContain("stat-pill live");
  });

  it("renders generating and waiting live states with honest estimate markers", () => {
    const generating: LiveTokenSnapshot = {
      phase: "generating",
      outputTokens: 2_123,
      exact: false,
      tokensPerSecond: 53,
      avgTokensPerSecond: 40.3,
      firstTokenDelayMs: 1_200,
      elapsedMs: 52_700,
      stallMs: 2_500,
      windowMs: 3_000,
    };
    const liveHtml = renderToStaticMarkup(
      <ComposerStatsDock view={{ rows: [], usage: {} }} liveStats={generating} />,
    );
    expect(liveHtml).toContain("~53 tok/s");
    expect(liveHtml).toContain("~2,123 token");
    expect(liveHtml).toContain('data-live-phase="generating"');

    const waitingHtml = renderToStaticMarkup(
      <ComposerStatsDock
        view={{ rows: [], usage: {} }}
        liveStats={{ ...generating, phase: "waiting", outputTokens: 0, elapsedMs: 2_300 }}
      />,
    );
    expect(waitingHtml).toContain("首字延迟 2.3s");
    expect(waitingHtml).toContain('data-live-phase="waiting"');
  });

  it("prefers exact completed-request metrics while idle", () => {
    const requestMetrics: GenerationRequestMetrics = {
      eventId: "event-1",
      eventSeq: 1,
      sessionId: "session-1",
      requestId: "request-1",
      providerId: "mock",
      modelId: "mock-model",
      occurredAt: 1_000,
      durationMs: 20_000,
      ttftMs: 1_836,
      decodeDurationMs: 18_164,
      outputTokens: 1_248,
      tps: 68.7,
    };
    const html = renderToStaticMarkup(
      <ComposerStatsDock view={{ rows: [], usage: {} }} requestMetrics={requestMetrics} />,
    );
    expect(html).toContain("68.7 tok/s");
    expect(html).toContain("1,248 token");
    expect(html).toContain('data-live-exact="true"');
    expect(html).not.toContain("~68.7 tok/s");
  });

  it("renders nothing but the dock shell for an empty session", () => {
    const html = renderToStaticMarkup(<ComposerStatsDock view={{ rows: [], usage: {} }} />);
    expect(html).toContain("composer-stats");
    expect(html).not.toContain("stat-pill");
  });

  it("renders operational and subagent pills only when real data exists", () => {
    const html = renderToStaticMarkup(
      <ComposerStatsDock
        connected
        view={{
          rows: [
            row("turnHeader", { rowId: 1, state: "running", outputTokens: 120, activeMs: 2_400 }),
            row("toolCall", { rowId: 2, toolName: "Read", status: "running" }),
          ],
          usage: {},
          control: { phase: "running", activeWorks: [{ kind: "primaryTurn" }] },
          subagents: { running: [{}], endedTotal: 2 },
        }}
      />,
    );
    expect(html).toContain("Read · 2.4s");
    expect(html).toContain("子 Agent 1 运行 / 2 结束");
    expect(html).toContain("stat-pill runtime");
    expect(html).toContain("stat-pill subagents");
  });

  it("renders a disconnected pill without stale activity", () => {
    const html = renderToStaticMarkup(
      <ComposerStatsDock connected={false} view={{ rows: [], usage: {} }} />,
    );
    expect(html).toContain("连接已断开");
    expect(html).toContain("stat-pill runtime danger");
  });
});

describe("StatPopoverButton", () => {
  it("renders long detail values as full-width stacked rows", () => {
    const html = renderToStaticMarkup(
      <StatPopoverButton
        icon="gauge"
        title="实时 Token（输出）"
        label="空闲"
        reading="空闲"
        rows={[
          { label: "状态", value: "空闲" },
          { label: "请求模型", value: "provider/long-model-id", stacked: true },
        ]}
        open
        onOpenChange={() => undefined}
      />,
    );
    expect(html).toContain('class="stat-row"');
    expect(html).toContain('class="stat-row stat-row-stacked"');
    expect(html).toContain("provider/long-model-id");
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
