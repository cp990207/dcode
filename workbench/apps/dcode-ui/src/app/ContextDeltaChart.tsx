import { useId, useMemo, useState, type KeyboardEvent } from "react";
import type {
  InsightBucketKey,
  InsightDeltaStep,
  InsightRequest,
} from "../zcode/sessionInsights";

export interface ContextDeltaChartProps {
  steps: readonly InsightDeltaStep[];
  /** Open the timeline for the request represented by a column. */
  onOpenStep?: (request: InsightRequest) => void;
  loading?: boolean;
  emptyMessage?: string;
}

const BUCKET_LABELS: Record<InsightBucketKey, string> = {
  input: "输入",
  cacheRead: "缓存读取",
  cacheWrite: "缓存写入",
  output: "输出",
};

const BUCKET_COLORS: Record<InsightBucketKey, string> = {
  input: "var(--chart-token-input)",
  cacheRead: "var(--chart-token-cache-read)",
  cacheWrite: "var(--chart-token-cache-write)",
  output: "var(--chart-token-output)",
};

const STEP_COUNT = 20;

function signed(value: number): string {
  if (value > 0) return `+${value.toLocaleString("zh-CN")}`;
  return value.toLocaleString("zh-CN");
}

function stepLabel(step: InsightDeltaStep): string {
  return `第 ${step.request.turn} 轮第 ${step.request.step} 步`;
}

function moveColumnFocus(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
  let nextIndex: number;
  if (event.key === "ArrowRight") nextIndex = Math.min(index + 1, STEP_COUNT - 1);
  else if (event.key === "ArrowLeft") nextIndex = Math.max(index - 1, 0);
  else if (event.key === "Home") nextIndex = 0;
  else if (event.key === "End") nextIndex = STEP_COUNT - 1;
  else return;
  event.preventDefault();
  const columns = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
    "[data-delta-index]",
  );
  if (!columns) return;
  const boundedIndex = Math.min(nextIndex, columns.length - 1);
  columns.item(boundedIndex)?.focus();
}

/** Twenty-request context delta chart with stacked gains and net-loss markers. */
export function ContextDeltaChart({
  steps,
  onOpenStep,
  loading = false,
  emptyMessage = "暂无增量数据",
}: ContextDeltaChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const tooltipId = useId();
  const maxGross = useMemo(
    () => Math.max(1, ...steps.map((step) => step.gross)),
    [steps],
  );

  if (loading) {
    return (
      <div className="si-delta-chart insights-delta-chart" aria-busy="true">
        <div className="si-delta-plot si-delta-skeleton" aria-hidden="true">
          {Array.from({ length: STEP_COUNT }, (_, index) => (
            <span
              key={index}
              data-delta-skeleton=""
              style={{ height: `${18 + ((index * 17) % 62)}%` }}
            />
          ))}
        </div>
        <span className="si-sr-only" role="status">
          正在加载上下文增量
        </span>
      </div>
    );
  }

  if (steps.length === 0) {
    return (
      <div className="si-delta-chart si-delta-empty insights-delta-chart" role="status">
        {emptyMessage}
      </div>
    );
  }

  const activeStep = activeIndex === null ? undefined : steps[activeIndex];
  const positiveParts = activeStep?.parts.filter((part) => part.value > 0) ?? [];
  const tooltipLeft = activeIndex === null
    ? 50
    : Math.min(82, Math.max(18, ((activeIndex + 0.5) / STEP_COUNT) * 100));

  return (
    <div
      className="si-delta-chart insights-delta-chart"
      onMouseLeave={() => setActiveIndex(null)}
    >
      <div
        className="si-delta-plot"
        role="group"
        aria-label="最近 20 次模型请求的上下文增量"
        style={{ gridTemplateColumns: `repeat(${STEP_COUNT}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: STEP_COUNT }, (_, index) => (
          <span
            key={index}
            className="si-delta-lane"
            data-delta-lane=""
            style={{ gridColumn: index + 1, gridRow: 1 }}
            aria-hidden="true"
          />
        ))}
        {steps.map((step, index) => (
          <button
            key={step.request.id}
            type="button"
            className="si-delta-column insights-delta-column"
            data-delta-index={index}
            data-delta-net={step.net}
            data-delta-gross={step.gross}
            style={{ gridColumn: index + 1, gridRow: 1 }}
            aria-label={`${stepLabel(step)}，净增量 ${signed(step.net)} tokens${
              onOpenStep ? "，打开时间线" : ""
            }`}
            aria-describedby={activeIndex === index ? tooltipId : undefined}
            onMouseEnter={() => setActiveIndex(index)}
            onFocus={() => setActiveIndex(index)}
            onBlur={() => setActiveIndex(null)}
            onClick={() => onOpenStep?.(step.request)}
            onKeyDown={(event) => moveColumnFocus(event, index)}
          >
            {step.gross > 0 ? (
              <span
                className="si-delta-stack"
                style={{ height: `${(step.gross / maxGross) * 100}%` }}
                aria-hidden="true"
              >
                {step.parts
                  .filter((part) => part.value > 0)
                  .map((part) => (
                    <span
                      key={part.key}
                      className="si-delta-segment"
                      data-delta-part={part.key}
                      style={{
                        flexGrow: part.value,
                        background: BUCKET_COLORS[part.key],
                      }}
                    />
                  ))}
              </span>
            ) : null}
            {step.net < 0 ? (
              <span className="si-delta-down" data-delta-down="" aria-hidden="true" />
            ) : null}
          </button>
        ))}
      </div>
      {activeStep ? (
        <div
          id={tooltipId}
          className="si-delta-tooltip"
          role="tooltip"
          style={{ left: `${tooltipLeft}%` }}
        >
          <div className="si-delta-tooltip-head">{stepLabel(activeStep)}</div>
          <div className="si-delta-tooltip-net">
            <span>净增量</span>
            <strong>{signed(activeStep.net)}</strong>
          </div>
          <div className="si-delta-tooltip-parts">
            {positiveParts.length > 0 ? (
              positiveParts.map((part) => (
                <span key={part.key}>
                  <i style={{ background: BUCKET_COLORS[part.key] }} />
                  {BUCKET_LABELS[part.key]}
                  <b>+{part.value.toLocaleString("zh-CN")}</b>
                </span>
              ))
            ) : (
              <span>无正向增量</span>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
