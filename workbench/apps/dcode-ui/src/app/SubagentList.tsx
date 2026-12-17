import { useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import {
  subagentElapsedLabel,
  subagentStatusLabel,
  type SubagentListItem,
} from "../zcode/subagents";

export interface SubagentListProps {
  items: readonly SubagentListItem[];
  onOpen?: (childSessionId: string) => void;
  /** Fixed clock for fixtures and deterministic rendering. */
  now?: number;
}

/** Session Panel activity rows for running and settled subagents. */
export function SubagentList({ items, onOpen, now }: SubagentListProps) {
  const [tick, setTick] = useState(() => Date.now());
  const hasRunning = items.some((item) => item.status === "running");

  useEffect(() => {
    if (now !== undefined || !hasRunning) return;
    const timer = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasRunning, now]);

  const currentNow = now ?? tick;
  if (items.length === 0) {
    return <div className="si-subagent-empty">暂无子 Agent</div>;
  }

  return (
    <ul className="si-subagent-list" aria-label="子 Agent 列表">
      {items.map((item) => {
        const statusLabel = subagentStatusLabel(item.status);
        const elapsed = subagentElapsedLabel(item, currentNow);
        const interactive = Boolean(item.childSessionId && onOpen);
        const body = (
          <>
            <span
              className="si-subagent-status"
              data-status={item.status}
              role="img"
              aria-label={statusLabel}
            >
              <span className="si-subagent-dot" aria-hidden="true" />
            </span>
            <span className="si-subagent-title" title={item.summary ?? item.title}>
              {item.title}
            </span>
          </>
        );

        return (
          <li
            key={item.id}
            className="si-subagent-item"
            data-subagent-status={item.status}
          >
            <div className="si-subagent-row insights-subagent-row">
              {interactive ? (
                <button
                  type="button"
                  className="si-subagent-body si-subagent-body-button"
                  aria-label={`打开子 Agent：${item.title}`}
                  onClick={() => onOpen?.(item.childSessionId ?? "")}
                >
                  {body}
                </button>
              ) : (
                <div className="si-subagent-body">{body}</div>
              )}
              <span className="si-subagent-time">{elapsed ?? statusLabel}</span>
              {interactive ? (
                <span className="si-subagent-chevron" aria-hidden="true">
                  <Icon name="chevron-right" size={14} />
                </span>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
