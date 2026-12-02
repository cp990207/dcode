import type { Row } from "./rows";

export type ContextLevel = "ok" | "warn" | "critical";

export interface ContextCache {
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  hitRate?: number;
}

export interface ContextBreakdownItem {
  source: string;
  label: string;
  chars: number;
  share: number;
}

export interface ContextInfo {
  used: number;
  max: number;
  percent: number;
  threshold?: number;
  thresholdPercent?: number;
  level: ContextLevel;
  cache?: ContextCache;
  breakdown: ContextBreakdownItem[];
  cumulative: {
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
  };
}

const SOURCE_LABELS: Record<string, string> = {
  system_prompt: "系统提示",
  meta_user_context: "用户上下文",
  skills: "Skills",
  tool_prompt: "工具提示",
  system_tool_schemas: "系统工具定义",
  mcp_tool_schemas: "MCP 工具定义",
  messages: "消息历史",
};

function numberOrZero(value: unknown): number {
  return Number.isFinite(value) ? Number(value) : 0;
}

/**
 * 归一化上下文用量。压缩阈值缺失时按 max 的 85% 给出预警线；
 * 这样旧快照也能显示“接近上限”，但不会伪造阈值字段。
 */
export function normalizeContextUsage(usage: any): ContextInfo {
  const window = usage?.contextWindow ?? {};
  const cumulative = usage?.cumulative ?? {};
  const used = numberOrZero(window.usedTokens);
  const max = numberOrZero(window.maxTokens);
  const rawThreshold = numberOrZero(window.autoCompactThresholdTokens);
  const threshold = rawThreshold > 0 ? rawThreshold : undefined;
  const effectiveThreshold = threshold ?? (max > 0 ? Math.round(max * 0.85) : undefined);
  const percent = max > 0 ? Math.min(100, (used / max) * 100) : 0;
  const thresholdPercent =
    effectiveThreshold && max > 0 ? Math.min(100, (effectiveThreshold / max) * 100) : undefined;

  let level: ContextLevel = "ok";
  if (effectiveThreshold && used >= effectiveThreshold) level = "critical";
  else if (effectiveThreshold && used >= effectiveThreshold * 0.8) level = "warn";

  const cacheInput = numberOrZero(window.cache?.inputTokens);
  const cacheRead = numberOrZero(window.cache?.cacheReadTokens);
  const cacheWrite = numberOrZero(window.cache?.cacheWriteTokens);
  const hitRate = Number.isFinite(window.cache?.latestHitRate)
    ? Number(window.cache.latestHitRate)
    : Number.isFinite(window.cache?.hitRate)
      ? Number(window.cache.hitRate)
      : undefined;

  const breakdownRaw = Array.isArray(window.breakdown) ? window.breakdown : [];
  const totalChars = breakdownRaw.reduce(
    (sum: number, item: any) => sum + numberOrZero(item?.chars),
    0,
  );
  const breakdown: ContextBreakdownItem[] = breakdownRaw
    .filter((item: any) => typeof item?.source === "string")
    .map((item: any): ContextBreakdownItem => ({
      source: item.source,
      label: SOURCE_LABELS[item.source] ?? item.source,
      chars: numberOrZero(item.chars),
      share: totalChars > 0 ? numberOrZero(item.chars) / totalChars : 0,
    }))
    .sort((a: ContextBreakdownItem, b: ContextBreakdownItem) => b.chars - a.chars);

  return {
    used,
    max,
    percent,
    ...(threshold !== undefined ? { threshold } : {}),
    ...(thresholdPercent !== undefined ? { thresholdPercent } : {}),
    level,
    ...(window.cache
      ? {
          cache: {
            inputTokens: cacheInput,
            cacheReadTokens: cacheRead,
            cacheWriteTokens: cacheWrite,
            ...(hitRate !== undefined ? { hitRate } : {}),
          },
        }
      : {}),
    breakdown,
    cumulative: {
      inputTokens: numberOrZero(cumulative.inputTokens),
      outputTokens: numberOrZero(cumulative.outputTokens),
      cacheReadTokens: numberOrZero(cumulative.cacheReadTokens),
      cacheWriteTokens: numberOrZero(cumulative.cacheWriteTokens),
    },
  };
}

export interface CompactMarker {
  origin: "manual" | "auto";
  status: "running" | "success" | "failed" | "noop" | "cancelled";
  tokensBefore?: number;
  tokensAfter?: number;
  saved?: number;
}

/** 只解析 compact marker；其它 timelineMarker 由各自组件处理。 */
export function normalizeCompactMarker(row: Row): CompactMarker | undefined {
  if (row.kind !== "timelineMarker" || row.marker?.type !== "compact") return undefined;
  const tokensBefore = Number.isFinite(row.marker.tokensBefore)
    ? Number(row.marker.tokensBefore)
    : undefined;
  const tokensAfter = Number.isFinite(row.marker.tokensAfter)
    ? Number(row.marker.tokensAfter)
    : undefined;
  return {
    origin: row.marker.origin === "manual" ? "manual" : "auto",
    status: row.marker.status ?? "running",
    ...(tokensBefore !== undefined ? { tokensBefore } : {}),
    ...(tokensAfter !== undefined ? { tokensAfter } : {}),
    ...(tokensBefore !== undefined && tokensAfter !== undefined
      ? { saved: tokensBefore - tokensAfter }
      : {}),
  };
}

export function compactStatusLabel(status: CompactMarker["status"]): string {
  switch (status) {
    case "running":
      return "压缩中";
    case "success":
      return "已压缩";
    case "failed":
      return "压缩失败";
    case "noop":
      return "无需压缩";
    case "cancelled":
      return "已取消";
    default:
      return status;
  }
}
