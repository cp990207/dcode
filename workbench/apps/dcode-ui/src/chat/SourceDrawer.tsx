import { useEffect, useRef, useState, type RefObject } from "react";
import { CopyButton } from "../components/CopyButton";
import { Icon } from "../components/Icon";
import { OverlayPortal } from "../components/OverlayPortal";
import { isOpenableSourceUrl, openSourceUrl } from "./client";
import { formatChatTimestamp } from "./chatFormat";
import type { ChatSourceSnapshot } from "./useChatController";

export function SourceDrawer({
  open,
  snapshot,
  selectedSourceId,
  onSelect,
  onClose,
  returnFocusRef,
}: {
  open: boolean;
  snapshot?: ChatSourceSnapshot;
  selectedSourceId?: string;
  onSelect: (sourceId: string) => void;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
}) {
  const rootRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [overlay, setOverlay] = useState(false);
  const [openError, setOpenError] = useState<string>();

  useEffect(() => {
    if (!open) return;
    const update = () => {
      const main = document.querySelector<HTMLElement>(".main");
      const mainWidth = main?.getBoundingClientRect().width ?? window.innerWidth;
      setOverlay(window.innerWidth <= 1179 || mainWidth - 336 < 560);
    };
    update();
    window.addEventListener("resize", update);
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(update);
    const main = document.querySelector<HTMLElement>(".main");
    if (main) observer?.observe(main);
    closeRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !overlay || !rootRef.current) return;
      const focusable = Array.from(
        rootRef.current.querySelectorAll<HTMLElement>("button:not(:disabled), [tabindex='0']"),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("keydown", onKeyDown, true);
      observer?.disconnect();
      returnFocusRef.current?.focus({ preventScroll: true });
    };
  }, [onClose, open, overlay, returnFocusRef]);

  if (!open || !snapshot) return null;

  const openOriginal = async (url: string) => {
    setOpenError(undefined);
    try {
      const opened = await openSourceUrl(url);
      if (!opened) setOpenError("此来源链接无效，无法打开原文。");
    } catch (cause) {
      setOpenError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  return (
    <OverlayPortal>
      {overlay ? (
        <button
          type="button"
          className="chat-source-backdrop"
          aria-label="关闭来源面板背景"
          onClick={onClose}
        />
      ) : null}
      <aside
        ref={rootRef}
        className="chat-source-drawer"
        data-overlay={overlay}
        role={overlay ? "dialog" : "complementary"}
        aria-modal={overlay ? true : undefined}
        aria-label="回答来源"
      >
        <header className="chat-source-header">
          <div>
            <h2>来源</h2>
            <p>{snapshot.sources.length} 个实引来源</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon-button"
            aria-label="关闭来源面板"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>
        <div className="chat-source-meta">
          {snapshot.searchedAt ? <span>检索于 {formatChatTimestamp(snapshot.searchedAt)}</span> : null}
          {snapshot.searchCount > 0 ? <span>{snapshot.searchCount} 次检索</span> : null}
          {snapshot.query ? <span className="chat-source-query">检索词：{snapshot.query}</span> : null}
        </div>
        {openError ? <div className="chat-inline-error" role="alert">{openError}</div> : null}
        <div className="chat-source-list">
          {snapshot.sources.map((source, index) => {
            const selected = source.id === selectedSourceId;
            const safe = isOpenableSourceUrl(source.url);
            return (
              <article
                key={source.id}
                className="chat-source-item"
                data-selected={selected}
                aria-label={`来源 ${index + 1}：${source.title}`}
              >
                <button
                  type="button"
                  className="chat-source-select"
                  onClick={() => onSelect(source.id)}
                  onFocus={() => onSelect(source.id)}
                >
                  <span className="chat-source-number">{index + 1}</span>
                  <span className="chat-source-title">{source.title}</span>
                  <span className="chat-source-domain">{source.domain}</span>
                </button>
                <p className="chat-source-snippet">{source.snippet}</p>
                <div className="chat-source-dates">
                  {source.publishedAt ? <span>发布：{formatChatTimestamp(source.publishedAt)}</span> : null}
                  <span>检索：{formatChatTimestamp(source.retrievedAt)}</span>
                </div>
                <div className="chat-source-actions">
                  <CopyButton text={source.url} title="复制来源链接" className="chat-source-copy" />
                  <button
                    type="button"
                    className="button chat-source-open"
                    disabled={!safe}
                    onClick={() => void openOriginal(source.url)}
                  >
                    打开原文
                  </button>
                </div>
              </article>
            );
          })}
        </div>
        <p className="chat-source-disclaimer">编号只能说明出处存在，结论是否被支持仍需核对原文。</p>
      </aside>
    </OverlayPortal>
  );
}
