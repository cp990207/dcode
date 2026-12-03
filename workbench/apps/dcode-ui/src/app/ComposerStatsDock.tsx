import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "../components/Icon";
import type { IconName } from "../components/Icon";
import { usePopoverPosition } from "../components/usePopoverPosition";
import { formatCompactTokens, formatDuration, formatTokens } from "../lib/format";
import type { SessionView } from "../zcode/rows";
import { composerStats, formatSpeed } from "./composerStats";

interface DetailRow {
  label: string;
  value: string;
}

function exact(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString("en-US");
}

function StatButton({
  className,
  icon,
  label,
  title,
  reading,
  rows,
}: {
  className?: string;
  icon: IconName;
  label: string;
  title: string;
  reading: ReactNode;
  rows: DetailRow[];
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const position = usePopoverPosition(triggerRef, 280, "left");

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      setOpen(false);
    };
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOutside, true);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside, true);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus({ preventScroll: true });
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`stat-pill${className ? ` ${className}` : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name={icon} size={13} />
        {reading}
      </button>
      {open ? (
        <div
          ref={panelRef}
          className="stat-popover"
          role="dialog"
          aria-label={title}
          tabIndex={-1}
          style={position}
        >
          <div className="stat-popover-head">
            <span className="stat-popover-title">{title}</span>
          </div>
          <dl>
            {rows.map((row) => (
              <div key={row.label} className="stat-row">
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
    </>
  );
}

function Separator({ className }: { className?: string }) {
  return (
    <span className={`stat-sep${className ? ` ${className}` : ""}`} aria-hidden="true">
      ·
    </span>
  );
}

/**
 * DSH-style composer dock: session activity, cumulative usage, the latest
 * turn, then (in the status bar) the context ring. Each pill opens its own
 * detail popover; figures never invent data the core did not report.
 */
export function ComposerStatsDock({ view }: { view: Pick<SessionView, "rows" | "usage"> }) {
  const stats = useMemo(() => composerStats(view), [view]);

  const activityVisible = stats.turns > 0 || stats.steps > 0;
  const usageVisible = stats.cumulativeTokens > 0;
  const turn = stats.lastTurn;

  return (
    <div className="composer-stats" aria-label="会话统计">
      {activityVisible ? (
        <StatButton
          className="activity"
          icon="gauge"
          title="会话统计"
          label={[
            `${stats.turns} 轮 ${stats.steps} 步`,
            formatSpeed(stats.sessionSpeed),
          ]
            .filter(Boolean)
            .join(" · ")}
          reading={
            <>
              {stats.turns} 轮 {stats.steps} 步
              {stats.sessionSpeed ? (
                <>
                  <Separator />
                  {formatSpeed(stats.sessionSpeed)}
                </>
              ) : null}
            </>
          }
          rows={[
            { label: "轮次", value: exact(stats.turns) },
            { label: "步骤", value: exact(stats.steps) },
            ...(stats.modelDurationMs > 0
              ? [{ label: "模型用时", value: formatDuration(stats.modelDurationMs) }]
              : []),
            ...(stats.toolDurationMs > 0
              ? [{ label: "工具调用用时", value: formatDuration(stats.toolDurationMs) }]
              : []),
            ...(stats.sessionSpeed
              ? [{ label: "输出速度（TPS）", value: formatSpeed(stats.sessionSpeed) }]
              : []),
          ]}
        />
      ) : null}

      {usageVisible ? (
        <>
          {activityVisible ? <Separator className="stat-sep-gap" /> : null}
          <StatButton
            className="usage"
            icon="database"
            title="Token 用量"
            label={[
              `${formatTokens(stats.cumulativeTokens)} tok`,
              stats.cacheHitPercent !== undefined
                ? `缓存命中 ${stats.cacheHitPercent}%`
                : "",
            ]
              .filter(Boolean)
              .join(" · ")}
            reading={
              <>
                {formatTokens(stats.cumulativeTokens)} tok
                {stats.cacheHitPercent !== undefined ? (
                  <>
                    <Separator />
                    缓存命中 {stats.cacheHitPercent}%
                  </>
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
            ]}
          />
        </>
      ) : null}

      {turn ? (
        <>
          {activityVisible || usageVisible ? <Separator className="stat-sep-turn" /> : null}
          <StatButton
            className="turn"
            icon="gauge"
            title="最近一轮"
            label={[
              turn.running ? "本轮输出" : "最近一轮",
              formatSpeed(turn.speed),
              `${formatCompactTokens(turn.outputTokens)} tok`,
            ]
              .filter(Boolean)
              .join(" · ")}
            reading={
              <>
                {formatSpeed(turn.speed)}
                {turn.speed ? <Separator /> : null}
                {formatCompactTokens(turn.outputTokens)} tok
              </>
            }
            rows={[
              { label: "状态", value: turn.running ? "运行中" : "已完成" },
              { label: "输出", value: exact(turn.outputTokens) },
              ...(turn.modelDurationMs
                ? [{ label: "模型用时", value: formatDuration(turn.modelDurationMs) }]
                : []),
              ...(turn.toolDurationMs
                ? [{ label: "工具调用用时", value: formatDuration(turn.toolDurationMs) }]
                : []),
              ...(turn.speed
                ? [{ label: "输出速度（TPS）", value: formatSpeed(turn.speed) }]
                : []),
            ]}
          />
        </>
      ) : null}
    </div>
  );
}
