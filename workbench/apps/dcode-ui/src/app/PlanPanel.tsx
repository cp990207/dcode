import { useState } from "react";
import { Icon } from "../components/Icon";

/**
 * Collapsible plan surface. The top strip stays visible so the user keeps the
 * progress and current step in view; the full list only renders when expanded.
 * Default collapsed: long plans should not push the transcript off screen.
 */
export function PlanPanel({
  plan,
  initialExpanded = false,
}: {
  plan: any;
  initialExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(initialExpanded);
  const items = Array.isArray(plan?.items) ? plan.items : [];
  const completed = items.filter((item: any) => item.status === "completed").length;
  const total = items.length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const current = items.find(
    (item: any) => item.status === "inProgress" || item.status === "in_progress",
  );

  return (
    <section className={`plan-panel${expanded ? "" : " collapsed"}`} aria-label="计划">
      <button
        type="button"
        className="plan-head"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
      >
        <span className="plan-title">计划</span>
        <span className="plan-progress">
          {completed}/{total}
        </span>
        {!expanded ? (
          <span className="plan-current" title={current?.content ?? "暂无进行中步骤"}>
            {current?.content ?? "暂无进行中步骤"}
          </span>
        ) : null}
        <span className={`plan-chevron${expanded ? " expanded" : ""}`} aria-hidden="true">
          <Icon name="chevron-down" size={13} />
        </span>
      </button>
      {expanded ? (
        <>
          {total > 0 ? (
            <div className="plan-meter" aria-hidden="true">
              <span style={{ width: `${percent}%` }} />
            </div>
          ) : null}
          {total > 0 ? (
            <ol className="plan-list">
              {items.map((item: any) => {
                const status =
                  item.status === "in_progress" || item.status === "inProgress"
                    ? "inProgress"
                    : item.status;
                return (
                  <li key={item.id} className={`plan-item ${status}`}>
                    <span className="plan-dot" />
                    <span>{item.content}</span>
                  </li>
                );
              })}
            </ol>
          ) : (
            <div className="panel-empty">暂无计划。</div>
          )}
        </>
      ) : null}
    </section>
  );
}
