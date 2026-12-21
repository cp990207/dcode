import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../components/Icon";
import type { IconName } from "../components/Icon";
import { usePopoverPosition } from "../components/usePopoverPosition";

export interface DetailRow {
  label: string;
  value: string;
  /** Long notes use the full panel width instead of the shared label/value columns. */
  stacked?: boolean;
}

export interface StatPopoverButtonProps {
  className?: string;
  icon: IconName;
  label: string;
  title: string;
  reading: ReactNode;
  rows: DetailRow[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tone?: "neutral" | "active" | "warning" | "danger";
}

/** Shared status-bar pill and portaled detail dialog. */
export function StatPopoverButton({
  className,
  icon,
  label,
  title,
  reading,
  rows,
  open,
  onOpenChange,
  tone = "neutral",
}: StatPopoverButtonProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const position = usePopoverPosition(triggerRef, 280, "left", 8, `${label}:${open}`);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      onOpenChange(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onOpenChange(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOutside, true);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside, true);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus({ preventScroll: true });
  }, [open]);

  const panel = open ? (
    <div
      ref={panelRef}
      className={`stat-popover${className ? ` stat-popover-${className}` : ""}`}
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
          <div key={row.label} className={`stat-row${row.stacked ? " stat-row-stacked" : ""}`}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  ) : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`stat-pill${className ? ` ${className}` : ""}${tone !== "neutral" ? ` ${tone}` : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${title}：${label}`}
        title={`${title}：${label}`}
        onClick={() => onOpenChange(!open)}
      >
        <Icon name={icon} size={13} />
        {reading}
      </button>
      {panel && typeof document !== "undefined" ? createPortal(panel, document.body) : panel}
    </>
  );
}
