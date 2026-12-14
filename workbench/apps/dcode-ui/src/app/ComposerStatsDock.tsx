import { useEffect, useMemo, useState } from "react";
import { formatDuration, formatTokens } from "../lib/format";
import type { SessionView } from "../zcode/rows";
import { subagentCounts } from "../zcode/subagents";
import { composerStats, formatSpeed } from "./composerStats";
import { deriveRuntimeStatus } from "./runtimeStatus";
import { StatPopoverButton, type DetailRow } from "./StatPopoverButton";

type DockView = Pick<SessionView, "rows" | "usage"> &
  Partial<
    Pick<
      SessionView,
      "rowsWindow" | "config" | "control" | "pendingInteractions" | "subagents"
    >
  >;

type StatId = "activity" | "usage" | "turn" | "runtime" | "subagents";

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
 * DSH-style composer dock: session activity, cumulative usage, the latest
 * product turn, operational status and subagents. The context ring is rendered
 * by the status-bar shell so it stays at the far right.
 */
export function ComposerStatsDock({
  view,
  connected = true,
  showSubagents = true,
}: {
  view: DockView;
  connected?: boolean;
  showSubagents?: boolean;
}) {
  const stats = useMemo(() => composerStats(view), [view]);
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

  useEffect(() => {
    if (openStat === "activity" && !activityVisible) setOpenStat(null);
    if (openStat === "usage" && !usageVisible) setOpenStat(null);
    if (openStat === "turn" && !turn) setOpenStat(null);
    if (openStat === "runtime" && !runtime) setOpenStat(null);
    if (openStat === "subagents" && subagentTotal === 0) setOpenStat(null);
  }, [openStat, activityVisible, usageVisible, turn, runtime, subagentTotal]);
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
                <>
                  <Separator />
                  {formatSpeed(stats.sessionSpeed)}
                </>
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

      {turn ? (
        <StatPopoverButton
          className="turn"
          icon="gauge"
          title="最近一轮（产品轮次）"
          label={[
            turn.running ? "本轮输出" : "最近一轮",
            formatSpeed(turn.speed),
            `${exact(turn.outputTokens)} token`,
          ]
            .filter(Boolean)
            .join(" · ")}
          reading={
            <>
              <span className="scope-badge">轮</span>
              {formatSpeed(turn.speed)}
              {turn.speed ? <Separator /> : null}
              {exact(turn.outputTokens)} token
            </>
          }
          rows={[
            { label: "状态", value: turn.running ? "运行中" : "已完成" },
            { label: "输出", value: `${exact(turn.outputTokens)} token` },
            ...(turn.modelDurationMs
              ? [{ label: "模型用时", value: formatDuration(turn.modelDurationMs) }]
              : []),
            ...(turn.toolDurationMs
              ? [{ label: "工具调用用时", value: formatDuration(turn.toolDurationMs) }]
              : []),
            ...(turn.speed
              ? [{ label: "输出速度（估算 TPS）", value: formatSpeed(turn.speed) }]
              : []),
            { label: "说明", value: "按产品轮次统计，不是 step 级实时读数" },
          ]}
          open={openStat === "turn"}
          onOpenChange={(open) => setOpenStat(open ? "turn" : null)}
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
