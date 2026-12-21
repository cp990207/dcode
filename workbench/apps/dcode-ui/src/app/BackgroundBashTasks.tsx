import { useEffect, useRef, useState } from "react";
import type { BackgroundWorkSummary } from "@zcode/shared/zcode-protocol-v4";
import type { ServerClockView } from "../zcode/rows";
import { Icon } from "../components/Icon";
import { formatDuration } from "../lib/format";
import {
  backgroundWorkElapsedMs,
  type ToolTiming,
} from "../zcode/toolActivity";
import {
  useBackgroundBashOutput,
  type ReadBackgroundBashOutput,
} from "./useBackgroundBashOutput";
import { useRowToolTiming, useToolTiming } from "./useToolTiming";

const unsupportedRead: ReadBackgroundBashOutput = async (workId) => ({
  kind: "unsupported",
  workId,
});

function statusLabel(status: BackgroundWorkSummary["status"]): string {
  switch (status) {
    case "running":
      return "后台运行中";
    case "resultPending":
      return "结果待接收";
    case "failed":
      return "后台失败";
    case "cancelled":
      return "后台已取消";
  }
}

function StopBackgroundButton({
  work,
  connected,
  onCancel,
}: {
  work: BackgroundWorkSummary;
  connected: boolean;
  onCancel?: (workId: string) => Promise<void>;
}) {
  const [armed, setArmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [requested, setRequested] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (work.status !== "running") {
      setArmed(false);
      setPending(false);
      setRequested(false);
    }
  }, [work.status]);

  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(timer);
  }, [armed]);

  if (!onCancel || work.cancellable === false || work.status !== "running") return null;
  const label = pending
    ? "停止中…"
    : requested
      ? "已请求停止"
      : armed
        ? "确认停止"
        : "停止";
  return (
    <span className="tool-background-stop">
      <button
        type="button"
        className="tool-live-stop"
        data-armed={armed ? "true" : undefined}
        disabled={!connected || pending || requested}
        aria-label={`${label}后台任务：${work.title}`}
        onClick={() => {
          if (!connected || pending || requested) return;
          if (!armed) {
            setArmed(true);
            return;
          }
          setPending(true);
          setError(undefined);
          void onCancel(work.workId)
            .then(() => setRequested(true))
            .catch((cause: unknown) => {
              setError(cause instanceof Error ? cause.message : String(cause));
            })
            .finally(() => {
              setPending(false);
              setArmed(false);
            });
        }}
      >
        {label}
      </button>
      {error ? (
        <span className="tool-background-error" role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}

function BackgroundOutput({
  work,
  connected,
  read,
}: {
  work: BackgroundWorkSummary;
  connected: boolean;
  read?: ReadBackgroundBashOutput;
}) {
  const { latest, error, retry } = useBackgroundBashOutput(
    work.workId,
    connected,
    read ?? unsupportedRead,
  );
  const scrollRef = useRef<HTMLPreElement>(null);
  const [following, setFollowing] = useState(true);

  useEffect(() => {
    if (following && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [following, latest?.output]);

  return (
    <div className="tool-background-output">
      {error ? (
        <div className="tool-background-error" role="alert">
          <span>{error}</span>
          <button type="button" className="tool-live-stop" onClick={retry}>
            重试
          </button>
        </div>
      ) : null}
      {latest ? (
        <div className="tool-background-output-meta">
          <span>{statusLabel(work.status)}</span>
          {latest.truncated ? <span>仅显示有界尾部</span> : null}
        </div>
      ) : null}
      <pre
        ref={scrollRef}
        className="tool-background-output-text"
        tabIndex={0}
        onScroll={(event) => {
          const element = event.currentTarget;
          setFollowing(element.scrollHeight - element.scrollTop - element.clientHeight <= 8);
        }}
      >
        {latest?.output || work.resultSummary || (latest ? "暂无输出" : "正在读取后台输出…")}
      </pre>
      {!following ? (
        <button
          type="button"
          className="tool-live-stop"
          onClick={() => setFollowing(true)}
        >
          回到底部
        </button>
      ) : null}
    </div>
  );
}

function BackgroundTaskRow({
  work,
  timing,
  connected,
  onReadOutput,
  onCancel,
}: {
  work: BackgroundWorkSummary;
  timing: ToolTiming;
  connected: boolean;
  onReadOutput?: ReadBackgroundBashOutput;
  onCancel?: (workId: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const active = work.status === "running" || work.status === "resultPending";
  const rowTiming = useRowToolTiming(
    active,
    timing,
    `${work.workId}:${timing.domainKey ?? (timing.aligned ? "aligned" : "local")}`,
  );
  const elapsedMs = backgroundWorkElapsedMs(work, rowTiming);
  return (
    <li
      className="tool-background-task"
      data-work-id={work.workId}
      data-work-status={work.status}
      data-active={active ? "true" : undefined}
    >
      <div className="tool-background-row">
        <button
          type="button"
          className="tool-background-head"
          aria-expanded={open}
          aria-label={`${open ? "收起" : "展开"}后台任务 ${work.title}，${statusLabel(work.status)}`}
          onClick={() => setOpen((value) => !value)}
        >
          <span className="tool-background-icon" aria-hidden="true">
            <Icon name="terminal" size={13} />
          </span>
          <span className="tool-background-title" title={work.title}>
            {work.title}
          </span>
          <span className={`tool-background-status is-${work.status}`}>
            {statusLabel(work.status)}
          </span>
          {elapsedMs !== undefined ? (
            <span className="tool-background-time">
              {active ? (work.status === "resultPending" ? "已等待 " : "已运行 ") : "耗时 "}
              {formatDuration(elapsedMs)}
            </span>
          ) : null}
          <span className="tool-chevron" aria-hidden="true">
            <Icon name={open ? "chevron-down" : "chevron-right"} size={12} />
          </span>
        </button>
        <StopBackgroundButton work={work} connected={connected} onCancel={onCancel} />
      </div>
      {open ? (
        <BackgroundOutput
          key={`${work.workId}:${work.status}`}
          work={work}
          connected={connected}
          read={onReadOutput}
        />
      ) : null}
    </li>
  );
}

/** Authoritative background Bash work, kept separate from foreground tool rows. */
export function BackgroundBashTasks({
  works,
  timing,
  connected,
  title = "后台 Bash",
  onReadOutput,
  onCancel,
}: {
  works: readonly BackgroundWorkSummary[];
  timing: ToolTiming;
  connected: boolean;
  title?: string;
  onReadOutput?: ReadBackgroundBashOutput;
  onCancel?: (workId: string) => Promise<void>;
}) {
  const bashWorks = works.filter((work) => work.kind === "bash");
  if (bashWorks.length === 0) return null;
  return (
    <section className="tool-background-tasks" aria-label="后台 Bash 任务">
      <div className="tool-background-title-row">
        <span>{title}</span>
        <span>{bashWorks.length} 项</span>
      </div>
      <ul>
        {bashWorks.map((work) => (
          <BackgroundTaskRow
            key={work.workId}
            work={work}
            timing={timing}
            connected={connected}
            onReadOutput={onReadOutput}
            onCancel={onCancel}
          />
        ))}
      </ul>
    </section>
  );
}

/** Clock-owned wrapper for snapshots whose originating tool row is not loaded. */
export function StandaloneBackgroundBashTasks({
  works,
  serverClock,
  fixedNow,
  connected,
  onReadOutput,
  onCancel,
}: {
  works: readonly BackgroundWorkSummary[];
  serverClock?: ServerClockView;
  fixedNow?: number;
  connected: boolean;
  onReadOutput?: ReadBackgroundBashOutput;
  onCancel?: (workId: string) => Promise<void>;
}) {
  const active = works.some(
    (work) => work.kind === "bash" && (work.status === "running" || work.status === "resultPending"),
  );
  const timing = useToolTiming(active, serverClock, fixedNow);
  return (
    <BackgroundBashTasks
      works={works}
      timing={timing}
      connected={connected}
      title="会话后台 Bash"
      onReadOutput={onReadOutput}
      onCancel={onCancel}
    />
  );
}
