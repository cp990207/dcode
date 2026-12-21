import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "../components/Icon";
import { OverlayPortal } from "../components/OverlayPortal";
import { usePopoverPosition } from "../components/usePopoverPosition";
import { formatModelLabel, formatThoughtLevel } from "../lib/modelLabel";

export interface ModelMenuModel {
  modelId: string;
  config?: { enabled?: boolean };
}

export interface ModelMenuProvider {
  providerId: string;
  providerName?: string;
  models?: ModelMenuModel[];
}

export interface ModelMenuProps {
  providers: ModelMenuProvider[];
  config: Record<string, any>;
  fallbackLabel?: string;
  disabled?: boolean;
  autoOpen?: boolean;
  onSwitch: (providerId: string, modelId: string, thought?: string) => Promise<void>;
}

type Pane = "root" | "model" | "effort";

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function visibleProviders(providers: ModelMenuProvider[]): Array<ModelMenuProvider & { models: ModelMenuModel[] }> {
  return providers
    .map((provider) => ({
      ...provider,
      models: (provider.models ?? []).filter((model) => model.config?.enabled !== false),
    }))
    .filter((provider) => provider.models.length > 0);
}

/**
 * Composer model seat: a chip showing model + reasoning level, opening a
 * two-level menu (model / effort) with drill-down lists. Mirrors DSH's
 * `ModelSelect`: root cells carry the current values, lists mark the current
 * entry with a trailing check, Escape backs out of a drilled pane first.
 */
export function ModelMenu({
  providers,
  config,
  fallbackLabel,
  disabled,
  autoOpen,
  onSwitch,
}: ModelMenuProps) {
  const [open, setOpen] = useState(false);
  const [pane, setPane] = useState<Pane>("root");
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const autoOpened = useRef(false);
  const position = usePopoverPosition(triggerRef, 264, "right", 8, open);

  const groups = visibleProviders(providers);
  const providerId = String(config?.modelSelection?.providerId ?? config?.provider ?? "");
  const modelId = String(config?.modelSelection?.modelId ?? config?.model ?? "");
  const thought = String(config?.thought ?? "");
  const thoughtLevels = Array.isArray(config?.thoughtLevels)
    ? config.thoughtLevels.map(String).filter(Boolean)
    : [];
  if (thought && !thoughtLevels.includes(thought)) thoughtLevels.unshift(thought);
  const modelLabel = modelId ? formatModelLabel(modelId) : fallbackLabel || "选择模型";
  const levelLabel = formatThoughtLevel(thought);
  const hasProviders = groups.length > 0;

  const close = (restoreFocus = false) => {
    setOpen(false);
    setPane("root");
    setError(undefined);
    if (restoreFocus) queueMicrotask(() => triggerRef.current?.focus());
  };

  const show = () => {
    setOpen(true);
    setPane(modelId ? "root" : "model");
    setError(undefined);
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
      if (pane !== "root") {
        setPane("root");
        return;
      }
      close(true);
    };
    document.addEventListener("pointerdown", closeOutside, true);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside, true);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open, pane]);

  useEffect(() => {
    if (!open) return;
    // Keep the opening state quiet: focus the card, not the first row, so the
    // menu matches the reference (no row highlight until the user navigates).
    rootRef.current?.focus({ preventScroll: true });
  }, [open, pane]);

  useEffect(() => {
    if (!autoOpen || autoOpened.current || !hasProviders || disabled) return;
    autoOpened.current = true;
    setOpen(true);
    setPane("root");
  }, [autoOpen, hasProviders, disabled]);

  useEffect(() => {
    if (disabled && open) close();
  }, [disabled, open]);

  const chooseModel = async (nextProviderId: string, nextModelId: string) => {
    if (busy) return;
    if (nextProviderId === providerId && nextModelId === modelId) {
      close(true);
      return;
    }
    setBusy(`${nextProviderId}/${nextModelId}`);
    setError(undefined);
    try {
      // Empty thought lets the core pick the target model's default level.
      await onSwitch(nextProviderId, nextModelId, "");
      close(true);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(undefined);
    }
  };

  const chooseThought = async (level: string) => {
    if (busy || !providerId || !modelId) return;
    if (level === thought) {
      close(true);
      return;
    }
    setBusy(`thought:${level}`);
    setError(undefined);
    try {
      await onSwitch(providerId, modelId, level);
      close(true);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(undefined);
    }
  };

  const onPopoverKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const root = rootRef.current;
    if (!root) return;
    event.preventDefault();
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
    if (buttons.length === 0) return;
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const offset = event.key === "ArrowDown" ? 1 : -1;
    const next = index === -1 ? 0 : (index + offset + buttons.length) % buttons.length;
    buttons[next]?.focus();
  };

  return (
    <div className="model-menu-root">
      <button
        ref={triggerRef}
        type="button"
        className="model-trigger"
        aria-label={
          levelLabel
            ? `选择模型：${modelLabel}，推理等级 ${levelLabel}`
            : `选择模型：${modelLabel}`
        }
        aria-haspopup="menu"
        aria-expanded={open}
        aria-busy={busy !== undefined}
        disabled={disabled || !hasProviders}
        onClick={() => (open ? close(true) : show())}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            show();
          }
        }}
      >
        <span className="model-trigger-model">{modelLabel}</span>
        {levelLabel ? <span className="model-trigger-level">{levelLabel}</span> : null}
        <Icon name="chevron-down" size={12} className="model-trigger-chevron" />
      </button>

      {open ? (
        <OverlayPortal>
          <div
            ref={rootRef}
            className="model-popover"
            style={position}
            role="menu"
            aria-label="模型设置"
            tabIndex={-1}
            onKeyDown={onPopoverKeyDown}
          >
            {pane === "root" ? (
              <div className="mp-root">
                <button type="button" role="menuitem" className="mp-cell" onClick={() => setPane("model")}>
                  <span className="mp-cell-label">模型</span>
                  <span className="mp-cell-value">{modelLabel}</span>
                  <Icon name="chevron-right" size={12} className="mp-cell-chevron" />
                </button>
                {thoughtLevels.length > 0 ? (
                  <button type="button" role="menuitem" className="mp-cell" onClick={() => setPane("effort")}>
                    <span className="mp-cell-label">推理等级</span>
                    <span className="mp-cell-value">{levelLabel || "—"}</span>
                    <Icon name="chevron-right" size={12} className="mp-cell-chevron" />
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="mp-pane">
                <div className="mp-pane-head">
                  <button
                    type="button"
                    className="mp-back"
                    aria-label="返回"
                    onClick={() => setPane("root")}
                  >
                    <Icon name="arrow-left" size={14} />
                  </button>
                  <span>{pane === "model" ? "模型" : "推理等级"}</span>
                </div>

                {pane === "model" ? (
                  <div className="mp-list" role="group" aria-label="模型列表">
                    {groups.length === 0 ? (
                      <div className="mp-empty">暂无可用模型。</div>
                    ) : (
                      groups.map((group) => (
                        <div className="mp-group" key={group.providerId}>
                          <div className="mp-group-label">{group.providerName ?? group.providerId}</div>
                          {group.models.map((model) => {
                            const selected =
                              group.providerId === providerId && model.modelId === modelId;
                            const key = `${group.providerId}/${model.modelId}`;
                            return (
                              <button
                                key={key}
                                type="button"
                                role="menuitemradio"
                                aria-checked={selected}
                                className={selected ? "mp-option selected" : "mp-option"}
                                disabled={busy !== undefined}
                                onClick={() => void chooseModel(group.providerId, model.modelId)}
                              >
                                <span className="mp-option-name">{formatModelLabel(model.modelId)}</span>
                                {busy === key ? (
                                  <span className="mp-option-busy">切换中</span>
                                ) : selected ? (
                                  <Icon name="check" size={14} className="mp-check" />
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      ))
                    )}
                  </div>
                ) : (
                  <div className="mp-list" role="group" aria-label="推理等级列表">
                    {thoughtLevels.length === 0 ? (
                      <div className="mp-empty">当前模型未提供推理等级。</div>
                    ) : (
                      thoughtLevels.map((level) => (
                        <button
                          key={level}
                          type="button"
                          role="menuitemradio"
                          aria-checked={level === thought}
                          className={level === thought ? "mp-option selected" : "mp-option"}
                          disabled={busy !== undefined}
                          onClick={() => void chooseThought(level)}
                        >
                          <span className="mp-option-name">{formatThoughtLevel(level)}</span>
                          {busy === `thought:${level}` ? (
                            <span className="mp-option-busy">切换中</span>
                          ) : level === thought ? (
                            <Icon name="check" size={14} className="mp-check" />
                          ) : null}
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            {error ? (
              <div className="mp-error" role="alert">
                <Icon name="alert" size={12} />
                <span>{error}</span>
              </div>
            ) : null}
          </div>
        </OverlayPortal>
      ) : null}
    </div>
  );
}
