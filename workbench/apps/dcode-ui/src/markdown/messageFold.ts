const FOLD_CHARS = 12000;
const PREVIEW_CHARS = 4000;
const FOLD_LINES = 200;
const PREVIEW_LINES = 40;

export interface MessageFoldMeta {
  long: boolean;
  chars: number;
  lines: number;
  preview: string;
  hiddenChars: number;
}

export function messageFoldMeta(text: string): MessageFoldMeta {
  const normalized = text.replace(/\r\n?/g, "\n");
  const chars = normalized.length;
  const lines = normalized.length === 0 ? 0 : normalized.split("\n").length;
  const long = chars > FOLD_CHARS || lines > FOLD_LINES;

  if (!long) {
    return { long: false, chars, lines, preview: normalized, hiddenChars: 0 };
  }

  let preview = normalized
    .split("\n")
    .slice(0, PREVIEW_LINES)
    .join("\n")
    .slice(0, PREVIEW_CHARS);
  const lastBreak = preview.lastIndexOf("\n");
  if (lastBreak > PREVIEW_CHARS * 0.6) preview = preview.slice(0, lastBreak);

  return {
    long: true,
    chars,
    lines,
    preview,
    hiddenChars: chars - preview.length,
  };
}
