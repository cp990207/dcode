export type ReasoningState = "streaming" | "complete" | "interrupted";

export function reasoningIsRevealing(visibleText: string, text: string): boolean {
  return visibleText !== text;
}

export function reasoningState(value: unknown): ReasoningState {
  if (value === "streaming") return "streaming";
  if (value === "interrupted") return "interrupted";
  return "complete";
}

/** Stable one-line disclosure preview; running rows favor the newest line. */
export function reasoningSummary(text: string, streaming: boolean): string {
  const normalized = text.includes("\r") ? text.replace(/\r\n?/gu, "\n") : text;
  const clean = (line: string) => line.trim().replace(/^#{1,6}\s+/u, "").replace(/\*\*/gu, "");
  if (!streaming) {
    let start = 0;
    while (start < normalized.length) {
      const newline = normalized.indexOf("\n", start);
      const end = newline === -1 ? normalized.length : newline;
      const line = clean(normalized.slice(start, end));
      if (line) return line;
      start = end + 1;
    }
    return "";
  }

  let end = normalized.length;
  while (end > 0) {
    while (end > 0 && /\s/u.test(normalized[end - 1] ?? "")) end -= 1;
    if (end === 0) break;
    const newline = normalized.lastIndexOf("\n", end - 1);
    const start = newline + 1;
    const line = clean(normalized.slice(start, end));
    if (line) return line;
    end = start - 1;
  }
  return "";
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

/**
 * Reveal a small suffix per frame, but accelerate large backlogs so the UI
 * never trails far behind the model. Never split a UTF-16 surrogate pair.
 */
export function nextReasoningRevealLength(text: string, currentLength: number): number {
  if (currentLength >= text.length) return text.length;
  if (currentLength < 0) return 0;
  const backlog = text.length - currentLength;
  const step =
    backlog > 4_000 ? Math.ceil(backlog / 12) : Math.min(64, Math.max(1, Math.ceil(backlog / 24)));
  let next = Math.min(text.length, currentLength + step);
  if (
    next < text.length &&
    isHighSurrogate(text.charCodeAt(next - 1)) &&
    isLowSurrogate(text.charCodeAt(next))
  ) {
    next += 1;
  }
  return next;
}
