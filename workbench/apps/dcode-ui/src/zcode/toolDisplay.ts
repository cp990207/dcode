import type { Row } from "./rows";

const SUMMARY_KEYS = [
  "file_path",
  "filePath",
  "path",
  "command",
  "cmd",
  "pattern",
  "query",
  "url",
  "prompt",
  "description",
  "skill",
  "name",
];

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function truncate(text: string, max = 90): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

function parseJson(value: unknown): unknown {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

export function toolSummary(row: Row): string {
  const input = asRecord(row.input) ?? asRecord(parseJson(row.inputText));

  if (input) {
    for (const key of SUMMARY_KEYS) {
      const value = input[key];
      if (typeof value === "string" && value.trim()) return truncate(value);
    }
    return truncate(JSON.stringify(input));
  }

  if (typeof row.inputText === "string" && row.inputText.trim()) {
    return truncate(row.inputText);
  }
  return "";
}

export function toolArgsText(row: Row): string {
  if (row.input !== undefined) {
    try {
      return JSON.stringify(row.input, null, 2);
    } catch {
      return String(row.input);
    }
  }
  if (typeof row.inputText === "string" && row.inputText.trim()) {
    const parsed = parseJson(row.inputText);
    return parsed === undefined ? row.inputText : JSON.stringify(parsed, null, 2);
  }
  return "{}";
}

export function toolResultText(row: Row): string {
  if (row.error?.message) return String(row.error.message);

  const raw =
    row.outputPreview?.text ??
    (row.output !== undefined ? JSON.stringify(row.output) : "");
  if (typeof raw !== "string" || !raw) return "";

  const parsed = parseJson(raw);
  if (parsed === undefined) return raw;
  if (typeof parsed === "string") return parsed;

  const record = asRecord(parsed);
  if (record && Object.keys(record).length === 1 && typeof record.text === "string") {
    return record.text;
  }
  return JSON.stringify(parsed, null, 2);
}

export function toolStatusLabel(status: string): string {
  switch (status) {
    case "success":
      return "成功";
    case "running":
      return "运行中";
    case "inputStreaming":
      return "输入中";
    case "waiting":
      return "等待";
    case "blocked":
    case "requested":
      return "待确认";
    case "pendingApproval":
      return "待审批";
    case "resultPending":
      return "处理中";
    case "error":
    case "failed":
      return "失败";
    case "pending":
      return "等待";
    case "cancelled":
      return "已取消";
    default:
      return "未知";
  }
}

export function toolDurationMs(row: Row): number | undefined {
  if (typeof row.durationMs === "number" && Number.isFinite(row.durationMs)) {
    return Math.max(0, row.durationMs);
  }
  if (typeof row.startedAt === "number" && typeof row.endedAt === "number") {
    return Math.max(0, row.endedAt - row.startedAt);
  }
  return undefined;
}
