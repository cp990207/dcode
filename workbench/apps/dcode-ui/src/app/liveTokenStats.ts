/**
 * UI-only live token observation for dcode.
 *
 * The 3-second window, 300ms stall grace and density fallback are adapted from
 * dsh-live-token-stats@0.4.11 (https://github.com/better-er/dsh-live-token-stats).
 *
 * MIT License
 * Copyright (c) 2026 betterer
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import type { Row } from "../zcode/rows";

export type LiveTokenView = {
  rows: Row[];
  sessionId?: string;
  logEpoch?: string;
};

export const LIVE_TOKEN_RATE_WINDOW_MS = 3_000;
export const LIVE_TOKEN_STALL_GRACE_MS = 300;
export const LIVE_TOKEN_MIN_SPAN_MS = 50;

export interface LiveTokenEstimatorSpec {
  asciiTokenPerChar: number;
  nonAsciiTokenPerChar: number;
}

export const LIVE_TOKEN_ESTIMATOR_DEFAULTS: Readonly<LiveTokenEstimatorSpec> = Object.freeze({
  asciiTokenPerChar: 0.3,
  nonAsciiTokenPerChar: 0.6,
});

/** Density fallback from the reference plugin; deliberately provider-agnostic. */
export function estimateTextTokens(
  text: string,
  spec: Readonly<LiveTokenEstimatorSpec> = LIVE_TOKEN_ESTIMATOR_DEFAULTS,
): number {
  if (!text) return 0;
  let tokens = 0;
  for (let index = 0; index < text.length; index += 1) {
    const codePoint = text.codePointAt(index);
    if (codePoint === undefined) continue;
    tokens += codePoint <= 0x7f ? spec.asciiTokenPerChar : spec.nonAsciiTokenPerChar;
    if (codePoint > 0xffff) index += 1;
  }
  return tokens;
}

export type LiveTokenPhase = "idle" | "waiting" | "generating" | "tool" | "settling";

export interface SettledLiveTokenStep {
  outputTokens: number;
  exact: boolean;
  estimatedTokens?: number;
  durationMs?: number;
  tokensPerSecond?: number;
  firstTokenDelayMs?: number;
}

export interface LiveTokenSnapshot {
  phase: LiveTokenPhase;
  outputTokens: number;
  exact: boolean;
  tokensPerSecond?: number;
  avgTokensPerSecond?: number;
  firstTokenDelayMs?: number;
  elapsedMs: number;
  stallMs: number;
  lastSettled?: SettledLiveTokenStep;
  windowMs: number;
}

export function emptyLiveTokenSnapshot(): LiveTokenSnapshot {
  return {
    phase: "idle",
    outputTokens: 0,
    exact: false,
    elapsedMs: 0,
    stallMs: 0,
    windowMs: LIVE_TOKEN_RATE_WINDOW_MS,
  };
}

interface KnownRow {
  kind: string;
  responseId: string;
  textLength: number;
  toolNameCounted: boolean;
}

interface RateSample {
  time: number;
  tokens: number;
}

function finiteNonNegative(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
}

function responseIdOf(row: Row): string {
  if (typeof row.assistantResponseId === "string" && row.assistantResponseId) {
    return row.assistantResponseId;
  }
  return `row:${row.rowId}`;
}

function isModelRow(row: Row): boolean {
  return row.kind === "assistantText" || row.kind === "reasoning" || row.kind === "toolCall";
}

function modelText(row: Row): string {
  if (row.kind === "toolCall") return typeof row.inputText === "string" ? row.inputText : "";
  return typeof row.text === "string" ? row.text : "";
}

function isStreamingModelRow(row: Row): boolean {
  if (row.kind === "toolCall") return row.status === "inputStreaming";
  return row.state === "streaming";
}

function isToolRunning(row: Row): boolean {
  return row.kind === "toolCall" && (row.status === "running" || row.status === "pendingApproval");
}

/**
 * Observes browser-received V4 row growth. It never reads server Timestamp
 * fields for duration math: all timing here is explicitly client-observed.
 */
export class LiveTokenTracker {
  private key = "";
  private initialized = false;
  private knownRows = new Map<number, KnownRow>();
  private turnRunning = false;
  private turnId = "";
  private turnHeaderRowId = 0;
  private turnStartAt = 0;
  private turnOutputBaseline = 0;
  private stepCount = 0;
  private active = false;
  private activeResponseId = "";
  private stepStartAt = 0;
  private firstSampleAt = 0;
  private lastSampleAt = 0;
  private samples: RateSample[] = [];
  private estimatedTokens = 0;
  private stallMs = 0;
  private generating = false;
  private toolRunning = false;
  private lastSettled?: SettledLiveTokenStep;

  sync(view: LiveTokenView, now = Date.now()): LiveTokenSnapshot {
    const nextKey = `${view.sessionId}\u0000${view.logEpoch}`;
    if (nextKey !== this.key) {
      this.key = nextKey;
      this.initialized = false;
      this.knownRows.clear();
      this.turnRunning = false;
      this.turnId = "";
      this.turnHeaderRowId = 0;
      this.turnStartAt = 0;
      this.turnOutputBaseline = 0;
      this.stepCount = 0;
      this.active = false;
      this.activeResponseId = "";
      this.stepStartAt = 0;
      this.firstSampleAt = 0;
      this.lastSampleAt = 0;
      this.samples = [];
      this.estimatedTokens = 0;
      this.stallMs = 0;
      this.generating = false;
      this.toolRunning = false;
      this.lastSettled = undefined;
    }

    const rows = Array.isArray(view.rows) ? view.rows : [];
    const runningHeader = [...rows]
      .reverse()
      .find((row) => row.kind === "turnHeader" && row.state === "running");

    if (!runningHeader) {
      this.finishTurn(rows, now);
      this.pruneKnownRows(rows);
      return this.snapshot(now);
    }

    const turnId = String(runningHeader.turnId ?? runningHeader.rowId);
    if (!this.turnRunning || this.turnId !== turnId) this.startTurn(runningHeader, turnId, now);
    this.turnRunning = true;
    this.turnHeaderRowId = finiteNonNegative(runningHeader.rowId);

    const turnRows = rows.filter(
      (row) =>
        row.rowId > this.turnHeaderRowId &&
        (!runningHeader.turnId || row.turnId === undefined || row.turnId === runningHeader.turnId),
    );

    // Existing rows grow before a same-frame ModelComplete is settled, so the
    // final text is included in the estimate that is compared with actual usage.
    for (const row of turnRows) {
      const previous = this.knownRows.get(row.rowId);
      if (!previous || !isModelRow(row)) continue;
      const text = modelText(row);
      if (previous.responseId === this.activeResponseId && this.active) {
        if (text.length > previous.textLength) {
          this.addSample(estimateTextTokens(text.slice(previous.textLength)), now);
        } else if (text.length < previous.textLength) {
          this.resyncActiveFromRows(turnRows);
        }
      }
      this.knownRows.set(row.rowId, {
        kind: row.kind,
        responseId: responseIdOf(row),
        textLength: text.length,
        toolNameCounted: previous.toolNameCounted,
      });
    }

    const outputTokens = finiteNonNegative(runningHeader.outputTokens);
    if (outputTokens > this.turnOutputBaseline) {
      if (!this.active) this.stepCount += 1;
      this.settleActive(outputTokens - this.turnOutputBaseline, now, true);
      this.turnOutputBaseline = outputTokens;
    } else if (outputTokens < this.turnOutputBaseline) {
      this.turnOutputBaseline = outputTokens;
      this.resyncActiveFromRows(turnRows);
    }

    // New rows start a response/step only after the previous usage delta has
    // been settled, preventing a batched frame from attributing old usage to a
    // newly appended response.
    for (const row of turnRows) {
      if (this.knownRows.has(row.rowId) || !isModelRow(row)) continue;
      const responseId = responseIdOf(row);
      if (!this.active || this.activeResponseId !== responseId) this.beginStep(responseId, now);
      const text = modelText(row);
      const toolNameTokens =
        row.kind === "toolCall" && typeof row.toolName === "string"
          ? estimateTextTokens(row.toolName)
          : 0;
      const tokens = estimateTextTokens(text) + toolNameTokens;
      if (this.initialized) {
        if (tokens > 0) this.addSample(tokens, now);
      } else if (tokens > 0) {
        // Mid-stream hydration: show an output estimate, but do not invent a
        // rate from historical text that arrived before this tracker existed.
        this.estimatedTokens += tokens;
      }
      this.knownRows.set(row.rowId, {
        kind: row.kind,
        responseId,
        textLength: text.length,
        toolNameCounted: row.kind === "toolCall",
      });
    }

    this.initialized = true;
    this.toolRunning = turnRows.some(isToolRunning);
    this.generating =
      this.active &&
      turnRows.some(
        (row) => responseIdOf(row) === this.activeResponseId && isStreamingModelRow(row),
      );
    this.pruneKnownRows(rows);
    return this.snapshot(now);
  }

  snapshot(now = Date.now()): LiveTokenSnapshot {
    let phase: LiveTokenPhase;
    if (!this.turnRunning) phase = "idle";
    else if (this.active && this.generating) phase = "generating";
    else if (this.toolRunning) phase = "tool";
    else if (this.active && this.estimatedTokens > 0) phase = "settling";
    else phase = "waiting";

    const elapsedMs = this.active
      ? Math.max(0, now - this.stepStartAt)
      : this.turnRunning
        ? Math.max(0, now - this.turnStartAt)
        : 0;
    let tokensPerSecond: number | undefined;
    if (this.active && this.generating) {
      const cutoff = now - LIVE_TOKEN_RATE_WINDOW_MS;
      this.samples = this.samples.filter((sample) => sample.time >= cutoff);
      if (this.samples.length > 0) {
        const spanMs = Math.max(
          LIVE_TOKEN_MIN_SPAN_MS,
          Math.min(elapsedMs, LIVE_TOKEN_RATE_WINDOW_MS),
        );
        const tokens = this.samples.reduce((sum, sample) => sum + sample.tokens, 0);
        tokensPerSecond = tokens / (spanMs / 1_000);
      }
    }

    const idleMs = this.lastSampleAt > 0 ? Math.max(0, now - this.lastSampleAt) : 0;
    const stallMs =
      this.stallMs +
      (this.active && this.generating && idleMs >= LIVE_TOKEN_STALL_GRACE_MS ? idleMs : 0);
    const firstTokenDelayMs =
      this.active && this.firstSampleAt > 0
        ? Math.max(0, this.firstSampleAt - this.stepStartAt)
        : undefined;
    const avgTokensPerSecond =
      this.active && elapsedMs > 0 && this.estimatedTokens > 0
        ? this.estimatedTokens / (elapsedMs / 1_000)
        : undefined;

    return {
      phase,
      outputTokens: this.active ? this.estimatedTokens : 0,
      exact: false,
      ...(tokensPerSecond !== undefined && Number.isFinite(tokensPerSecond)
        ? { tokensPerSecond }
        : {}),
      ...(avgTokensPerSecond !== undefined && Number.isFinite(avgTokensPerSecond)
        ? { avgTokensPerSecond }
        : {}),
      ...(firstTokenDelayMs !== undefined ? { firstTokenDelayMs } : {}),
      elapsedMs,
      stallMs,
      ...(this.lastSettled ? { lastSettled: this.lastSettled } : {}),
      windowMs: LIVE_TOKEN_RATE_WINDOW_MS,
    };
  }

  private startTurn(header: Row, turnId: string, now: number): void {
    if (this.active) this.settleActive(this.estimatedTokens, now, false);
    this.turnRunning = true;
    this.turnId = turnId;
    this.turnHeaderRowId = finiteNonNegative(header.rowId);
    this.turnStartAt = now;
    this.turnOutputBaseline = finiteNonNegative(header.outputTokens);
    this.stepCount = 0;
    this.active = false;
    this.activeResponseId = "";
    this.stepStartAt = now;
    this.firstSampleAt = 0;
    this.lastSampleAt = 0;
    this.samples = [];
    this.estimatedTokens = 0;
    this.stallMs = 0;
    this.generating = false;
    this.toolRunning = false;
    this.knownRows.clear();
  }

  private finishTurn(rows: Row[], now: number): void {
    if (this.turnRunning) {
      const header = [...rows]
        .reverse()
        .find(
          (row) =>
            row.kind === "turnHeader" &&
            (!this.turnId || row.turnId === undefined || row.turnId === this.turnId),
        );
      const outputTokens = finiteNonNegative(header?.outputTokens);
      if (header && outputTokens > this.turnOutputBaseline) {
        this.settleActive(outputTokens - this.turnOutputBaseline, now, true);
      } else if (this.active) {
        this.settleActive(this.estimatedTokens, now, false);
      }
    }
    this.turnRunning = false;
    this.active = false;
    this.activeResponseId = "";
    this.generating = false;
    this.toolRunning = false;
    this.samples = [];
    this.knownRows.clear();
  }

  private beginStep(responseId: string, now: number): void {
    if (this.active) this.settleActive(this.estimatedTokens, now, false);
    this.active = true;
    this.activeResponseId = responseId;
    this.stepStartAt = this.stepCount === 0 ? this.turnStartAt : now;
    this.stepCount += 1;
    this.firstSampleAt = 0;
    this.lastSampleAt = 0;
    this.samples = [];
    this.estimatedTokens = 0;
    this.stallMs = 0;
    this.generating = false;
  }

  private addSample(tokens: number, now: number): void {
    if (!this.active || tokens <= 0 || !Number.isFinite(tokens)) return;
    if (this.lastSampleAt > 0 && now - this.lastSampleAt >= LIVE_TOKEN_STALL_GRACE_MS) {
      this.stallMs += now - this.lastSampleAt;
    }
    this.estimatedTokens += tokens;
    this.samples.push({ time: now, tokens });
    if (this.samples.length > 256) this.samples.shift();
    if (this.firstSampleAt === 0) this.firstSampleAt = now;
    this.lastSampleAt = now;
  }

  private settleActive(outputTokens: number, now: number, exact: boolean): void {
    if (!this.active) return;
    const durationMs = Math.max(0, now - this.stepStartAt);
    const tokensPerSecond =
      durationMs > 0 && outputTokens > 0 ? outputTokens / (durationMs / 1_000) : undefined;
    this.lastSettled = {
      outputTokens,
      exact,
      estimatedTokens: this.estimatedTokens,
      durationMs,
      ...(tokensPerSecond !== undefined ? { tokensPerSecond } : {}),
      ...(this.firstSampleAt > 0
        ? { firstTokenDelayMs: Math.max(0, this.firstSampleAt - this.stepStartAt) }
        : {}),
    };
    this.active = false;
    this.activeResponseId = "";
    this.generating = false;
    this.samples = [];
    this.estimatedTokens = 0;
  }

  private resyncActiveFromRows(rows: Row[]): void {
    if (!this.active) return;
    let tokens = 0;
    for (const row of rows) {
      if (!isModelRow(row) || responseIdOf(row) !== this.activeResponseId) continue;
      tokens += estimateTextTokens(modelText(row));
      if (row.kind === "toolCall" && typeof row.toolName === "string") {
        tokens += estimateTextTokens(row.toolName);
      }
    }
    this.estimatedTokens = tokens;
    this.samples = [];
    this.firstSampleAt = 0;
    this.lastSampleAt = 0;
  }

  private pruneKnownRows(rows: Row[]): void {
    const ids = new Set(rows.map((row) => row.rowId));
    for (const rowId of this.knownRows.keys()) {
      if (!ids.has(rowId)) this.knownRows.delete(rowId);
    }
  }
}

/** DSH/plugin formatting: one decimal below 100 tok/s, whole numbers above. */
export function formatLiveSpeed(tokensPerSecond: number | undefined): string {
  if (tokensPerSecond === undefined || !Number.isFinite(tokensPerSecond) || tokensPerSecond <= 0) {
    return "";
  }
  const value =
    tokensPerSecond < 100
      ? String(Math.round(tokensPerSecond * 10) / 10)
      : String(Math.round(tokensPerSecond));
  return `${value} tok/s`;
}

export function formatExactTokens(value: number): string {
  if (!Number.isFinite(value) || value < 0) return "0";
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Signed estimate-vs-actual gap; exact equality is shown as ±0%. */
export function formatEstimateGap(estimated: number, actual: number): string {
  if (!Number.isFinite(estimated) || !Number.isFinite(actual) || actual <= 0) return "";
  const percent = ((estimated - actual) / actual) * 100;
  const rounded = Math.round(percent);
  if (rounded === 0) {
    if (estimated === actual) return "±0%";
    return percent >= 0 ? "+0%" : "-0%";
  }
  return `${percent >= 0 ? "+" : ""}${rounded}%`;
}
