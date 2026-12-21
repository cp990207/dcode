import { useEffect, useMemo, useRef, useState } from "react";
import type { Row } from "../zcode/rows";
import { Icon } from "../components/Icon";
import { formatDuration } from "../lib/format";
import { reasoningState, reasoningSummary } from "./reasoningDisplay";
import { useReasoningReveal } from "./useReasoningReveal";
import { AnimatedDisclosure } from "./AnimatedDisclosure";

export function ReasoningMessage({ row }: { row: Row }) {
  const text = typeof row.text === "string" ? row.text : "";
  const state = reasoningState(row.state);
  const streaming = state === "streaming";
  const { visibleText, revealing } = useReasoningReveal(text, streaming);
  const [open, setOpen] = useState(streaming);
  const userInteractedRef = useRef(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const followRef = useRef(true);
  const preview = useMemo(() => (open ? "" : reasoningSummary(text, streaming)), [open, text, streaming]);
  const previewLabel = preview.length > 160 ? `${preview.slice(0, 159)}…` : preview;
  const duration = typeof row.durationMs === "number" ? row.durationMs : undefined;
  const statusLabel =
    state === "streaming"
      ? "思考中…"
      : state === "interrupted"
        ? "已中断"
        : duration !== undefined
          ? `已思考 ${formatDuration(duration)}`
          : "思考完成";

  useEffect(() => {
    if (userInteractedRef.current) return;
    setOpen(streaming || revealing);
  }, [streaming, revealing]);

  useEffect(() => {
    const body = bodyRef.current;
    if (!open || !body || !followRef.current) return;
    body.scrollTop = body.scrollHeight;
  }, [open, visibleText]);

  if (!streaming && text.trim().length === 0) return null;

  const toggle = () => {
    userInteractedRef.current = true;
    followRef.current = !open && (streaming || revealing);
    setOpen((value) => !value);
  };

  return (
    <section
      className={`reasoning${open ? " is-open" : ""}`}
      data-state={state}
      data-expanded={open ? "true" : "false"}
      data-revealing={revealing ? "true" : "false"}
      data-text-length={text.length}
      aria-busy={streaming || undefined}
    >
      <div className="reasoning-head">
        <button
          type="button"
          className="reasoning-toggle"
          aria-expanded={open}
          aria-label={`${open ? "收起" : "展开"}思考过程，${statusLabel}${
            previewLabel ? `，${previewLabel}` : ""
          }`}
          onClick={toggle}
        >
          <span className="reasoning-caret">
            <Icon name={open ? "chevron-down" : "chevron-right"} size={12} />
          </span>
          <span className="reasoning-title">思考过程</span>
          {!open && preview ? (
            <span className="reasoning-preview" title={previewLabel}>
              {preview}
            </span>
          ) : null}
          <span className="reasoning-spacer" />
          <span className="reasoning-status">{statusLabel}</span>
        </button>
      </div>
      <span className="sr-only" role="status">
        {statusLabel}
      </span>
      <AnimatedDisclosure open={open}>
        <div
          className="reasoning-body"
          ref={bodyRef}
          role="region"
          aria-label="思考过程正文"
          tabIndex={0}
          onScroll={() => {
            const body = bodyRef.current;
            if (!body) return;
            followRef.current = body.scrollHeight - body.scrollTop - body.clientHeight < 32;
          }}
        >
          <div className="reasoning-text">
            {visibleText || (streaming || revealing ? "正在组织思路…" : "")}
            {streaming || revealing ? (
              <span className="caret reasoning-stream-caret" aria-hidden="true">
                ▍
              </span>
            ) : null}
          </div>
        </div>
      </AnimatedDisclosure>
    </section>
  );
}
