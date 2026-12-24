export interface MentionTrigger {
  start: number;
  end: number;
  query: string;
}

const WHITESPACE = /\s/u;
const WORD_CHAR = /[\p{L}\p{N}_]/u;

/** Find the live @file token without treating email addresses as mentions. */
export function detectMentionTrigger(draft: string, caret: number): MentionTrigger | null {
  const text = String(draft ?? "");
  const cursor = Math.max(0, Math.min(Number.isFinite(caret) ? caret : text.length, text.length));
  for (let index = cursor - 1; index >= 0; index -= 1) {
    const char = text.charAt(index);
    if (WHITESPACE.test(char)) return null;
    if (char !== "@") continue;
    if (index > 0 && WORD_CHAR.test(text.charAt(index - 1))) continue;
    let end = cursor;
    while (end < text.length && !WHITESPACE.test(text.charAt(end))) end += 1;
    return { start: index, end, query: text.slice(index + 1, cursor) };
  }
  return null;
}

export function insertMention(
  draft: string,
  trigger: Pick<MentionTrigger, "start" | "end">,
  insert: string,
): { draft: string; caret: number } {
  const text = String(draft ?? "");
  const start = Math.max(0, Math.min(trigger.start, text.length));
  const end = Math.max(start, Math.min(trigger.end, text.length));
  const trailing = end < text.length && WHITESPACE.test(text.charAt(end));
  const replacement = trailing ? insert : `${insert} `;
  return {
    draft: `${text.slice(0, start)}${replacement}${text.slice(end)}`,
    caret: start + insert.length + (trailing ? 0 : 1),
  };
}

/** Only path-looking tokens are file references; @agent remains a catalog mention. */
export function mentionedFilePaths(draft: string): string[] {
  const paths = new Set<string>();
  for (const match of String(draft ?? "").matchAll(/(?:^|\s)@([^\s，。；、）)]+)/gu)) {
    const value = match[1].replace(/[，。；、）)]+$/u, "");
    if (!value || value.startsWith("@")) continue;
    if (/[\\/]/u.test(value) || /\.[\p{L}\p{N}]{1,12}$/u.test(value)) paths.add(value);
  }
  return [...paths];
}
