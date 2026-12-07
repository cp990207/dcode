import { useEffect, useState } from "react";
import type { Row } from "../zcode/rows";
import { summarizeToolRun } from "../zcode/turns";
import {
  toolArgsText,
  toolDurationMs,
  toolEmptyMessage,
  toolPhase,
  toolResultText,
  toolStatusLabel,
  toolSummary,
} from "../zcode/toolDisplay";
import { CopyButton } from "../components/CopyButton";
import { Icon, type IconName } from "../components/Icon";
import { formatDuration } from "../lib/format";
import { DiffView } from "./DiffView";

export type ToolControl = {
  action: "expand" | "collapse";
  nonce: number;
  targetIds: number[];
};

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
): "running" | "error" | "pending" | "cancelled" | "success" {
  if (summary.running > 0) return "running";
  if (summary.failed > 0) return "error";
  if (summary.pending > 0) return "pending";
  if (summary.cancelled > 0) return "cancelled";
  return "success";
}

export function ToolGroup({
  rows,
  open,
  onToggle,
}: {
  rows: Row[];
  open: boolean;
  onToggle: () => void;
}) {
  const summary = summarizeToolRun(rows);
  const tone = toolGroupTone(summary);
  const names = Array.from(
    new Set(rows.map((row) => row.toolName).filter((name): name is string => Boolean(name))),
  );
  const visibleNames = names.slice(0, 3);
  const remainingNames = names.length - visibleNames.length;
  const active =
    rows.find((row) => toolPhase(row.status) === "running") ??
    rows.find((row) => toolPhase(row.status) === "pending") ??
    rows.at(-1);
  const activeSummary = active ? toolSummary(active, 120) : "";
  const current = active
    ? `${active.toolName ?? "tool"}${activeSummary ? ` · ${activeSummary}` : ""}`
    : "";
  const settled = summary.succeeded + summary.failed + summary.cancelled;
  const statusText = [
    summary.running > 0 ? `${summary.running} 运行中` : "",
    summary.failed > 0 ? `${summary.failed} 失败` : "",
    summary.pending > 0 ? `${summary.pending} 等待` : "",
    summary.running === 0 && summary.failed === 0 && summary.pending === 0
      ? tone === "cancelled"
        ? summary.succeeded > 0
          ? "已结束"
          : "已取消"
        : tone === "success"
          ? "全部成功"
          : "已完成"
      : "",
  ]
    .filter(Boolean)
    .join("，");

  return (
    <div
      className={`tool-group${open ? " is-open" : ""}`}
      data-state={tone}
      aria-busy={summary.running > 0 || undefined}
    >
      <button
        type="button"
        className="tool-group-head"
        aria-expanded={open}
        aria-label={`${open ? "收起" : "展开"}工具调用（${summary.total} 个，${statusText}${
          !open && summary.running > 0 && current ? `，当前 ${current}` : ""
        }）`}
        title="仅展开或收起工具调用，不影响消息与结论"
        onClick={onToggle}
      >
        <span className="tool-group-caret">
          <Icon name={open ? "chevron-down" : "chevron-right"} size={12} />
        </span>
        <span className="tool-group-title">{summary.total} 个工具调用</span>
        {!open && summary.running > 0 && current ? (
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
        {summary.running > 0 || summary.pending > 0 ? (
          <span className="tool-group-progress">
            {settled}/{summary.total}
          </span>
        ) : null}
        {summary.running > 0 ? (
          <span className="tool-group-running">{summary.running} 运行中</span>
        ) : null}
        {summary.failed > 0 ? (
          <span className="tool-group-failed">{summary.failed} 失败</span>
        ) : null}
        {summary.pending > 0 ? (
          <span className="tool-group-pending">{summary.pending} 等待</span>
        ) : null}
        {summary.running === 0 && summary.failed === 0 && summary.pending === 0 ? (
          <span className={`tool-group-done ${tone}`}>{statusText}</span>
        ) : null}
      </button>
      <span className="sr-only" role="status">
        {statusText}
      </span>
      {open ? (
        <div className="tool-group-body">
          {rows.map((row) => (
            <ToolCard key={`${row.kind}-${row.rowId}`} row={row} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function ToolCard({ row }: { row: Row }) {
  const status = row.status === "unknown" || row.status === undefined ? "pending" : row.status;
  const phase = toolPhase(status);
  const [open, setOpen] = useState(phase === "error");
  const name = row.toolName ?? "tool";
  const summary = toolSummary(row);
  const fullSummary = toolSummary(row, 2_000);
  const args = toolArgsText(row);
  const result = toolResultText(row);
  const duration = toolDurationMs(row);
  const diff = row.output?.display?.kind === "file_diff" ? row.output.display : undefined;
  const stateLabel = toolStatusLabel(status);

  useEffect(() => {
    if (phase === "error") setOpen(true);
  }, [phase]);

  return (
    <article
      className={`tool-card is-${phase}`}
      data-status={status}
      aria-label={`工具调用 ${name}`}
      aria-busy={phase === "running" || phase === "pending" ? true : undefined}
    >
      <button
        className="tool-head"
        type="button"
        aria-expanded={open}
        aria-label={`${open ? "收起" : "展开"}工具调用 ${name}${
          fullSummary ? `：${fullSummary}` : ""
        }，${stateLabel}`}
        title={fullSummary || undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="tool-icon" data-tone={phase}>
          <Icon name={toolIcon(name)} size={13} />
        </span>
        <span className="tool-name" title={name}>
          {name}
        </span>
        <span className="tool-args" title={fullSummary || undefined}>
          {summary || (phase === "running" ? "处理中…" : "")}
        </span>
        <span className={`tool-state ${phase}`}>{stateLabel}</span>
        {duration !== undefined ? (
          <span className="tool-duration">{formatDuration(duration)}</span>
        ) : null}
        <span className="tool-chevron">
          <Icon name={open ? "chevron-down" : "chevron-right"} size={12} />
        </span>
      </button>
      <span className="sr-only" role="status">
        {stateLabel}
      </span>
      {open ? (
        <div className="tool-body">
          <div className="tool-io">
            <section className="tool-io-section">
              <div className="tool-io-head">
                <span>输入</span>
                <CopyButton text={args} title="复制工具参数" className="tool-copy" />
              </div>
              <pre className="tool-args-body">{args}</pre>
            </section>
            {diff ? (
              <section className="tool-io-section tool-diff-section">
                <div className="tool-io-head">
                  <span>变更</span>
                </div>
                <DiffView display={diff} />
              </section>
            ) : null}
            {result && (!diff || phase === "error") ? (
              <section className="tool-io-section">
                <div className="tool-io-head">
                  <span>输出</span>
                  <CopyButton text={result} title="复制工具结果" className="tool-copy" />
                </div>
                <pre className={`tool-result${phase === "error" ? " is-error" : ""}`}>{result}</pre>
              </section>
            ) : null}
            {!diff && !result ? (
              <section className="tool-io-section">
                <div className="tool-io-head">
                  <span>状态</span>
                </div>
                <div className="tool-empty">{toolEmptyMessage(status)}</div>
              </section>
            ) : null}
          </div>
        </div>
      ) : null}
    </article>
  );
}
