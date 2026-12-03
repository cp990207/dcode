import { normalizeContextUsage, type ContextInfo } from "../zcode/context";
import type { Row, SessionView } from "../zcode/rows";

export interface TurnStat {
  rowId: number;
  outputTokens: number;
  modelDurationMs?: number;
  toolDurationMs?: number;
  activeMs?: number;
  startedAt?: number;
  running: boolean;
  /** Tokens per second for this turn; absent when no trustworthy duration exists. */
  speed?: number;
}

export interface ComposerStats {
  turns: number;
  steps: number;
  sessionSpeed?: number;
  /** Prompt-side input tokens as reported by the core (cache read/write included). */
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  /** Input minus cache read/write; never negative. */
  uncachedInputTokens: number;
  /** Billed total: prompt input + output. Cache buckets are already inside input. */
  cumulativeTokens: number;
  cacheHitPercent?: number;
  modelDurationMs: number;
  toolDurationMs: number;
  lastTurn?: TurnStat;
  context: ContextInfo;
}

function numberOrZero(value: unknown): number {
  return Number.isFinite(value) ? Number(value) : 0;
}

function optionalNumber(value: unknown): number | undefined {
  return Number.isFinite(value) && Number(value) > 0 ? Number(value) : undefined;
}

function turnSpeed(
  outputTokens: number,
  modelDurationMs: number | undefined,
  activeMs: number | undefined,
): number | undefined {
  const duration = optionalNumber(modelDurationMs) ?? optionalNumber(activeMs);
  if (!duration || outputTokens <= 0) return undefined;
  return (outputTokens / duration) * 1000;
}

/** DSH "steps" = assistant responses, not individual tool calls. */
export function countSteps(rows: Row[]): number {
  const responseIds = new Set<string>();
  let anonymous = 0;
  for (const row of rows) {
    const id = typeof row.assistantResponseId === "string" ? row.assistantResponseId : "";
    if (id) responseIds.add(id);
    else if (row.kind === "assistantText") anonymous += 1;
  }
  return responseIds.size + anonymous;
}

/**
 * Derive every composer status-bar figure from one V4 snapshot.
 *
 * Usage invariant (ZCode core): AI SDK v6 already folds cache read/write into
 * `inputTokens`, so cache buckets must never be added to the total a second
 * time. Cache hit rate therefore uses `cacheRead / input`.
 */
export function composerStats(view: Pick<SessionView, "rows" | "usage">): ComposerStats {
  const rows = Array.isArray(view.rows) ? view.rows : [];
  const turns = rows.filter((row) => row.kind === "turnHeader");

  let modelDurationMs = 0;
  let toolDurationMs = 0;
  let pairedTokens = 0;
  let pairedDurationMs = 0;
  let lastTurn: TurnStat | undefined;

  for (const header of turns) {
    const outputTokens = numberOrZero(header.outputTokens);
    const modelMs = optionalNumber(header.modelDurationMs);
    const toolMs = numberOrZero(header.toolDurationMs);
    modelDurationMs += modelMs ?? 0;
    toolDurationMs += toolMs;
    if (outputTokens > 0 && modelMs) {
      pairedTokens += outputTokens;
      pairedDurationMs += modelMs;
    }

    const running = header.state === "running";
    if (outputTokens > 0 || running) {
      const activeMs = optionalNumber(header.activeMs);
      const speed = turnSpeed(outputTokens, modelMs, activeMs);
      const startedAt = optionalNumber(header.startedAt);
      lastTurn = {
        rowId: numberOrZero(header.rowId),
        outputTokens,
        ...(modelMs !== undefined ? { modelDurationMs: modelMs } : {}),
        ...(toolMs > 0 ? { toolDurationMs: toolMs } : {}),
        ...(activeMs !== undefined ? { activeMs } : {}),
        ...(startedAt !== undefined ? { startedAt } : {}),
        running,
        ...(speed !== undefined ? { speed } : {}),
      };
    }
  }

  const usage = (view.usage ?? {}) as any;
  const cumulative = usage.cumulative ?? {};
  const inputTokens = numberOrZero(cumulative.inputTokens);
  const outputTokens = numberOrZero(cumulative.outputTokens);
  const cacheReadTokens = numberOrZero(cumulative.cacheReadTokens);
  const cacheWriteTokens = numberOrZero(cumulative.cacheWriteTokens);
  const hasCache = cacheReadTokens > 0 || cacheWriteTokens > 0;

  return {
    turns: turns.length,
    steps: countSteps(rows),
    ...(pairedDurationMs > 0
      ? { sessionSpeed: (pairedTokens / pairedDurationMs) * 1000 }
      : {}),
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    uncachedInputTokens: Math.max(0, inputTokens - cacheReadTokens - cacheWriteTokens),
    cumulativeTokens: inputTokens + outputTokens,
    ...(hasCache && inputTokens > 0
      ? { cacheHitPercent: honestPercent(cacheReadTokens, inputTokens) }
      : {}),
    modelDurationMs,
    toolDurationMs,
    ...(lastTurn ? { lastTurn } : {}),
    context: normalizeContextUsage(usage),
  };
}

/** Compact speed reading, DSH-style: 154 tok/s. */
export function formatSpeed(tokensPerSecond: number | undefined): string {
  if (!tokensPerSecond || !Number.isFinite(tokensPerSecond) || tokensPerSecond <= 0) return "";
  return `${Math.round(tokensPerSecond)} tok/s`;
}

/**
 * Round a partial cache hit without ever printing 100% for a real miss.
 * 93.0% stays an integer; 99.95% becomes 99.95%, matching DSH's honesty rule.
 */
export function honestPercent(readTokens: number, inputTokens: number): number {
  if (inputTokens <= 0) return 0;
  const exact = Math.min(100, (readTokens / inputTokens) * 100);
  if (exact >= 100) return 100;
  const rounded = Math.round(exact);
  if (rounded < 100) return rounded;
  return Math.floor(exact * 100) / 100;
}
