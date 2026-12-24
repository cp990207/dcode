import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { OverlayPortal } from "./OverlayPortal";

export interface ConfirmDialogProps {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  alternateLabel?: string;
  onAlternate?: () => void;
  /** When set, the user must tick this acknowledgement before confirming. */
  acknowledgement?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel = "确认",
  cancelLabel = "取消",
  alternateLabel,
  onAlternate,
  acknowledgement,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  const acknowledgementRef = useRef<HTMLInputElement>(null);
  const [acknowledged, setAcknowledged] = useState(false);

  useEffect(() => {
    (acknowledgement ? acknowledgementRef.current : confirmRef.current)?.focus();
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [acknowledgement, busy, onCancel]);

  return (
    <OverlayPortal>
    <div className="modal-backdrop">
      <div className="dialog dialog-confirm" role="dialog" aria-modal="true" aria-label={title}>
        <div className="dialog-head">
          <h2>{title}</h2>
          <button type="button" className="icon-button" aria-label="关闭" onClick={onCancel} disabled={busy}>
            <Icon name="close" />
          </button>
        </div>
        {description ? <p className="dialog-note">{description}</p> : null}
        {acknowledgement ? (
          <label className="dialog-ack">
            <input
              ref={acknowledgementRef}
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => setAcknowledged(event.target.checked)}
              disabled={busy}
            />
            <span>{acknowledgement}</span>
          </label>
        ) : null}
        <div className="dialog-actions">
          <button type="button" className="button" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          {alternateLabel && onAlternate ? (
            <button type="button" className="button" onClick={onAlternate} disabled={busy}>
              {alternateLabel}
            </button>
          ) : null}
          <button
            ref={confirmRef}
            type="button"
            className={danger ? "button danger" : "button primary"}
            onClick={onConfirm}
            disabled={busy || Boolean(acknowledgement && !acknowledged)}
          >
            {busy ? "处理中…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
    </OverlayPortal>
  );
}
