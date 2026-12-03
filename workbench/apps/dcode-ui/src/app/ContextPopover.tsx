import { useEffect, useRef, type RefObject } from "react";
import { formatCompactTokens } from "../lib/format";
import { usePopoverPosition } from "../components/usePopoverPosition";
import { contextGroups, type ContextGroup } from "../zcode/contextGroups";
import type { ContextInfo } from "../zcode/context";

const RADIUS = 5.5;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export interface ContextMeterButtonProps {
  info: ContextInfo;
  open: boolean;
  onToggle: () => void;
  buttonRef: RefObject<HTMLButtonElement | null>;
}

/** Status-bar context meter: a 14px ring plus the provider-reported percentage. */
export function ContextMeterButton({ info, open, onToggle, buttonRef }: ContextMeterButtonProps) {
  const percent = info.max > 0 ? Math.min(100, Math.max(0, info.percent)) : 0;
  const reading = info.max > 0 ? `${Math.round(percent)}%` : "—";
  return (
    <button
      ref={buttonRef}
      type="button"
      className={`context-meter ${info.level}`}
      aria-label={`上下文用量 ${reading}`}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={onToggle}
    >
      <svg className="context-ring" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
        <circle className="context-ring-track" cx="7" cy="7" r={RADIUS} fill="none" strokeWidth="2" />
        <circle
          className="context-ring-fill"
          cx="7"
          cy="7"
          r={RADIUS}
          fill="none"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={`${(CIRCUMFERENCE * percent) / 100} ${CIRCUMFERENCE}`}
          transform="rotate(-90 7 7)"
        />
      </svg>
      <span>{reading}</span>
    </button>
  );
}

export interface ContextPopoverProps {
  info: ContextInfo;
  onClose?: () => void;
  anchorRef?: RefObject<HTMLElement | null>;
  /** Render in flow for fixtures and static tests instead of anchoring. */
  inline?: boolean;
}

function groupClass(group: ContextGroup): string {
  return `cp-segment ${group.key}`;
}

function swatchClass(group: ContextGroup): string {
  return `cp-swatch ${group.key}`;
}

/** DSH-style context card: reading, segmented occupancy bar, three legend rows. */
export function ContextPopover({ info, onClose, anchorRef, inline = false }: ContextPopoverProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const position = usePopoverPosition(anchorRef, 264, "left");
  const groups = contextGroups(info);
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
    info.cumulative.outputTokens === 0;
  const percent = info.max > 0 ? Math.min(100, Math.max(0, info.percent)) : 0;

  useEffect(() => {
    if (inline) return;
    rootRef.current?.focus({ preventScroll: true });
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (anchorRef?.current?.contains(target)) return;
      onClose?.();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      anchorRef?.current?.focus();
      onClose?.();
    };
    document.addEventListener("pointerdown", closeOutside, true);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside, true);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [anchorRef, inline, onClose]);

  return (
    <div
      ref={rootRef}
      className={inline ? "context-popover inline" : "context-popover"}
      style={inline ? undefined : position}
      role="dialog"
      aria-label="上下文用量"
      tabIndex={-1}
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
