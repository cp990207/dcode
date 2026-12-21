import { useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { OverlayPortal } from "../components/OverlayPortal";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { usePopoverPosition } from "../components/usePopoverPosition";
import {
  ACCESS_MODES,
  accessModeInfo,
  type AccessMode,
} from "./accessModes";

export interface ModeMenuProps {
  mode: AccessMode;
  disabled?: boolean;
  autoOpen?: boolean;
  onSelect: (mode: AccessMode) => Promise<void>;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const FULL_ACCESS_DESCRIPTION =
  "启用后，任务可以直接读取、创建、修改和删除可访问的文件，运行终端命令，并访问网络与应用，无需逐次请求你确认。这些操作可能造成数据丢失或泄露，请仅在信任任务内容时启用。";

/**
 * Composer access-mode seat: a chip showing the core-projected collaboration
 * mode, opening the four user-selectable modes. Full access requires an
 * explicit risk confirmation; the chosen mode is only persisted after the V4
 * command is accepted.
 */
export function ModeMenu({ mode, disabled, autoOpen, onSelect }: ModeMenuProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<AccessMode>();
  const [error, setError] = useState<string>();
  const [confirmMode, setConfirmMode] = useState<AccessMode>();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const autoOpened = useRef(false);
  const position = usePopoverPosition(triggerRef, 264, "left", 8, open);
  const info = accessModeInfo(mode);

  const close = (restoreFocus = false) => {
    setOpen(false);
    setError(undefined);
    if (restoreFocus) queueMicrotask(() => triggerRef.current?.focus());
  };

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      close();
    };
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      close(true);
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
    rootRef.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!autoOpen || autoOpened.current || disabled) return;
    autoOpened.current = true;
    setOpen(true);
  }, [autoOpen, disabled]);

  useEffect(() => {
    if (disabled && open) close();
  }, [disabled, open]);

  const apply = async (next: AccessMode) => {
    if (busy) return false;
    setBusy(next);
    setError(undefined);
    try {
      await onSelect(next);
      return true;
    } catch (cause) {
      setError(errorText(cause));
      return false;
    } finally {
      setBusy(undefined);
    }
  };

  const choose = async (next: AccessMode) => {
    if (busy) return;
    if (next === mode) {
      close(true);
      return;
    }
    const target = accessModeInfo(next);
    if (target.confirm) {
      setOpen(false);
      setConfirmMode(next);
      return;
    }
    if (await apply(next)) close(true);
  };

  const confirmFullAccess = async () => {
    const next = confirmMode;
    if (!next) return;
    if (await apply(next)) {
      setConfirmMode(undefined);
      close(true);
    } else {
      // Surface the failure in the menu rather than a dialog with no error seat.
      setConfirmMode(undefined);
      setOpen(true);
    }
  };

  return (
    <div className="mode-menu-root">
      <button
        ref={triggerRef}
        type="button"
        className="mode-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        title={`权限模式：${info.label}`}
        disabled={disabled}
        onClick={() => {
          if (open) close();
          else {
            setOpen(true);
            setError(undefined);
          }
        }}
      >
        <Icon name={info.icon} size={14} />
        <span className="mode-trigger-label" title={info.label}>
          {info.label}
        </span>
        <Icon name="chevron-down" size={12} />
      </button>

      {open ? (
        <OverlayPortal>
          <div
            ref={rootRef}
            className="model-popover mode-menu"
            role="menu"
            aria-label="权限模式"
            tabIndex={-1}
            style={position}
          >
            <div className="mode-menu-head">权限模式</div>
            {ACCESS_MODES.map((item) => {
              const selected = item.id === mode;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  className={`mode-menu-item${selected ? " selected" : ""}`}
                  disabled={Boolean(busy)}
                  onClick={() => void choose(item.id)}
                >
                  <span className="mode-menu-icon">
                    <Icon name={item.icon} size={15} />
                  </span>
                  <span className="mode-menu-main">
                    <span className="mode-menu-title">{item.label}</span>
                    <span className="mode-menu-desc">{item.description}</span>
                  </span>
                  <span className="mode-menu-check" aria-hidden="true">
                    {busy === item.id ? "…" : selected ? <Icon name="check" size={13} /> : null}
                  </span>
                </button>
              );
            })}
            {error ? (
              <div className="mode-menu-error" role="alert">
                {error}
              </div>
            ) : null}
          </div>
        </OverlayPortal>
      ) : null}

      {confirmMode ? (
        <ConfirmDialog
          title="要启用完全访问吗？"
          description={`${FULL_ACCESS_DESCRIPTION} 你可以随时切回其他权限模式。`}
          acknowledgement="我已了解风险，并对自己的数据安全负责。"
          confirmLabel="确认启用"
          cancelLabel="取消"
          danger
          busy={Boolean(busy)}
          onCancel={() => {
            if (!busy) setConfirmMode(undefined);
          }}
          onConfirm={() => void confirmFullAccess()}
        />
      ) : null}
    </div>
  );
}
