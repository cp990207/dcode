import type { Row } from "./rows";

export type RewindAction = "restore" | "delete";

export interface RewindFileEntry {
  path: string;
  action?: RewindAction;
  operationCount: number;
  toolNames: string[];
  reason?: string;
  message?: string;
}

export interface FileRewindPreview {
  canApply: boolean;
  safeFiles: RewindFileEntry[];
  unsafeFiles: RewindFileEntry[];
  ignoredFiles: RewindFileEntry[];
}

export interface RewindSummary {
  safe: number;
  unsafe: number;
  ignored: number;
  restores: number;
  deletes: number;
}

function toEntry(raw: any): RewindFileEntry | undefined {
  if (!raw || typeof raw.path !== "string" || !raw.path) return undefined;
  const action = raw.action === "restore" || raw.action === "delete" ? raw.action : undefined;
  return {
    path: raw.path,
    ...(action ? { action } : {}),
    operationCount: Number.isFinite(raw.operationCount) ? Number(raw.operationCount) : 0,
    toolNames: Array.isArray(raw.toolNames) ? raw.toolNames.map(String) : [],
    ...(typeof raw.reason === "string" ? { reason: raw.reason } : {}),
    ...(typeof raw.message === "string" ? { message: raw.message } : {}),
  };
}

function toEntries(raw: any): RewindFileEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(toEntry)
    .filter((entry): entry is RewindFileEntry => Boolean(entry))
    .sort((a, b) => a.path.localeCompare(b.path));
}

/** 归一化协议预览结果；不臆造字段，缺失的列表按空处理。 */
export function normalizeFileRewindPreview(result: any): FileRewindPreview {
  return {
    canApply: result?.canApply === true,
    safeFiles: toEntries(result?.safeFiles),
    unsafeFiles: toEntries(result?.unsafeFiles),
    ignoredFiles: toEntries(result?.ignoredFiles),
  };
}

export function summarizeRewind(preview: FileRewindPreview): RewindSummary {
  return {
    safe: preview.safeFiles.length,
    unsafe: preview.unsafeFiles.length,
    ignored: preview.ignoredFiles.length,
    restores: preview.safeFiles.filter((file) => file.action === "restore").length,
    deletes: preview.safeFiles.filter((file) => file.action === "delete").length,
  };
}

export type RewindEligibility =
  | { allowed: true }
  | {
      allowed: false;
      reason: "not-turn" | "no-file-changes" | "reverted" | "not-rewindable" | "locked";
    };

/**
 * 回滚按钮是否可用：本地条件必须与 CLI 网关的 resolveRowActionTarget 一致，
 * 避免展示一个注定被 guard.actionUnavailable 拒绝的入口。
 */
export function rewindEligibility(row: Row, availability: any): RewindEligibility {
  if (row.kind !== "turnHeader") return { allowed: false, reason: "not-turn" };
  if (!row.fileChanges) return { allowed: false, reason: "no-file-changes" };
  if (row.fileChanges.state === "reverted") return { allowed: false, reason: "reverted" };
  if (row.actions?.canRewindFiles !== true) return { allowed: false, reason: "not-rewindable" };
  if (availability?.rewindFiles?.allowed !== true) return { allowed: false, reason: "locked" };
  return { allowed: true };
}

export function rewindActionLabel(action: RewindAction | undefined): string {
  if (action === "delete") return "删除";
  if (action === "restore") return "恢复";
  return "变更";
}

export function rewindReasonLabel(reason: string | undefined): string {
  switch (reason) {
    case "checkpoint_missing":
      return "缺少检查点";
    case "checkpoint_unreadable":
      return "检查点不可读";
    case "external_modified":
      return "文件已被外部修改";
    case "file_read_failed":
      return "文件读取失败";
    case "unsupported_checkpoint":
      return "不支持的检查点";
    case "bash_ignored":
      return "Bash 改动不可回滚";
    default:
      return reason ?? "未知原因";
  }
}

/** 把协议错误码翻译成可执行提示；未知错误原样透出，便于排障。 */
export function describeRewindError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("proto.staleRevision") || message.includes("proto.staleLogEpoch")) {
    return "会话状态已变化，请重新打开回滚预览。";
  }
  if (message.includes("guard.actionUnavailable")) {
    return "当前轮或会话状态不允许回滚文件。";
  }
  return message;
}
