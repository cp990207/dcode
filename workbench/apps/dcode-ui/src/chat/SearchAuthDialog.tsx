import { useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { OverlayPortal } from "../components/OverlayPortal";
import { searchServiceLabel } from "./chatFormat";
import type { PendingChatSearch } from "./useChatController";
import type { SearchConfirmationDecision } from "./types";

export function SearchAuthDialog({
  pending,
  onDecision,
}: {
  pending: PendingChatSearch;
  onDecision: (
    decision: SearchConfirmationDecision,
    query: string,
  ) => Promise<void>;
}) {
  const [query, setQuery] = useState(pending.query);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const rootRef = useRef<HTMLDivElement>(null);
  const queryRef = useRef<HTMLTextAreaElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const busyRef = useRef(false);
  busyRef.current = busy;

  useEffect(() => {
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    queryRef.current?.focus();
    queryRef.current?.select();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busyRef.current) {
        event.preventDefault();
        event.stopPropagation();
        void decide("cancel");
      }
      if (event.key !== "Tab") return;
      const root = rootRef.current;
      if (!root) return;
      const focusable = Array.from(
        root.querySelectorAll<HTMLElement>("button:not(:disabled), textarea:not(:disabled), input:not(:disabled)"),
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
      window.removeEventListener("keydown", onKeyDown, true);
      returnFocusRef.current?.focus?.({ preventScroll: true });
    };
    // The request identity freezes the dialog for one authorization decision.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending.requestId]);

  const decide = async (decision: SearchConfirmationDecision) => {
    if (busy) return;
    if (decision !== "cancel" && !query.trim()) {
      setError("检索词不能为空。");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await onDecision(decision, query.trim());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setBusy(false);
    }
  };

  return (
    <OverlayPortal>
      <div className="modal-backdrop chat-search-auth-backdrop">
        <div
          ref={rootRef}
          className="dialog chat-search-auth"
          role="dialog"
          aria-modal="true"
          aria-labelledby="chat-search-auth-title"
          aria-describedby="chat-search-auth-description"
        >
          <div className="dialog-head">
            <h2 id="chat-search-auth-title">允许搜索网页？</h2>
            <button
              type="button"
              className="icon-button"
              aria-label="关闭"
              disabled={busy}
              onClick={() => void decide("cancel")}
            >
              <Icon name="close" />
            </button>
          </div>
          <p className="dialog-note" id="chat-search-auth-description">
            将向 <strong>{searchServiceLabel(pending.service)}</strong> 发送下面的检索词（由模型结合本对话生成，可修改）。
            搜索可能产生额外费用；不会发送历史对话正文或模型 Key。
          </p>
          <label className="chat-search-auth-query">
            <span>检索词</span>
            <textarea
              ref={queryRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              rows={3}
              disabled={busy}
            />
          </label>
          <p className="chat-search-auth-cost">{pending.costNotice}</p>
          {error ? <div className="chat-inline-error" role="alert">{error}</div> : null}
          <div className="dialog-actions chat-search-auth-actions">
            <button type="button" className="button" disabled={busy} onClick={() => void decide("cancel")}>
              取消
            </button>
            <button type="button" className="button" disabled={busy} onClick={() => void decide("model-only")}>
              仅用模型
            </button>
            <button type="button" className="button" disabled={busy} onClick={() => void decide("allow-once")}>
              允许本次
            </button>
            <button type="button" className="button primary" disabled={busy} onClick={() => void decide("remember")}>
              记住选择
            </button>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}
