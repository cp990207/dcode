import { useEffect, useRef, type RefObject } from "react";
import { usePopoverPosition } from "../components/usePopoverPosition";
import type { ContextInfo } from "../zcode/context";
import { ContextUsageSummary } from "./ContextUsageSummary";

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

/** DSH-style context card: reading, segmented occupancy bar, three legend rows. */
export function ContextPopover({ info, onClose, anchorRef, inline = false }: ContextPopoverProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const position = usePopoverPosition(anchorRef, 264, "left");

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
      <ContextUsageSummary info={info} />
    </div>
  );
}
