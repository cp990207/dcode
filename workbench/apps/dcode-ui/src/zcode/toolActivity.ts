import type { BackgroundWorkSummary } from "@zcode/shared/zcode-protocol-v4";
import type { Row } from "./rows";

/** Mirrors core defaults; runtime environment overrides are not exposed by V4. */
export const BASH_DEFAULT_TIMEOUT_MS = 120_000;
export const BASH_DEFAULT_MAX_TIMEOUT_MS = 600_000;
export const TOOL_STALE_NOTICE_MS = 30_000;
export const TOOL_STALE_URGENT_MS = 120_000;

export type ToolStage =
  | "input"
  | "queued"
  | "approval"
  | "starting"
  | "running"
  | "resultPending"
  | "backgroundRunning"
  | "backgroundResult"
  | "backgroundUnknown"
  | "success"
  | "error"
  | "cancelled"
  | "unknown";

export type ToolPhase = "running" | "pending" | "success" | "error" | "cancelled" | "unknown";

export interface ToolTiming {
  /** Current time in the same domain as aligned protocol timestamps. */
  now: number;
  /** True only when the V4 clock calibration succeeded. */
  aligned: boolean;
  /** First observation time in the current clock domain. */
  observedAt: number;
  /** Stable identity of the current time domain, used to reset per-row fallback timing. */
  domainKey?: string;
}

export interface ToolOutputPreview {
  text: string;
  tail: string;
  totalBytes: number;
  totalLines: number;
  linesEstimated: boolean;
}

export interface ToolProgress {
  fraction?: number;
  total?: number;
  message?: string;
  updatedAt?: number;
}

export interface ToolTimeoutInfo {
  kind: "explicit" | "default" | "background";
  requestedMs?: number;
  effectiveMs?: number;
  label: string;
  note: string;
  overdue: boolean;
}

export interface ToolActivity {
  stage: ToolStage;
  phase: ToolPhase;
  label: string;
  detail: string;
  active: boolean;
  returned: boolean;
  elapsedMs?: number;
  durationMs?: number;
  staleMs?: number;
  staleLevel: "none" | "notice" | "urgent";
  outputPreview?: ToolOutputPreview;
  latestOutputLine?: string;
  progress?: ToolProgress;
  timeout?: ToolTimeoutInfo;
}

const ACTIVE_STAGES = new Set<ToolStage>([
  "input",
  "queued",
  "approval",
  "starting",
  "running",
  "resultPending",
  "backgroundRunning",
  "backgroundResult",
]);

const RETURNED_STAGES = new Set<ToolStage>([
  "backgroundUnknown",
  "success",
  "error",
  "cancelled",
]);

function finiteNonNegative(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : undefined;
}

function positiveNumber(value: unknown): number | undefined {
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
  }
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/** Match only structured identities; never infer a job from command text. */
export function findToolBackgroundWork(
  row: Row,
  works: readonly BackgroundWorkSummary[] = [],
): BackgroundWorkSummary | undefined {
  if (typeof row.workId === "string" && row.workId) {
    return works.find((work) => work.workId === row.workId);
  }
  if (typeof row.rowId === "number") {
    return works.find((work) => work.anchorRowId === row.rowId);
  }
  return undefined;
}

/** Background work without a structured tool-row owner belongs to the session. */
export function unmatchedBackgroundWorks(
  rows: readonly Row[],
  works: readonly BackgroundWorkSummary[],
): BackgroundWorkSummary[] {
  return works.filter(
    (work) => !rows.some((row) => findToolBackgroundWork(row, [work]) !== undefined),
  );
}

/** Classify the tool lifecycle without owning or mutating session state. */
export function classifyToolStage(
  row: Row,
  work?: BackgroundWorkSummary,
): ToolStage {
  if (work) {
    if (work.status === "running") return "backgroundRunning";
    if (work.status === "resultPending") return "backgroundResult";
    if (work.status === "failed") return "error";
    if (work.status === "cancelled") return "cancelled";
  }
  if (row.backgrounded === true) return "backgroundUnknown";

  switch (row.status) {
    case "inputStreaming":
      return row.input === undefined ? "input" : "queued";
    case "pending":
    case "waiting":
      return "queued";
    case "pendingApproval":
    case "blocked":
    case "requested":
      return "approval";
    case "running":
      return finiteNonNegative(row.startedAt) === undefined ? "starting" : "running";
    case "resultPending":
      return "resultPending";
    case "success":
      return "success";
    case "error":
    case "failed":
      return "error";
    case "cancelled":
      return "cancelled";
    default:
      return "unknown";
  }
}

function phaseForStage(stage: ToolStage): ToolPhase {
  switch (stage) {
    case "starting":
    case "running":
    case "resultPending":
    case "backgroundRunning":
    case "backgroundResult":
      return "running";
    case "input":
    case "queued":
    case "approval":
      return "pending";
    case "success":
      return "success";
    case "error":
      return "error";
    case "cancelled":
      return "cancelled";
    default:
      return "unknown";
  }
}

function labelForStage(stage: ToolStage): string {
  switch (stage) {
    case "input":
      return "输入中";
    case "queued":
      return "等待开始";
    case "approval":
      return "待审批";
    case "starting":
      return "正在启动";
    case "running":
      return "执行中";
    case "resultPending":
      return "等待结果";
    case "backgroundRunning":
      return "后台运行中";
    case "backgroundResult":
      return "后台结果待接收";
    case "backgroundUnknown":
      return "已转后台";
    case "success":
      return "成功";
    case "error":
      return "失败";
    case "cancelled":
      return "已取消";
    default:
      return "状态未知";
  }
}

function detailForStage(stage: ToolStage, hasOutput: boolean): string {
  switch (stage) {
    case "input":
      return "模型仍在生成调用参数";
    case "queued":
      return "参数已就绪，等待执行";
    case "approval":
      return "等待审批后执行";
    case "starting":
      return "进程正在启动";
    case "running":
      return hasOutput ? "命令正在执行，已接收实时输出" : "命令正在执行，暂无输出";
    case "resultPending":
      return "工具已结束，等待结果交付";
    case "backgroundRunning":
      return "命令已转后台，仍在执行";
    case "backgroundResult":
      return "后台命令已结束，等待结果交付";
    case "backgroundUnknown":
      return "前台调用已返回，后台状态未在当前活动列表上报";
    case "success":
      return "工具已返回结果";
    case "error":
      return "工具返回失败";
    case "cancelled":
      return "工具已取消";
    default:
      return "未收到可识别的工具状态";
  }
}

function terminalDuration(row: Row, work?: BackgroundWorkSummary): number | undefined {
  const workStartedAt = finiteNonNegative(work?.startedAt);
  const workEndedAt = finiteNonNegative(work?.endedAt);
  if (workStartedAt !== undefined && workEndedAt !== undefined) {
    return Math.max(0, workEndedAt - workStartedAt);
  }
  const explicit = finiteNonNegative(row.durationMs);
  if (explicit !== undefined) return explicit;
  const startedAt = finiteNonNegative(row.startedAt);
  const endedAt = finiteNonNegative(row.endedAt);
  if (startedAt !== undefined && endedAt !== undefined) return Math.max(0, endedAt - startedAt);
  return undefined;
}

function liveElapsedMs(
  row: Row,
  work: BackgroundWorkSummary | undefined,
  stage: ToolStage,
  timing: ToolTiming,
): number | undefined {
  if (!ACTIVE_STAGES.has(stage)) return undefined;
  if (timing.aligned) {
    if (stage === "backgroundRunning" || stage === "backgroundResult") {
      const waitingSince =
        stage === "backgroundResult"
          ? finiteNonNegative(work?.endedAt) ?? finiteNonNegative(work?.startedAt)
          : finiteNonNegative(work?.startedAt);
      if (waitingSince !== undefined) return Math.max(0, timing.now - waitingSince);
    }
    if (
      (stage === "starting" || stage === "running") &&
      finiteNonNegative(row.startedAt) !== undefined
    ) {
      return Math.max(0, timing.now - Number(row.startedAt));
    }
    const waitingSince =
      stage === "resultPending"
        ? finiteNonNegative(row.endedAt) ?? finiteNonNegative(row.createdAt)
        : finiteNonNegative(row.createdAt);
    if (waitingSince !== undefined) {
      return Math.max(0, timing.now - waitingSince);
    }
  }
  return Math.max(0, timing.now - timing.observedAt);
}

function readOutputPreview(row: Row): ToolOutputPreview | undefined {
  const preview = asRecord(row.outputPreview);
  if (!preview) return undefined;
  const tail = typeof preview.text === "string" ? preview.text : "";
  const fullText = typeof preview.fullText === "string" ? preview.fullText : "";
  if (!tail && !fullText) return undefined;
  return {
    text: fullText || tail,
    tail,
    totalBytes: finiteNonNegative(preview.totalBytes) ?? 0,
    totalLines: finiteNonNegative(preview.totalLines) ?? 0,
    linesEstimated: preview.linesEstimated === true,
  };
}

function readProgress(row: Row): ToolProgress | undefined {
  const progress = asRecord(row.progress);
  if (!progress) return undefined;
  const fraction = finiteNonNegative(progress.fraction);
  const total = finiteNonNegative(progress.total);
  const updatedAt = finiteNonNegative(progress.updatedAt);
  const message =
    typeof progress.message === "string" && progress.message.trim()
      ? progress.message.trim().slice(0, 200)
      : undefined;
  if (fraction === undefined && total === undefined && message === undefined) return undefined;
  return {
    ...(fraction !== undefined ? { fraction: Math.min(1, fraction) } : {}),
    ...(total !== undefined ? { total } : {}),
    ...(message ? { message } : {}),
    ...(updatedAt !== undefined ? { updatedAt } : {}),
  };
}

function bashTimeout(
  row: Row,
  stage: ToolStage,
  elapsedMs: number | undefined,
  timing: ToolTiming,
): ToolTimeoutInfo | undefined {
  if (!/(bash|pwsh|powershell|shell|terminal)/i.test(String(row.toolName ?? ""))) return undefined;
  if (stage !== "starting" && stage !== "running") return undefined;
  const input = asRecord(row.input);
  if (input?.run_in_background === true) {
    return {
      kind: "background",
      label: "后台运行，无前台时限",
      note: "后台任务会持续到退出，可由用户停止",
      overdue: false,
    };
  }
  const requestedMs = positiveNumber(input?.timeout);
  const effectiveMs = requestedMs
    ? Math.min(requestedMs, BASH_DEFAULT_MAX_TIMEOUT_MS)
    : BASH_DEFAULT_TIMEOUT_MS;
  const overdue = Boolean(
    timing.aligned &&
      finiteNonNegative(row.startedAt) !== undefined &&
      elapsedMs !== undefined &&
      elapsedMs > effectiveMs,
  );
  return {
    kind: requestedMs ? "explicit" : "default",
    ...(requestedMs ? { requestedMs } : {}),
    effectiveMs,
    label: requestedMs
      ? `请求时限 ${formatTimeout(requestedMs)}`
      : `前台上限约 ${formatTimeout(BASH_DEFAULT_TIMEOUT_MS)}（默认）`,
    note:
      requestedMs && requestedMs > BASH_DEFAULT_MAX_TIMEOUT_MS
        ? `核心默认上限 ${formatTimeout(BASH_DEFAULT_MAX_TIMEOUT_MS)}；到限后可能转后台，不代表完成`
        : "到限后可能转后台，不代表命令完成",
    overdue,
  };
}

function formatTimeout(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${Number((ms / 1000).toFixed(1))}s`;
  return `${Number((ms / 60_000).toFixed(1))}m`;
}

function latestOutputLine(preview: ToolOutputPreview | undefined): string | undefined {
  if (!preview?.tail) return undefined;
  const lines = preview.tail.split(/\r?\n/u).filter((line) => line.trim());
  return lines.at(-1)?.trim().slice(0, 180);
}

/** Build the complete read-only presentation model for one tool row. */
export function toolActivity(
  row: Row,
  timing: ToolTiming,
  work?: BackgroundWorkSummary,
  lastActivityAt?: number,
): ToolActivity {
  const stage = classifyToolStage(row, work);
  const active = ACTIVE_STAGES.has(stage);
  const returned = RETURNED_STAGES.has(stage);
  const outputPreview = readOutputPreview(row);
  const progress = readProgress(row);
  const elapsedMs = active
    ? liveElapsedMs(row, work, stage, timing)
    : terminalDuration(row, work);
  const durationMs = active ? undefined : terminalDuration(row, work);
  const observedActivityAt =
    finiteNonNegative(lastActivityAt) ??
    finiteNonNegative(progress?.updatedAt) ??
    finiteNonNegative(row.startedAt) ??
    timing.observedAt;
  const staleMs = active ? Math.max(0, timing.now - observedActivityAt) : 0;
  const staleLevel =
    staleMs >= TOOL_STALE_URGENT_MS
      ? "urgent"
      : staleMs >= TOOL_STALE_NOTICE_MS
        ? "notice"
        : "none";
  const timeout = bashTimeout(row, stage, elapsedMs, timing);
  const baseDetail = detailForStage(stage, Boolean(outputPreview));
  const detail = [
    baseDetail,
    staleLevel === "urgent"
      ? `${Math.floor(staleMs / 1000)}s 未收到新状态，可展开查看或停止`
      : staleLevel === "notice"
        ? `${Math.floor(staleMs / 1000)}s 未收到新状态`
        : "",
    timeout?.overdue ? "已超过请求时限，仍在等待终态" : "",
  ]
    .filter(Boolean)
    .join("；");

  return {
    stage,
    phase: phaseForStage(stage),
    label: labelForStage(stage),
    detail,
    active,
    returned,
    ...(elapsedMs !== undefined ? { elapsedMs } : {}),
    ...(durationMs !== undefined ? { durationMs } : {}),
    ...(active && lastActivityAt !== undefined ? { staleMs } : {}),
    staleLevel,
    ...(outputPreview ? { outputPreview } : {}),
    ...(latestOutputLine(outputPreview) ? { latestOutputLine: latestOutputLine(outputPreview) } : {}),
    ...(progress ? { progress } : {}),
    ...(timeout ? { timeout } : {}),
  };
}

/** Elapsed time for an authoritative background work entry. */
export function backgroundWorkElapsedMs(
  work: BackgroundWorkSummary,
  timing: ToolTiming,
): number | undefined {
  const startedAt = finiteNonNegative(work.startedAt);
  if (startedAt === undefined) return undefined;
  const endedAt = finiteNonNegative(work.endedAt);
  if (work.status === "resultPending" && endedAt !== undefined) {
    return timing.aligned
      ? Math.max(0, timing.now - endedAt)
      : Math.max(0, timing.now - timing.observedAt);
  }
  if (endedAt !== undefined) return Math.max(0, endedAt - startedAt);
  if (!timing.aligned) return Math.max(0, timing.now - timing.observedAt);
  return Math.max(0, timing.now - startedAt);
}

/** Human-readable byte count for bounded output previews. */
export function formatToolBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${Number((bytes / 1024).toFixed(1))} KB`;
  return `${Number((bytes / (1024 * 1024)).toFixed(1))} MB`;
}
