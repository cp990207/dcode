import { useEffect, useRef, useState } from "react";
import type { BackgroundWorkSummary } from "@zcode/shared/zcode-protocol-v4";
import { localTtftNow } from "@zcode/shared/zcode-protocol-v4";
import type { Row } from "../zcode/rows";
import type { ServerClockView } from "../zcode/rows";
import { summarizeToolRun } from "../zcode/turns";
import {
  toolArgsText,
  toolEmptyMessage,
  toolResultText,
  toolSummary,
} from "../zcode/toolDisplay";
import {
  backgroundWorkElapsedMs,
  classifyToolStage,
  findToolBackgroundWork,
  formatToolBytes,
  toolActivity,
  type ToolStage,
  type ToolTiming,
} from "../zcode/toolActivity";
import { CopyButton } from "../components/CopyButton";
import { Icon, type IconName } from "../components/Icon";
import { formatDuration } from "../lib/format";
import { DiffView } from "./DiffView";
import { BackgroundBashTasks } from "./BackgroundBashTasks";
import type { ReadBackgroundBashOutput } from "./useBackgroundBashOutput";
import { useRowToolTiming, useToolTiming } from "./useToolTiming";
import { AnimatedDisclosure } from "./AnimatedDisclosure";

export type ToolControl = {
  action: "expand" | "collapse";
  nonce: number;
  targetIds: number[];
};

export interface ToolActions {
  onStop?: () => Promise<void> | void;
  onCancelBackground?: (workId: string) => Promise<void>;
  onReadBackgroundOutput?: ReadBackgroundBashOutput;
  connected?: boolean;
}

function toolIcon(name: string): IconName {
  const value = name.toLowerCase();
  if (/(read|inspect)/.test(value)) return "eye";
  if (/(write|edit|patch)/.test(value)) return "edit";
  if (/(bash|pwsh|powershell|shell|terminal)/.test(value)) return "terminal";
  if (/(search|grep|glob|fetch)/.test(value)) return "search";
  if (/(mcp|plugin)/.test(value)) return "plug";
  if (/(file|directory|workspace)/.test(value)) return "file";
  return "tool";
}

function toolGroupTone(
  summary: ReturnType<typeof summarizeToolRun>,
  backgroundWorks: readonly BackgroundWorkSummary[],
  active: boolean,
): "running" | "error" | "pending" | "cancelled" | "success" | "unknown" {
  if (summary.failed > 0 || backgroundWorks.some((work) => work.kind === "bash" && work.status === "failed")) {
    return "error";
  }
  if (active) return "running";
  if (summary.input > 0 || summary.queued > 0 || summary.approval > 0) return "pending";
  if (
    summary.cancelled > 0 ||
    backgroundWorks.some((work) => work.kind === "bash" && work.status === "cancelled")
  ) {
    return "cancelled";
  }
  if (summary.succeeded === summary.total && summary.total > 0) return "success";
  return "unknown";
}

function finite(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function initialActivityAt(row: Row, timing: ToolTiming): number {
  if (timing.aligned) {
    const progressAt = finite(row.progress?.updatedAt);
    if (progressAt !== undefined) return progressAt;
  }
  if (row.outputPreview?.text || row.outputPreview?.fullText) return timing.now;
  if (timing.aligned) {
    const startedAt = finite(row.startedAt);
    if (startedAt !== undefined) return startedAt;
    const createdAt = finite(row.createdAt);
    if (createdAt !== undefined) return createdAt;
  }
  return timing.observedAt;
}

export function ToolGroup({
  rows,
  open,
  onToggle,
  backgroundWorks = [],
  serverClock,
  fixedNow,
  actions = {},
}: {
  rows: Row[];
  open: boolean;
  onToggle: () => void;
  backgroundWorks?: readonly BackgroundWorkSummary[];
  serverClock?: ServerClockView;
  fixedNow?: number;
  actions?: ToolActions;
}) {
  const summary = summarizeToolRun(rows);
  const groupBackgroundWorks = backgroundWorks.filter((work) =>
    rows.some((row) => findToolBackgroundWork(row, [work]) !== undefined),
  );
  const bashWorks = groupBackgroundWorks.filter((work) => work.kind === "bash");
  const backgroundActive = bashWorks.some(
    (work) => work.status === "running" || work.status === "resultPending",
  );
  const active = summary.active > 0 || backgroundActive;
  const timing = useToolTiming(active, serverClock, fixedNow);
  const connected = actions.connected !== false;
  const tone = toolGroupTone(summary, bashWorks, active);
  const names = Array.from(
    new Set(rows.map((row) => row.toolName).filter((name): name is string => Boolean(name))),
  );
  const visibleNames = names.slice(0, 3);
  const remainingNames = names.length - visibleNames.length;
  const activities = rows.map((row) =>
    toolActivity(row, timing, findToolBackgroundWork(row, groupBackgroundWorks)),
  );
  const stageCounts = activities.reduce(
    (counts, item) => {
      counts[item.stage] = (counts[item.stage] ?? 0) + 1;
      return counts;
    },
    {} as Partial<Record<ToolStage, number>>,
  );
  const executingActivities = activities.filter((item) =>
    ["running", "starting", "backgroundRunning", "backgroundResult"].includes(item.stage),
  );
  // 多并发时计数已经由状态摘要表达，折叠摘要不再只取第一个任务冒充“当前”。
  const currentActivity =
    executingActivities.length > 1
      ? undefined
      : (executingActivities[0] ?? activities.find((item) => item.active));
  const currentRow = currentActivity
    ? rows[activities.indexOf(currentActivity)]
    : undefined;
  const currentBackground = bashWorks.find(
    (work) => work.status === "running" || work.status === "resultPending",
  );
  const currentSummary = currentRow ? toolSummary(currentRow, 120) : currentBackground?.title ?? "";
  const current =
    executingActivities.length > 1
      ? ""
      : currentRow
        ? `${currentRow.toolName ?? "tool"}${currentSummary ? ` · ${currentSummary}` : ""}`
        : (currentBackground?.title ?? "");
  const longestActiveMs = timing.aligned
    ? Math.max(
        0,
        ...activities.filter((item) => item.active).map((item) => item.elapsedMs ?? 0),
        ...bashWorks
          .filter((work) => work.status === "running" || work.status === "resultPending")
          .map((work) => backgroundWorkElapsedMs(work, timing) ?? 0),
      )
    : 0;
  const statusParts = [
    (stageCounts.starting ?? 0) > 0 ? { text: `${stageCounts.starting} 正在启动`, tone: "running" } : null,
    (stageCounts.running ?? 0) > 0 ? { text: `${stageCounts.running} 执行中`, tone: "running" } : null,
    (stageCounts.backgroundRunning ?? 0) > 0
      ? { text: `${stageCounts.backgroundRunning} 后台运行`, tone: "running" }
      : null,
    (stageCounts.resultPending ?? 0) > 0
      ? { text: `${stageCounts.resultPending} 等待结果`, tone: "running" }
      : null,
    (stageCounts.backgroundResult ?? 0) > 0
      ? { text: `${stageCounts.backgroundResult} 后台结果待接收`, tone: "running" }
      : null,
    (stageCounts.approval ?? 0) > 0 ? { text: `${stageCounts.approval} 待审批`, tone: "pending" } : null,
    (stageCounts.queued ?? 0) > 0 ? { text: `${stageCounts.queued} 等待开始`, tone: "pending" } : null,
    (stageCounts.input ?? 0) > 0 ? { text: `${stageCounts.input} 输入中`, tone: "pending" } : null,
    (stageCounts.unknown ?? 0) > 0 ? { text: `${stageCounts.unknown} 状态未知`, tone: "unknown" } : null,
    (stageCounts.error ?? 0) > 0
      ? { text: `${stageCounts.error} 失败`, tone: "error" }
      : null,
    (stageCounts.cancelled ?? 0) > 0
      ? { text: `${stageCounts.cancelled} 已取消`, tone: "cancelled" }
      : null,
  ].filter((part): part is { text: string; tone: string } => Boolean(part));
  if (statusParts.length === 0) {
    if ((stageCounts.backgroundUnknown ?? 0) > 0) statusParts.push({ text: "已转后台", tone: "unknown" });
    else if ((stageCounts.success ?? 0) === summary.total && summary.total > 0) {
      statusParts.push({ text: "全部成功", tone: "success" });
    } else if ((stageCounts.error ?? 0) > 0) {
      statusParts.push({ text: "已返回，有失败", tone: "error" });
    } else if ((stageCounts.cancelled ?? 0) > 0) {
      statusParts.push({ text: "已返回，有取消", tone: "cancelled" });
    } else if (summary.returned === summary.total) {
      statusParts.push({ text: "已返回", tone: "unknown" });
    } else {
      statusParts.push({ text: "状态待确认", tone: "unknown" });
    }
  }
  const statusText = statusParts.map((part) => part.text).join(" · ");
  const returnedLabel = `${summary.returned}/${summary.total} 已返回`;
  const elapsedLabel = active && longestActiveMs > 0 ? ` · 最长 ${formatDuration(longestActiveMs)}` : "";

  return (
    <div
      className={`tool-group${open ? " is-open" : ""}`}
      data-state={tone}
      data-active={active ? "true" : undefined}
      aria-busy={active || undefined}
    >
      <button
        type="button"
        className="tool-group-head"
        aria-expanded={open}
        aria-label={`${open ? "收起" : "展开"}工具调用（${summary.total} 个，${returnedLabel}，${statusText}${elapsedLabel}${
          !open && current ? `，当前 ${current}` : ""
        }）`}
        title="仅展开或收起工具调用，不影响消息与结论"
        onClick={onToggle}
      >
        <span className="tool-group-caret">
          <Icon name={open ? "chevron-down" : "chevron-right"} size={12} />
        </span>
        <span className="tool-group-title">{summary.total} 个工具调用</span>
        {!open && current ? (
          <span className="tool-group-current" title={current}>
            {current}
          </span>
        ) : visibleNames.length > 0 ? (
          <span className="tool-group-names">
            {visibleNames.join(" · ")}
            {remainingNames > 0 ? ` +${remainingNames}` : ""}
          </span>
        ) : null}
        <span className="tool-group-spacer" />
        <span className="tool-group-progress">{returnedLabel}</span>
        {statusParts.map((part) => (
          <span key={part.text} className={`tool-group-status is-${part.tone}`}>
            {part.text}
          </span>
        ))}
        {active && longestActiveMs > 0 ? (
          <span className="tool-group-elapsed">最长 {formatDuration(longestActiveMs)}</span>
        ) : null}
      </button>
      <span className="sr-only" role="status">
        {statusText}，{returnedLabel}
      </span>
      <AnimatedDisclosure open={open}>
        <div className="tool-group-body">
          {rows.map((row) => (
            <ToolCard
              key={`${row.kind}-${row.rowId}`}
              row={row}
              backgroundWorks={groupBackgroundWorks}
              timing={timing}
              serverClock={serverClock}
              fixedNow={fixedNow}
              actions={actions}
            />
          ))}
          <BackgroundBashTasks
            works={groupBackgroundWorks}
            timing={timing}
            connected={connected}
            onReadOutput={actions.onReadBackgroundOutput}
            onCancel={actions.onCancelBackground}
          />
        </div>
      </AnimatedDisclosure>
    </div>
  );
}

export function ToolCard({
  row,
  backgroundWorks = [],
  timing: providedTiming,
  serverClock,
  fixedNow,
  actions = {},
}: {
  row: Row;
  backgroundWorks?: readonly BackgroundWorkSummary[];
  timing?: ToolTiming;
  serverClock?: ServerClockView;
  fixedNow?: number;
  actions?: ToolActions;
}) {
  const work = findToolBackgroundWork(row, backgroundWorks);
  const preliminaryStage = classifyToolStage(row, work);
  const preliminaryActive = [
    "input",
    "queued",
    "approval",
    "starting",
    "running",
    "resultPending",
    "backgroundRunning",
    "backgroundResult",
  ].includes(preliminaryStage);
  const ownTiming = useToolTiming(
    providedTiming ? false : preliminaryActive,
    serverClock,
    fixedNow,
  );
  const baseTiming = providedTiming ?? ownTiming;
  const timing = useRowToolTiming(
    preliminaryActive,
    baseTiming,
    `${row.rowId}:${baseTiming.domainKey ?? (baseTiming.aligned ? "aligned" : "local")}`,
  );
  const [lastActivityAt, setLastActivityAt] = useState(() => initialActivityAt(row, timing));
  const [open, setOpen] = useState(() => classifyToolStage(row, work) === "error");
  const [stopping, setStopping] = useState(false);
  const [stopError, setStopError] = useState<string>();
  const [completedPulse, setCompletedPulse] = useState(false);
  const connected = actions.connected !== false;
  const activity = toolActivity(row, timing, work, lastActivityAt);
  const previousPhase = useRef(activity.phase);
  const name = row.toolName ?? "tool";
  const summary = toolSummary(row);
  const fullSummary = toolSummary(row, 2_000);
  const args = toolArgsText(row);
  const result = toolResultText(row);
  const diff = row.output?.display?.kind === "file_diff" ? row.output.display : undefined;
  const stateLabel = activity.label;
  const elapsedLabel = activity.active
    ? `${!timing.aligned ? "已观察" : ["input", "queued", "approval", "resultPending", "backgroundResult"].includes(activity.stage) ? "已等待" : "已运行"} ${formatDuration(activity.elapsedMs ?? 0)}`
    : activity.durationMs !== undefined
      ? `耗时 ${formatDuration(activity.durationMs)}`
      : undefined;
  const canStop = Boolean(
    connected &&
      activity.active &&
      !activity.stage.startsWith("background") &&
      actions.onStop,
  );
  const stopLabel = "停止本轮";

  useEffect(() => {
    if (activity.phase === "error") setOpen(true);
  }, [activity.phase]);

  useEffect(() => {
    const previous = previousPhase.current;
    previousPhase.current = activity.phase;
    if (activity.phase !== "success" || previous === "success" || previous === "error") return;
    setCompletedPulse(true);
    const timer = window.setTimeout(() => setCompletedPulse(false), 600);
    return () => window.clearTimeout(timer);
  }, [activity.phase]);

  useEffect(() => {
    const offset = serverClock?.offsetMs ?? 0;
    setLastActivityAt(
      fixedNow !== undefined
        ? fixedNow
        : timing.aligned
          ? localTtftNow() + offset
          : localTtftNow(),
    );
  }, [fixedNow, row, serverClock?.offsetMs, timing.aligned, timing.observedAt]);

  const requestStop = () => {
    if (!canStop || stopping) return;
    setStopping(true);
    setStopError(undefined);
    const operation = actions.onStop?.();
    void Promise.resolve(operation)
      .catch((cause: unknown) => {
        setStopError(cause instanceof Error ? cause.message : String(cause));
      })
      .finally(() => setStopping(false));
  };

  return (
    <article
      className={`tool-card is-${activity.phase}`}
      data-status={row.status}
      data-stage={activity.stage}
      data-stale={activity.staleLevel}
      data-connected={connected ? "true" : "false"}
      data-completed={completedPulse ? "true" : undefined}
      data-phase={activity.phase}
      data-active={activity.active ? "true" : undefined}
      aria-label={`工具调用 ${name}`}
      aria-busy={activity.active || undefined}
    >
      <button
        className="tool-head"
        type="button"
        aria-expanded={open}
        aria-label={`${open ? "收起" : "展开"}工具调用 ${name}${
          fullSummary ? `：${fullSummary}` : ""
        }，${stateLabel}${elapsedLabel ? `，${elapsedLabel}` : ""}`}
        title={fullSummary || undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="tool-icon" data-tone={activity.phase}>
          <Icon name={toolIcon(name)} size={13} />
        </span>
        <span className="tool-name" title={name}>
          {name}
        </span>
        <span className="tool-args" title={fullSummary || undefined}>
          {summary || (activity.active ? "处理中…" : "")}
        </span>
        <span className={`tool-state ${activity.phase}`}>{stateLabel}</span>
        {elapsedLabel ? <span className="tool-duration">{elapsedLabel}</span> : null}
        <span className="tool-chevron">
          <Icon name={open ? "chevron-down" : "chevron-right"} size={12} />
        </span>
      </button>
      <span className="sr-only" role="status">
        {stateLabel}
      </span>
      {activity.active ? (
        <div
          className="tool-live-strip"
          data-stage={activity.stage}
          data-stale={activity.staleLevel}
          aria-live="off"
        >
          <span className="tool-live-dot" aria-hidden="true" />
          <span className="tool-live-detail">
            {connected ? activity.detail : "连接已断开，暂时无法确认最新状态"}
          </span>
          <span className="tool-live-timing">
            {elapsedLabel}
            {activity.timeout ? ` · ${activity.timeout.label}` : ""}
          </span>
          {activity.latestOutputLine ? (
            <span className="tool-live-output" title={activity.latestOutputLine}>
              {activity.latestOutputLine}
            </span>
          ) : null}
          {activity.progress?.fraction !== undefined ? (
            <span
              className="tool-progress"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(activity.progress.fraction * 100)}
              aria-label={`${name} 进度`}
            >
              <span style={{ width: `${Math.round(activity.progress.fraction * 100)}%` }} />
            </span>
          ) : activity.progress?.message ? (
            <span className="tool-progress-message">{activity.progress.message}</span>
          ) : null}
          {canStop ? (
            <button
              type="button"
              className="tool-live-stop"
              disabled={stopping}
              onClick={requestStop}
            >
              {stopping ? "停止中…" : stopLabel}
            </button>
          ) : null}
        </div>
      ) : null}
      <AnimatedDisclosure open={open}>
        <div className="tool-body">
          <div className="tool-io">
            {activity.active || activity.stage === "backgroundUnknown" || stopError ? (
              <section className="tool-io-section tool-status-detail">
                <div className="tool-io-head">
                  <span>运行状态</span>
                </div>
                <div className="tool-status-grid">
                  <span>阶段</span>
                  <strong>{stateLabel}</strong>
                  <span>时间</span>
                  <strong>{elapsedLabel ?? "未上报"}</strong>
                  {activity.timeout ? (
                    <>
                      <span>时限</span>
                      <strong>{activity.timeout.label}</strong>
                    </>
                  ) : null}
                </div>
                <p>{connected ? activity.detail : "连接已断开，恢复后以最新会话投影为准。"}</p>
                {activity.timeout ? <p className="tool-status-note">{activity.timeout.note}</p> : null}
                {!timing.aligned && activity.active ? (
                  <p className="tool-status-note">服务端时钟未校准，当前显示页面观察时长。</p>
                ) : null}
                {stopError ? <p className="tool-status-error" role="alert">{stopError}</p> : null}
              </section>
            ) : null}
            <section className="tool-io-section">
              <div className="tool-io-head">
                <span>输入</span>
                <CopyButton text={args} title="复制工具参数" className="tool-copy" />
              </div>
              <pre className="tool-args-body">{args}</pre>
            </section>
            {activity.active && activity.outputPreview ? (
              <section className="tool-io-section tool-preview-section">
                <div className="tool-io-head">
                  <span>实时输出（尾部）</span>
                  <CopyButton
                    text={activity.outputPreview.text}
                    title="复制实时输出预览"
                    className="tool-copy"
                  />
                </div>
                <div className="tool-preview-meta">
                  <span>{formatToolBytes(activity.outputPreview.totalBytes)}</span>
                  <span>
                    {activity.outputPreview.totalLines} 行
                    {activity.outputPreview.linesEstimated ? "（估算）" : ""}
                  </span>
                </div>
                <pre className="tool-result tool-output-preview">
                  {activity.outputPreview.text || "暂无输出"}
                </pre>
                <p className="tool-status-note">仅显示有界尾部；完整结果以工具最终返回为准。</p>
              </section>
            ) : null}
            {diff ? (
              <section className="tool-io-section tool-diff-section">
                <div className="tool-io-head">
                  <span>变更</span>
                </div>
                <DiffView display={diff} />
              </section>
            ) : null}
            {result && (!diff || activity.phase === "error") ? (
              <section className="tool-io-section">
                <div className="tool-io-head">
                  <span>{activity.stage.startsWith("background") ? "前台返回" : "结果"}</span>
                  <CopyButton text={result} title="复制工具结果" className="tool-copy" />
                </div>
                <pre className={`tool-result${activity.phase === "error" ? " is-error" : ""}`}>{result}</pre>
              </section>
            ) : null}
            {!diff && !result && !activity.outputPreview ? (
              <section className="tool-io-section">
                <div className="tool-io-head">
                  <span>状态</span>
                </div>
                <div className="tool-empty">
                  {activity.active ? activity.detail : toolEmptyMessage(row.status)}
                </div>
              </section>
            ) : null}
          </div>
        </div>
      </AnimatedDisclosure>
    </article>
  );
}
