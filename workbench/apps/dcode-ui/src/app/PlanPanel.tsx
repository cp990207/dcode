export function PlanPanel({ plan }: { plan: any }) {
  const items = Array.isArray(plan?.items) ? plan.items : [];
  const completed = items.filter((item: any) => item.status === "completed").length;
  const total = items.length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <section className="plan-panel" aria-label="计划">
      <div className="plan-head">
        <span className="plan-title">计划</span>
        <span className="plan-progress">
          {completed}/{total}
        </span>
      </div>
      {total > 0 ? (
        <div className="plan-meter" aria-hidden="true">
          <span style={{ width: `${percent}%` }} />
        </div>
      ) : null}
      {total > 0 ? (
        <ol className="plan-list">
          {items.map((item: any) => {
            const status = item.status === "in_progress" ? "inProgress" : item.status;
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
    </section>
  );
}
