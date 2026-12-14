import {
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { Icon } from "../components/Icon";
import { formatCompactTokens, formatRelativeTime } from "../lib/format";
import {
  aggregateTimelineRequests,
  eventsForRequests,
  type InsightBucketKey,
  type InsightDeltaPart,
  type InsightEvent,
  type SessionInsights,
  type TimelineRequest,
} from "../zcode/sessionInsights";

export type TimelineGranularity = "step" | "turn";
export type TimelineMode = "total" | "delta";

export interface ContextTimelineViewProps {
  insights: SessionInsights | undefined;
  loading: boolean;
  error: string | undefined;
  onRetry: () => void;
  /** Optional initial view state; the integrated tab uses the defaults. */
  initialGranularity?: TimelineGranularity;
  initialMode?: TimelineMode;
  initialOverview?: boolean;
  initialSelectedId?: string | null;
  /** Clock seat for deterministic relative request timestamps. */
  now?: number;
}

interface TimelineRow {
  request: TimelineRequest;
  buckets: InsightDeltaPart[];
  delta: InsightDeltaPart[];
  events: InsightEvent[];
}

const BUCKET_META: Array<{ key: InsightBucketKey; label: string; color: string }> = [
  { key: "input", label: "输入（未缓存）", color: "var(--chart-token-input)" },
  { key: "cacheRead", label: "缓存读取", color: "var(--chart-token-cache-read)" },
  { key: "cacheWrite", label: "缓存写入", color: "var(--chart-token-cache-write)" },
  { key: "output", label: "输出", color: "var(--chart-token-output)" },
];

const EVENT_GLYPHS: Record<InsightEvent["kind"], string> = {
  compaction: "↘",
  model: "◆",
  subagent: "↗",
  skill: "✦",
  todo: "✓",
};

const REQUEST_TIME_FORMATTER = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function exactTokens(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

function signedTokens(value: number): string {
  if (value > 0) return `+${formatCompactTokens(value)}`;
  if (value < 0) return `−${formatCompactTokens(Math.abs(value))}`;
  return "0";
}

function signedExactTokens(value: number): string {
  if (value > 0) return `+${exactTokens(value)}`;
  if (value < 0) return `−${exactTokens(Math.abs(value))}`;
  return "0";
}

function requestTime(at: number): string {
  if (!Number.isFinite(at) || at <= 0) return "时间未知";
  return REQUEST_TIME_FORMATTER.format(new Date(at));
}

function bucketsOf(request: TimelineRequest): InsightDeltaPart[] {
  return [
    {
      key: "input",
      value: Math.max(0, request.input - request.cacheRead - request.cacheWrite),
    },
    { key: "cacheRead", value: request.cacheRead },
    { key: "cacheWrite", value: request.cacheWrite },
    { key: "output", value: request.output },
  ];
}

function sumBuckets(parts: readonly InsightDeltaPart[]): number {
  return parts.reduce((sum, part) => sum + part.value, 0);
}

function shortLabel(label: string): string {
  return label.replace(/^第\s*/, "").replace(/\s*(步|轮)$/, "");
}

/** Resolve the roving keyboard selection used by the timeline bars. */
export function nextTimelineIndex(
  current: number,
  key: string,
  count: number,
): number | null {
  if (count <= 0) return null;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key === "ArrowLeft") return Math.max(0, current - 1);
  if (key === "ArrowRight") return Math.min(count - 1, current + 1);
  return null;
}

function barLabel(row: TimelineRow, index: number, mode: TimelineMode): string {
  if (mode === "total") {
    return `${row.request.label}，总计 ${formatCompactTokens(row.request.total)}，${row.buckets
      .map((part) => {
        const meta = BUCKET_META.find((candidate) => candidate.key === part.key);
        return `${meta?.label ?? part.key} ${formatCompactTokens(part.value)}`;
      })
      .join("，")}`;
  }
  if (index === 0) return `${row.request.label}，基准请求，无相邻变化`;
  return `${row.request.label}，相邻变化 ${signedTokens(sumBuckets(row.delta))} tokens`;
}

/** Full persisted-request timeline with fixed details and event markers. */
export function ContextTimelineView({
  insights,
  loading,
  error,
  onRetry,
  initialGranularity = "step",
  initialMode = "total",
  initialOverview = false,
  initialSelectedId = null,
  now = Date.now(),
}: ContextTimelineViewProps) {
  const [granularity, setGranularity] = useState<TimelineGranularity>(initialGranularity);
  const [mode, setMode] = useState<TimelineMode>(initialMode);
  const [overview, setOverview] = useState(initialOverview);
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const requests = insights?.requests;
  const events = insights?.events;

  const rows = useMemo<TimelineRow[]>(() => {
    const sourceRequests = requests ?? [];
    const aggregated = aggregateTimelineRequests(sourceRequests, granularity);
    const mappedEvents = eventsForRequests(sourceRequests, events ?? []);
    const eventsByRow = new Map<string, InsightEvent[]>();
    for (const event of mappedEvents) {
      const source = sourceRequests[event.requestIndex];
      const rowId = granularity === "turn" ? `turn:${source.turn}` : source.id;
      const current = eventsByRow.get(rowId) ?? [];
      current.push(event);
      eventsByRow.set(rowId, current);
    }
    return aggregated.map((request, index) => {
      const buckets = bucketsOf(request);
      const previous = index > 0 ? bucketsOf(aggregated[index - 1]) : [];
      const delta = buckets.map((part, partIndex) => ({
        ...part,
        value: index > 0 ? part.value - (previous[partIndex]?.value ?? 0) : 0,
      }));
      return { request, buckets, delta, events: eventsByRow.get(request.id) ?? [] };
    });
  }, [requests, events, granularity]);

  const [focusIndex, setFocusIndex] = useState(() => {
    const selectedIndex = rows.findIndex((row) => row.request.id === initialSelectedId);
    return selectedIndex >= 0 ? selectedIndex : Math.max(0, rows.length - 1);
  });
  const barRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = rows.findIndex((row) => row.request.id === selectedId);
  const selectedRow = selectedIndex >= 0 ? rows[selectedIndex] : null;
  const activeFocusIndex = Math.min(Math.max(0, focusIndex), Math.max(0, rows.length - 1));

  const maxTotal = Math.max(
    1,
    ...rows.map((row) => sumBuckets(row.buckets)),
  );
  const maxPositive = Math.max(
    1,
    ...rows.map((row) =>
      row.delta.reduce((sum, part) => sum + Math.max(0, part.value), 0),
    ),
  );
  const maxNegative = Math.max(
    1,
    ...rows.map((row) =>
      row.delta.reduce((sum, part) => sum + Math.max(0, -part.value), 0),
    ),
  );

  function changeGranularity(next: TimelineGranularity) {
    setGranularity(next);
    setSelectedId(null);
    setFocusIndex(0);
  }

  function selectBar(index: number) {
    setFocusIndex(index);
    setSelectedId((current) =>
      current === rows[index].request.id ? null : rows[index].request.id,
    );
  }

  function handleBarKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = nextTimelineIndex(index, event.key, rows.length);
    if (next === null) return;
    event.preventDefault();
    setFocusIndex(next);
    setSelectedId(rows[next].request.id);
    barRefs.current[next]?.focus();
  }

  if (loading && !insights) {
    return (
      <section
        className="session-timeline session-timeline--state context-timeline-view"
        data-testid="context-timeline"
        role="status"
        aria-busy="true"
      >
        <span className="session-timeline__spinner" aria-hidden="true" />
        正在加载会话洞察…
      </section>
    );
  }

  if (error && !insights) {
    return (
      <section
        className="session-timeline session-timeline--state session-timeline--error context-timeline-view"
        data-testid="context-timeline"
        role="alert"
      >
        <Icon name="alert" size={16} />
        <span>{error}</span>
        <button type="button" className="session-timeline__retry" onClick={onRetry}>
          重试
        </button>
      </section>
    );
  }

  if (!insights || rows.length === 0) {
    return (
      <section
        className="session-timeline session-timeline--state context-timeline-view"
        data-testid="context-timeline"
      >
        <Icon name="info" size={16} />
        <span>发起一轮对话后，这里会展示每次模型请求的上下文构成</span>
        {insights?.truncated ? (
          <span className="session-timeline__scope">
            统计范围：最近 {insights.messageCount} 条消息
          </span>
        ) : null}
      </section>
    );
  }

  const selectedNet = selectedRow ? sumBuckets(selectedRow.delta) : 0;
  const selectedRelativeTime = selectedRow
    ? formatRelativeTime(selectedRow.request.at, now)
    : "";

  return (
    <section
      className="session-timeline context-timeline-view"
      data-testid="context-timeline"
      aria-label="上下文时间线"
      aria-busy={loading || undefined}
    >
      <header className="session-timeline__header">
        <div className="session-timeline__heading">
          <h2>上下文时间线</h2>
          <p>每次柱形对应一条持久化 step-finish 模型请求。</p>
          {insights.truncated ? (
            <span className="session-timeline__scope">
              统计范围：最近 {insights.messageCount} 条消息
            </span>
          ) : null}
        </div>
        <div className="session-timeline__controls timeline-controls">
          <div className="session-timeline__segmented" role="group" aria-label="时间线粒度">
            <button
              type="button"
              data-control="granularity-step"
              aria-pressed={granularity === "step"}
              onClick={() => changeGranularity("step")}
            >
              Step
            </button>
            <button
              type="button"
              data-control="granularity-turn"
              aria-pressed={granularity === "turn"}
              onClick={() => changeGranularity("turn")}
            >
              Turn
            </button>
          </div>
          <div className="session-timeline__segmented" role="group" aria-label="时间线数值">
            <button
              type="button"
              data-control="mode-total"
              aria-pressed={mode === "total"}
              onClick={() => setMode("total")}
            >
              Total
            </button>
            <button
              type="button"
              data-control="mode-delta"
              aria-pressed={mode === "delta"}
              onClick={() => setMode("delta")}
            >
              Delta
            </button>
          </div>
          <button
            type="button"
            className="session-timeline__overview"
            data-control="overview"
            aria-pressed={overview}
            title={overview ? "返回可滚动视图" : "适配全部请求"}
            onClick={() => setOverview((value) => !value)}
          >
            总览
          </button>
        </div>
      </header>

      {error ? (
        <div className="session-timeline__error" role="alert">
          <Icon name="alert" size={14} />
          <span>{error}</span>
          <button type="button" className="session-timeline__retry" onClick={onRetry}>
            重试
          </button>
        </div>
      ) : null}
      {loading ? (
        <div className="session-timeline__refresh" role="status">
          <span className="session-timeline__spinner" aria-hidden="true" />
          正在刷新…
        </div>
      ) : null}

      <div className="session-timeline__legend" aria-label="Token 图例">
        {BUCKET_META.map((meta) => (
          <span className="session-timeline__legend-item" key={meta.key}>
            <i
              className="session-timeline__legend-swatch"
              style={{ "--legend-color": meta.color } as CSSProperties}
              aria-hidden="true"
            />
            {meta.label}
          </span>
        ))}
        <span className="session-timeline__legend-note">
          {mode === "delta" ? "负值在零线下方" : "Input 不含缓存"}
        </span>
      </div>
      <p className="session-timeline__hint">
        点击柱固定详情；使用 ← → / Home / End 选择请求。
      </p>

      <div className="session-timeline__chart-row timeline-chart">
        <div className="session-timeline__axis" aria-hidden="true">
          {mode === "total" ? (
            <>
              <span style={{ top: 20 }}>{formatCompactTokens(maxTotal)}</span>
              <span style={{ top: 86 }}>{formatCompactTokens(maxTotal / 2)}</span>
              <span style={{ top: 152 }}>0</span>
            </>
          ) : (
            <>
              <span style={{ top: 26 }}>+{formatCompactTokens(maxPositive)}</span>
              <span style={{ top: 116 }}>0</span>
              <span style={{ top: 146 }}>−{formatCompactTokens(maxNegative)}</span>
            </>
          )}
        </div>
        <div className="session-timeline__scroll">
          <div
            className={`session-timeline__plot${overview ? " is-overview" : ""}${
              mode === "delta" ? " is-delta" : ""
            }`}
            data-granularity={granularity}
            data-mode={mode}
            data-overview={overview}
          >
            <div className="session-timeline__grid" aria-hidden="true">
              <i className="session-timeline__grid-line is-top" />
              <i className="session-timeline__grid-line is-middle" />
              <i
                className="session-timeline__grid-line is-zero"
              />
            </div>
            <div className="session-timeline__bars">
              {rows.map((row, index) => {
                const positive = row.delta.filter((part) => part.value > 0);
                const negative = row.delta.filter((part) => part.value < 0);
                const visibleEvents = row.events.slice(0, 2);
                const eventTitle = row.events.map((event) => event.label).join(" · ");
                return (
                  <div
                    className="session-timeline__bar-slot timeline-column"
                    key={row.request.id}
                  >
                    <button
                      type="button"
                      ref={(element) => {
                        barRefs.current[index] = element;
                      }}
                      className={`session-timeline__bar${
                        selectedId === row.request.id ? " is-selected" : ""
                      }`}
                      data-testid="timeline-bar"
                      data-timeline-bar="true"
                      data-request-id={row.request.id}
                      data-request-count={row.request.requestCount}
                      data-net={sumBuckets(row.delta)}
                      aria-label={barLabel(row, index, mode)}
                      aria-pressed={selectedId === row.request.id}
                      tabIndex={index === activeFocusIndex ? 0 : -1}
                      title={eventTitle || row.request.label}
                      onClick={() => selectBar(index)}
                      onFocus={() => setFocusIndex(index)}
                      onKeyDown={(event) => handleBarKeyDown(event, index)}
                    >
                      {visibleEvents.map((event) => (
                        <span
                          className="session-timeline__flag"
                          data-event-kind={event.kind}
                          key={event.id}
                          title={event.label}
                          role="img"
                          aria-label={event.label}
                        >
                          {EVENT_GLYPHS[event.kind]}
                        </span>
                      ))}
                      {row.events.length > visibleEvents.length ? (
                        <span
                          className="session-timeline__flag is-more"
                          title={eventTitle}
                          role="img"
                          aria-label={`另有 ${row.events.length - visibleEvents.length} 个事件`}
                        >
                          +{row.events.length - visibleEvents.length}
                        </span>
                      ) : null}
                      {mode === "total" ? (
                        <span className="session-timeline__stack" aria-hidden="true">
                          {row.buckets
                            .filter((part) => part.value > 0)
                            .map((part) => {
                              const meta = BUCKET_META.find(
                                (candidate) => candidate.key === part.key,
                              );
                              return (
                                <span
                                  className="session-timeline__segment"
                                  data-bucket={part.key}
                                  data-value={part.value}
                                  key={part.key}
                                  style={
                                    {
                                      height: `${(part.value / maxTotal) * 100}%`,
                                      "--bucket-color": meta?.color ?? "var(--accent)",
                                    } as CSSProperties
                                  }
                                />
                              );
                            })}
                        </span>
                      ) : (
                        <>
                          <span className="session-timeline__delta-up" aria-hidden="true">
                            {positive.map((part) => {
                              const meta = BUCKET_META.find(
                                (candidate) => candidate.key === part.key,
                              );
                              return (
                                <span
                                  className="session-timeline__segment"
                                  data-bucket={part.key}
                                  data-value={part.value}
                                  data-sign="positive"
                                  key={part.key}
                                  style={
                                    {
                                      height: `${(part.value / maxPositive) * 100}%`,
                                      "--bucket-color": meta?.color ?? "var(--accent)",
                                    } as CSSProperties
                                  }
                                />
                              );
                            })}
                          </span>
                          <span className="session-timeline__delta-down" aria-hidden="true">
                            {negative.map((part) => {
                              const meta = BUCKET_META.find(
                                (candidate) => candidate.key === part.key,
                              );
                              return (
                                <span
                                  className="session-timeline__segment"
                                  data-bucket={part.key}
                                  data-value={part.value}
                                  data-sign="negative"
                                  key={part.key}
                                  style={
                                    {
                                      height: `${(Math.abs(part.value) / maxNegative) * 100}%`,
                                      "--bucket-color": meta?.color ?? "var(--accent)",
                                    } as CSSProperties
                                  }
                                />
                              );
                            })}
                          </span>
                          {index === 0 ? (
                            <span className="session-timeline__baseline">基准</span>
                          ) : null}
                        </>
                      )}
                    </button>
                    <span className="session-timeline__bar-label" aria-hidden="true">
                      {shortLabel(row.request.label)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {selectedRow ? (
        <section
          className="session-timeline__details timeline-detail"
          data-testid="timeline-details"
          aria-label="请求详情"
        >
          <header className="session-timeline__details-head">
            <strong>{selectedRow.request.label}</strong>
            <time dateTime={new Date(selectedRow.request.at).toISOString()}>
              {requestTime(selectedRow.request.at)}
            </time>
            {selectedRow.request.requestCount > 1 ? (
              <span className="session-timeline__count">
                {selectedRow.request.requestCount} 次请求
              </span>
            ) : null}
            {selectedRelativeTime ? (
              <span className="session-timeline__relative-time">
                {selectedRelativeTime}
              </span>
            ) : null}
          </header>
          <dl className="session-timeline__metrics">
            <div>
              <dt>输入</dt>
              <dd data-metric="input">{exactTokens(selectedRow.request.input)}</dd>
            </div>
            <div>
              <dt>输出</dt>
              <dd data-metric="output">{exactTokens(selectedRow.request.output)}</dd>
            </div>
            <div>
              <dt>推理</dt>
              <dd data-metric="reasoning">{exactTokens(selectedRow.request.reasoning)}</dd>
            </div>
            <div>
              <dt>缓存读取</dt>
              <dd data-metric="cacheRead">{exactTokens(selectedRow.request.cacheRead)}</dd>
            </div>
            <div>
              <dt>缓存写入</dt>
              <dd data-metric="cacheWrite">{exactTokens(selectedRow.request.cacheWrite)}</dd>
            </div>
            <div>
              <dt>总计</dt>
              <dd data-metric="total">{exactTokens(selectedRow.request.total)}</dd>
            </div>
          </dl>
          {mode === "delta" ? (
            <div className="session-timeline__delta-details">
              <div className="session-timeline__delta-head">
                <span>相邻变化</span>
                <strong
                  className={
                    selectedNet > 0 ? "is-positive" : selectedNet < 0 ? " is-negative" : ""
                  }
                >
                  {signedExactTokens(selectedNet)}
                </strong>
              </div>
              {selectedIndex === 0 ? (
                <p>首个请求作为基准，无相邻变化。</p>
              ) : (
                <dl className="session-timeline__metrics session-timeline__metrics--delta">
                  {selectedRow.delta.map((part) => {
                    const meta = BUCKET_META.find((candidate) => candidate.key === part.key);
                    return (
                      <div key={part.key}>
                        <dt>{meta?.label ?? part.key}</dt>
                        <dd data-delta-bucket={part.key}>
                          {signedExactTokens(part.value)}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              )}
            </div>
          ) : null}
          <p className="session-timeline__summary" title={selectedRow.request.summary}>
            <span>消息 / 工具摘要</span>
            {selectedRow.request.summary || "暂无摘要"}
          </p>
        </section>
      ) : null}

      <footer className="session-timeline__footer">
        <span>
          基于 {insights.messageCount} 条持久消息 · {requests?.length ?? 0} 次模型请求
        </span>
        {insights.truncated ? <span>消息窗口已截断</span> : null}
      </footer>
    </section>
  );
}
