import type { Row } from "./rows";

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function truncate(text: string, max = 90): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  if (max <= 1) return flat.slice(0, max);
  const available = max - 1;
  const head = Math.ceil(available * 0.62);
  const tail = available - head;
  return `${flat.slice(0, head)}…${tail > 0 ? flat.slice(-tail) : ""}`;
}

function summaryKeys(toolName: string | undefined): string[] {
  const name = toolName?.toLowerCase() ?? "";
  if (/(bash|pwsh|powershell|shell|terminal)/.test(name)) {
    return ["description", "command", "cmd", "pattern", "query", "url", "prompt", "name"];
  }
  if (/(search|grep|glob|fetch)/.test(name)) {
    return ["query", "pattern", "url", "description", "prompt", "name"];
  }
  return [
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
}

function parseJson(value: unknown): unknown {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

export function toolSummary(row: Row, max = 90): string {
  const input = asRecord(row.input) ?? asRecord(parseJson(row.inputText));

  if (input) {
    const queries = input.queries;
    if (Array.isArray(queries)) {
      const text = queries.filter((value): value is string => typeof value === "string").join(", ");
      if (text) return truncate(text, max);
    }
    for (const key of summaryKeys(row.toolName)) {
      const value = input[key];
      if (typeof value === "string" && value.trim()) return truncate(value, max);
    }
    return truncate(JSON.stringify(input), max);
  }

  if (typeof row.inputText === "string" && row.inputText.trim()) {
    if (row.status === "inputStreaming") return truncate("正在输入参数…", max);
    return truncate(row.inputText, max);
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

  const active = ["inputStreaming", "pendingApproval", "running", "resultPending"].includes(row.status);
  const raw =
    (!active ? row.outputPreview?.text : undefined) ??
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
      return "等待结果";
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

export type ToolPhase = "running" | "pending" | "success" | "error" | "cancelled";

export function toolPhase(status: string | undefined): ToolPhase {
  switch (status) {
    case "running":
    case "inputStreaming":
    case "resultPending":
      return "running";
    case "success":
      return "success";
    case "error":
    case "failed":
      return "error";
    case "cancelled":
      return "cancelled";
    default:
      return "pending";
  }
}

export function toolEmptyMessage(status: string | undefined): string {
  const phase = toolPhase(status);
  if (phase === "running") return "等待工具返回结果…";
  if (phase === "error") return "工具未返回错误详情。";
  if (phase === "cancelled") return "工具已取消，未返回输出。";
  if (status === "pendingApproval" || status === "blocked" || status === "requested") {
    return "等待审批后执行…";
  }
  if (phase === "pending") return "等待执行…";
  return "工具未返回文本输出。";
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
