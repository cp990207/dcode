import { formatCompactTokens } from "../lib/format";
import type { ContextInfo } from "../zcode/context";
import { contextSummaryGroups, type ContextGroup } from "../zcode/contextGroups";

export interface ContextUsageSummaryProps {
  info: ContextInfo;
  /** Optional getContextComposition projection used when the snapshot lacks breakdown. */
  composition?: unknown;
  className?: string;
}

function groupClass(group: ContextGroup): string {
  return `cp-segment ${group.key}`;
}

function swatchClass(group: ContextGroup): string {
  return `cp-swatch ${group.key}`;
}

/** DSH-style compact context card, embedded without creating a nested dialog. */
export function ContextUsageSummary({
  info,
  composition,
  className,
}: ContextUsageSummaryProps) {
  const groups = contextSummaryGroups(info, composition);
  const cacheTokens =
    (info.cache?.inputTokens ?? 0) +
    (info.cache?.cacheReadTokens ?? 0) +
    (info.cache?.cacheWriteTokens ?? 0);
  const empty =
    info.max === 0 &&
    info.used === 0 &&
    cacheTokens === 0 &&
    info.breakdown.length === 0 &&
    info.cumulative.inputTokens === 0 &&
    info.cumulative.outputTokens === 0 &&
    groups.length === 0;
  const percent = info.max > 0 ? Math.min(100, Math.max(0, info.percent)) : 0;

  return (
    <div
      className={`context-usage-summary${className ? ` ${className}` : ""}`}
      data-context-usage-summary=""
    >
      {empty ? (
        <div className="cp-empty">暂无上下文数据。发送一条消息后显示用量与组成。</div>
      ) : (
        <>
          <div className="cp-head">
            <span className="cp-head-label">上下文已用</span>
            <span className="cp-head-percent">{info.max > 0 ? `${Math.round(percent)}%` : "—"}</span>
            <span className="cp-head-figures">
              {info.max > 0
                ? `~${formatCompactTokens(info.used)} / ${formatCompactTokens(info.max)}`
                : "—"}
            </span>
          </div>

          <div className="cp-bar" aria-hidden="true">
            {groups.length === 0 ? (
              <span className="cp-segment total" style={{ width: `${percent}%` }} />
            ) : (
              groups
                .filter((group) => group.width > 0)
                .map((group) => (
                  <span
                    key={group.key}
                    className={groupClass(group)}
                    style={{ width: `${group.width}%` }}
                  />
                ))
            )}
          </div>

          {groups.length > 0 ? (
            <dl className="cp-rows">
              {groups.map((group) => (
                <div className="cp-row" key={group.key}>
                  <dt>
                    <span className={swatchClass(group)} aria-hidden="true" />
                    {group.label}
                  </dt>
                  <dd>~{formatCompactTokens(group.tokens)}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <div className="cp-note">核心未返回上下文组成明细。</div>
          )}

          {info.level !== "ok" ? (
            <div className={`cp-alert ${info.level}`}>
              {info.level === "critical"
                ? "已达到自动压缩阈值，下一轮可能先压缩上下文。"
                : `接近自动压缩阈值${info.thresholdPercent ? `（${Math.round(info.thresholdPercent)}%）` : ""}。`}
            </div>
          ) : null}

          {info.cache && cacheTokens > 0 ? (
            <div className="cp-foot">
              缓存命中 {info.cache.hitRate !== undefined ? `${Math.round(info.cache.hitRate * 100)}%` : "—"}
              <span className="cp-foot-sep">·</span>
              累计 {formatCompactTokens(info.cumulative.inputTokens)} /{" "}
              {formatCompactTokens(info.cumulative.outputTokens)}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
