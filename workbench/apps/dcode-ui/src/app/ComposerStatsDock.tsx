import { useEffect, useMemo, useState } from "react";
import { formatDuration, formatTokens } from "../lib/format";
import type { GenerationRequestMetrics } from "../zcode/generationMetrics";
import type { SessionView } from "../zcode/rows";
import { subagentCounts } from "../zcode/subagents";
import { composerStats, formatSpeed } from "./composerStats";
import {
  formatEstimateGap,
  formatExactTokens,
  formatLiveSpeed,
  type LiveTokenPhase,
  type LiveTokenSnapshot,
} from "./liveTokenStats";
import { deriveRuntimeStatus } from "./runtimeStatus";
import { StatPopoverButton, type DetailRow } from "./StatPopoverButton";
import { useLiveTokenStats } from "./useLiveTokenStats";

type DockView = Pick<SessionView, "rows" | "usage"> &
  Partial<
    Pick<
      SessionView,
      | "rowsWindow"
      | "config"
      | "control"
      | "pendingInteractions"
      | "subagents"
      | "sessionId"
      | "logEpoch"
    >
  >;

type StatId = "activity" | "usage" | "live" | "runtime" | "subagents";

interface LiveReading {
  phase: LiveTokenPhase;
  primary: string;
  secondary?: string;
  exactOutput: boolean;
}

function idleLiveReading(
  live: LiveTokenSnapshot,
  requestMetrics: GenerationRequestMetrics | undefined,
  turn: ReturnType<typeof composerStats>["lastTurn"],
): LiveReading | undefined {
  if (requestMetrics?.outputTokens !== undefined) {
    const primary =
      requestMetrics.tps !== undefined && requestMetrics.tps > 0
        ? formatLiveSpeed(requestMetrics.tps)
        : requestMetrics.ttftMs !== undefined
          ? `首字延迟 ${formatDuration(requestMetrics.ttftMs)}`
          : "";
    return {
      phase: "idle",
      primary,
      secondary: `${formatExactTokens(requestMetrics.outputTokens)} token`,
      exactOutput: true,
    };
  }
  if (live.lastSettled) {
    const settled = live.lastSettled;
    const primary = settled.tokensPerSecond
      ? `~${formatLiveSpeed(settled.tokensPerSecond)}`
      : settled.firstTokenDelayMs !== undefined
        ? `首字延迟 ${formatDuration(settled.firstTokenDelayMs)}`
        : "";
    return {
      phase: "idle",
      primary,
      secondary: `${settled.exact ? "" : "~"}${formatExactTokens(settled.outputTokens)} token`,
      exactOutput: settled.exact,
    };
  }
  if (turn) {
    return {
      phase: "idle",
      primary: formatSpeed(turn.speed),
      secondary: `${exact(turn.outputTokens)} token`,
      exactOutput: true,
    };
  }
  return undefined;
}

function liveReading(
  live: LiveTokenSnapshot,
  requestMetrics: GenerationRequestMetrics | undefined,
  turn: ReturnType<typeof composerStats>["lastTurn"],
): LiveReading | undefined {
  if (live.phase === "generating") {
    const primary = live.tokensPerSecond
      ? `~${formatLiveSpeed(live.tokensPerSecond)}`
      : live.stallMs >= 300
        ? `已停顿 ${formatDuration(live.stallMs)}`
        : "生成中";
    return {
      phase: live.phase,
      primary,
      secondary: `~${formatExactTokens(live.outputTokens)} token`,
      exactOutput: false,
    };
  }
  if (live.phase === "waiting") {
    return {
      phase: live.phase,
      primary: `首字延迟 ${formatDuration(live.elapsedMs)}`,
      exactOutput: false,
    };
  }
  if (live.phase === "settling" && live.outputTokens > 0) {
    return {
      phase: live.phase,
      primary: "结算中",
      secondary: `~${formatExactTokens(live.outputTokens)} token`,
      exactOutput: false,
    };
  }
  return idleLiveReading(live, requestMetrics, turn);
}

function exact(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString("en-US");
}

function Separator() {
  return (
    <span className="stat-sep" aria-hidden="true">
      ·
    </span>
  );
}

/**
 * DSH-style composer dock: session activity, cumulative usage, live output
 * throughput, operational status and subagents. The context ring is rendered
 * by the status-bar shell so it stays at the far right.
 */
export function ComposerStatsDock({
  view,
  connected = true,
  showSubagents = true,
  liveStats,
  requestMetrics,
}: {
  view: DockView;
  connected?: boolean;
  showSubagents?: boolean;
  liveStats?: LiveTokenSnapshot;
  requestMetrics?: GenerationRequestMetrics;
}) {
  const stats = useMemo(() => composerStats(view), [view]);
  const trackedLive = useLiveTokenStats(view, liveStats === undefined);
  const live = liveStats ?? trackedLive;
  const [openStat, setOpenStat] = useState<StatId | null>(null);
  const subagents = subagentCounts(view.subagents, view.rows);
  const subagentTotal = subagents.running + subagents.ended;
  const subagentProjected =
    Boolean(view.subagents) &&
    (Array.isArray(view.subagents?.running) || typeof view.subagents?.endedTotal === "number");
  const runtime = deriveRuntimeStatus(view, connected, stats);

  const activityVisible = stats.turns > 0 || stats.steps > 0;
  const usageVisible = stats.cumulativeTokens > 0;
  const turn = stats.lastTurn;
  const liveDisplay = liveReading(live, requestMetrics, turn);
  const liveVisible = Boolean(liveDisplay);

  useEffect(() => {
    if (openStat === "activity" && !activityVisible) setOpenStat(null);
    if (openStat === "usage" && !usageVisible) setOpenStat(null);
    if (openStat === "live" && !liveVisible) setOpenStat(null);
    if (openStat === "runtime" && !runtime) setOpenStat(null);
    if (openStat === "subagents" && subagentTotal === 0) setOpenStat(null);
  }, [openStat, activityVisible, usageVisible, liveVisible, runtime, subagentTotal]);
  const activityRows: DetailRow[] = [
    { label: "轮次", value: exact(stats.turns) },
    { label: "步骤（响应数）", value: exact(stats.steps) },
    { label: "步骤口径", value: "响应数，不等同于 DSH step" },
    ...(stats.provider ? [{ label: "Provider", value: stats.provider }] : []),
    ...(stats.model ? [{ label: "模型", value: stats.model }] : []),
    ...(stats.reasoning ? [{ label: "推理档位", value: stats.reasoning }] : []),
    { label: "工具调用", value: `${exact(stats.toolCalls)} 次（当前窗口）` },
    ...(stats.modelDurationMs > 0
      ? [{ label: "模型用时", value: formatDuration(stats.modelDurationMs) }]
      : []),
    ...(stats.toolDurationMs > 0
      ? [{ label: "工具调用用时", value: formatDuration(stats.toolDurationMs) }]
      : []),
    ...(stats.sessionSpeed
      ? [
          { label: "输出速度（估算 TPS）", value: formatSpeed(stats.sessionSpeed) },
          { label: "速度样本", value: `${stats.speedSampleTurns}/${stats.turns} 轮` },
        ]
      : []),
    { label: "对话行", value: `${exact(stats.loadedRows)} / ${exact(stats.totalRows)}` },
    {
      label: "统计范围",
      value: stats.rowsTruncated ? "当前加载窗口（非全量会话）" : "已加载全量行",
    },
  ];
  const phaseLabels: Record<LiveTokenPhase, string> = {
    idle: "空闲",
    waiting: "等待首字",
    generating: "生成中",
    tool: "工具阶段",
    settling: "结算中",
  };
  const liveRows: DetailRow[] = [
    { label: "状态", value: phaseLabels[live.phase] },
    ...(live.phase === "generating" && live.tokensPerSecond
      ? [{ label: "实时速度", value: `~${formatLiveSpeed(live.tokensPerSecond)}` }]
      : []),
    ...(live.phase === "generating" && live.avgTokensPerSecond
      ? [{ label: "平均速度", value: `~${formatLiveSpeed(live.avgTokensPerSecond)}` }]
      : []),
    ...(live.stallMs >= 300 ? [{ label: "已停顿", value: formatDuration(live.stallMs) }] : []),
    ...(live.phase === "generating" || live.phase === "settling"
      ? [{ label: "实时输出", value: `~${formatExactTokens(live.outputTokens)} token` }]
      : []),
    ...(live.firstTokenDelayMs !== undefined
      ? [{ label: "首字延迟（客户端观测）", value: formatDuration(live.firstTokenDelayMs) }]
      : []),
    ...(requestMetrics
      ? [
          ...(requestMetrics.tps !== undefined
            ? [{ label: "上次请求 TPS（精确）", value: formatLiveSpeed(requestMetrics.tps) }]
            : []),
          ...(requestMetrics.outputTokens !== undefined
            ? [
                {
                  label: "上次请求输出",
                  value: `${formatExactTokens(requestMetrics.outputTokens)} token`,
                },
              ]
            : []),
          ...(requestMetrics.ttftMs !== undefined
            ? [{ label: "上次请求 TTFT", value: formatDuration(requestMetrics.ttftMs) }]
            : []),
          { label: "请求总时长", value: formatDuration(requestMetrics.durationMs) },
          ...(requestMetrics.decodeDurationMs !== undefined
            ? [{ label: "Decode 时长", value: formatDuration(requestMetrics.decodeDurationMs) }]
            : []),
          {
            label: "请求模型",
            value: `${requestMetrics.providerId}/${requestMetrics.modelId}`,
            stacked: true,
          },
        ]
      : []),
    ...(live.lastSettled
      ? [
          {
            label: "上次结算输出",
            value: `${live.lastSettled.exact ? "" : "~"}${formatExactTokens(live.lastSettled.outputTokens)} token`,
          },
          ...(live.lastSettled.tokensPerSecond
            ? [
                {
                  label: "上次结算速度（估算）",
                  value: `~${formatLiveSpeed(live.lastSettled.tokensPerSecond)}`,
                },
              ]
            : []),
          ...(live.lastSettled.firstTokenDelayMs !== undefined
            ? [
                {
                  label: "上次结算 TTFT（客户端观测）",
                  value: formatDuration(live.lastSettled.firstTokenDelayMs),
                },
              ]
            : []),
          ...(live.lastSettled.exact && live.lastSettled.estimatedTokens !== undefined
            ? [
                {
                  label: "估算 / 实际",
                  value: `${formatExactTokens(live.lastSettled.estimatedTokens)} / ${formatExactTokens(live.lastSettled.outputTokens)} (${formatEstimateGap(live.lastSettled.estimatedTokens, live.lastSettled.outputTokens)})`,
                },
              ]
            : []),
        ]
      : []),
    ...(turn && !requestMetrics && !live.lastSettled
      ? [
          { label: "产品轮次输出", value: `${exact(turn.outputTokens)} token` },
          ...(turn.modelDurationMs
            ? [{ label: "产品轮次模型用时", value: formatDuration(turn.modelDurationMs) }]
            : []),
          ...(turn.speed
            ? [{ label: "产品轮次速度（估算 TPS）", value: formatSpeed(turn.speed) }]
            : []),
        ]
      : []),
    {
      label: "统计口径",
      value: "生成中为浏览器接收速率估算；3s 滑动窗口；仅统计输出",
      stacked: true,
    },
    { label: "输入 / 缓存", value: "不计入输出 TPS" },
  ];

  return (
    <div className="composer-stats" aria-label="会话统计">
      {activityVisible ? (
        <StatPopoverButton
          className="activity"
          icon="gauge"
          title="会话统计"
          label={[
            `${stats.turns} 轮 ${stats.steps} 步`,
            formatSpeed(stats.sessionSpeed),
            stats.rowsTruncated ? "当前加载窗口" : "已加载全量行",
          ]
            .filter(Boolean)
            .join(" · ")}
          reading={
            <>
              {stats.turns} 轮 {stats.steps} 步
              {stats.rowsTruncated ? <span className="scope-badge">窗口</span> : null}
              {stats.sessionSpeed ? (
                <span className="activity-speed">
                  <Separator />
                  {formatSpeed(stats.sessionSpeed)}
                </span>
              ) : null}
            </>
          }
          rows={activityRows}
          open={openStat === "activity"}
          onOpenChange={(open) => setOpenStat(open ? "activity" : null)}
        />
      ) : null}

      {usageVisible ? (
        <StatPopoverButton
          className="usage"
          icon="database"
          title="Token 用量"
          label={[
            `${formatTokens(stats.cumulativeTokens)} tok`,
            stats.cacheHitPercent !== undefined ? `缓存命中 ${stats.cacheHitPercent}%` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
          reading={
            <>
              {formatTokens(stats.cumulativeTokens)} tok
              {stats.cacheHitPercent !== undefined ? (
                <span className="cache-group">
                  <Separator />
                  <span className="cache-reading">缓存命中 {stats.cacheHitPercent}%</span>
                </span>
              ) : null}
            </>
          }
          rows={[
            ...(stats.cacheHitPercent !== undefined
              ? [{ label: "缓存命中", value: `${stats.cacheHitPercent}%` }]
              : []),
            { label: "输入（总）", value: exact(stats.inputTokens) },
            { label: "未缓存输入", value: exact(stats.uncachedInputTokens) },
            { label: "缓存读", value: exact(stats.cacheReadTokens) },
            { label: "缓存写", value: exact(stats.cacheWriteTokens) },
            { label: "输出", value: exact(stats.outputTokens) },
            { label: "总计", value: exact(stats.cumulativeTokens) },
            { label: "统计范围", value: "核心全量投影" },
          ]}
          open={openStat === "usage"}
          onOpenChange={(open) => setOpenStat(open ? "usage" : null)}
        />
      ) : null}

      {liveDisplay ? (
        <StatPopoverButton
          className="live"
          icon="gauge"
          title="实时 Token（输出）"
          label={[liveDisplay.primary, liveDisplay.secondary].filter(Boolean).join(" · ")}
          reading={
            <span
              className="live-reading"
              data-live-phase={liveDisplay.phase}
              data-live-exact={liveDisplay.exactOutput}
            >
              {liveDisplay.primary ? (
                <span className="live-rate">{liveDisplay.primary}</span>
              ) : null}
              {liveDisplay.secondary ? (
                <span className="live-output-group">
                  <Separator />
                  <span className="live-output">{liveDisplay.secondary}</span>
                </span>
              ) : null}
            </span>
          }
          rows={liveRows}
          open={openStat === "live"}
          onOpenChange={(open) => setOpenStat(open ? "live" : null)}
        />
      ) : null}

      {runtime ? (
        <StatPopoverButton
          className="runtime"
          icon={runtime.icon}
          title={runtime.title}
          label={runtime.label}
          reading={<span className="runtime-reading">{runtime.label}</span>}
          rows={runtime.details}
          tone={runtime.tone}
          open={openStat === "runtime"}
          onOpenChange={(open) => setOpenStat(open ? "runtime" : null)}
        />
      ) : null}

      {showSubagents && subagentTotal > 0 ? (
        <StatPopoverButton
          className="subagents"
          icon="workspace"
          title="子 Agent"
          label={`子 Agent ${subagents.running} 运行 / ${subagents.ended} 结束`}
          reading={
            <span className="subagent-reading">
              子 Agent {subagents.running} 运行 / {subagents.ended} 结束
            </span>
          }
          rows={[
            { label: "运行中", value: exact(subagents.running) },
            { label: "已结束", value: exact(subagents.ended) },
            { label: "总计", value: exact(subagentTotal) },
            { label: "统计范围", value: subagentProjected ? "核心子 Agent 投影" : "当前加载窗口" },
          ]}
          open={openStat === "subagents"}
          onOpenChange={(open) => setOpenStat(open ? "subagents" : null)}
        />
      ) : null}
    </div>
  );
}
