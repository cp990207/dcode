import { useId, useState } from "react";
import { Icon } from "../components/Icon";
import { taskCounts, type InsightTodo } from "../zcode/sessionInsights";

export interface TaskDockProps {
  todos: readonly InsightTodo[];
  /** Expanded is opt-in so the composer dock stays compact by default. */
  initialExpanded?: boolean;
}

const STATUS_LABELS: Record<InsightTodo["status"], string> = {
  completed: "已完成",
  in_progress: "进行中",
  pending: "待处理",
};

function progressLabel(todos: readonly InsightTodo[]): string {
  const counts = taskCounts(todos);
  return [
    ...(counts.completed > 0 ? [`${counts.completed} 已完成`] : []),
    ...(counts.active > 0 ? [`${counts.active} 进行中`] : []),
    ...(counts.pending > 0 ? [`${counts.pending} 待处理`] : []),
  ].join("\u2002·\u2002");
}

/** Compact, collapsed-by-default summary of the current session task list. */
export function TaskDock({ todos, initialExpanded = false }: TaskDockProps) {
  const [expanded, setExpanded] = useState(initialExpanded);
  const listId = useId();

  if (todos.length === 0) return null;

  return (
    <section
      className="session-task-dock task-dock"
      data-testid="task-dock"
      aria-label="任务"
    >
      <div className="session-task-dock__body">
        <button
          type="button"
          className="session-task-dock__header task-dock-header"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded((value) => !value)}
        >
          <span className="session-task-dock__lead" aria-hidden="true">
            <Icon name="plan" size={16} />
          </span>
          <span className="session-task-dock__title">任务</span>
          <span className="session-task-dock__progress" data-testid="task-dock-count">
            {progressLabel(todos)}
          </span>
          <span
            className={`session-task-dock__chevron${expanded ? " is-expanded" : ""}`}
            aria-hidden="true"
          >
            <Icon name="chevron-down" size={13} />
          </span>
        </button>
        {expanded ? (
          <ul className="session-task-dock__list task-dock-list" id={listId}>
            {todos.map((todo, index) => (
              <li
                className="session-task-dock__item"
                data-status={todo.status}
                key={`${todo.status}:${todo.content}:${index}`}
              >
                <span
                  className={`session-task-dock__glyph is-${todo.status}`}
                  role="img"
                  aria-label={STATUS_LABELS[todo.status]}
                >
                  {todo.status === "completed" ? (
                    <Icon name="check" size={12} />
                  ) : (
                    <span className="session-task-dock__dot" aria-hidden="true" />
                  )}
                </span>
                <span className="session-task-dock__content" title={todo.content}>
                  {todo.content}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
