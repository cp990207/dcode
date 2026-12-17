import { calculateOutputTps } from "@zcode/shared";
import type { ModelRequestMetricsFact } from "@zcode/shared/zcode-protocol-v4";

/** 主轮模型请求结算指标；仅供状态栏展示，不写入 SessionView 或持久存储。 */
export interface GenerationRequestMetrics {
  eventId: string;
  eventSeq: number;
  sessionId: string;
  requestId: string;
  providerId: string;
  modelId: string;
  occurredAt: number;
  durationMs: number;
  ttftMs?: number;
  decodeDurationMs?: number;
  outputTokens?: number;
  inputTokens?: number;
  reasoningTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  /** 核心同源公式：outputTokens / (durationMs - TTFT)。 */
  tps?: number;
}

function nonNegative(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

/**
 * 只接纳当前会话的主轮请求。旁路（标题、压缩、子 Agent）和缺少 querySource
 * 的旧事实不参与状态栏，避免把非对话请求误当成用户看到的输出速率。
 */
export function normalizeGenerationRequestMetrics(
  fact: ModelRequestMetricsFact,
  sessionId: string,
): GenerationRequestMetrics | undefined {
  if (
    fact.kind !== "model.request.metrics" ||
    fact.sessionId !== sessionId ||
    fact.querySource !== "main_turn"
  ) {
    return undefined;
  }
  const durationMs = nonNegative(fact.durationMs);
  if (durationMs === undefined) return undefined;
  const ttftMs = nonNegative(fact.timeToFirstContentMs);
  const decodeDurationMs =
    ttftMs !== undefined && ttftMs < durationMs ? durationMs - ttftMs : undefined;
  const outputTokens = nonNegative(fact.outputTokens);
  const inputTokens = nonNegative(fact.inputTokens);
  const reasoningTokens = nonNegative(fact.reasoningTokens);
  const cacheReadTokens = nonNegative(fact.cacheReadTokens);
  const cacheWriteTokens = nonNegative(fact.cacheWriteTokens);
  const tps = calculateOutputTps(outputTokens, decodeDurationMs ?? null) ?? undefined;

  return {
    eventId: fact.eventId,
    eventSeq: fact.eventSeq,
    sessionId: fact.sessionId,
    requestId: fact.requestId,
    providerId: fact.providerId,
    modelId: fact.modelId,
    occurredAt: fact.occurredAt,
    durationMs,
    ...(ttftMs !== undefined ? { ttftMs } : {}),
    ...(decodeDurationMs !== undefined ? { decodeDurationMs } : {}),
    ...(outputTokens !== undefined ? { outputTokens } : {}),
    ...(inputTokens !== undefined ? { inputTokens } : {}),
    ...(reasoningTokens !== undefined ? { reasoningTokens } : {}),
    ...(cacheReadTokens !== undefined ? { cacheReadTokens } : {}),
    ...(cacheWriteTokens !== undefined ? { cacheWriteTokens } : {}),
    ...(tps !== undefined ? { tps } : {}),
  };
}
