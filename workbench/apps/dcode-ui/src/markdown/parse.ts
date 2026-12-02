/**
 * A deliberately small Markdown parser for chat messages.
 *
 * Security model:
 * - The parser never produces HTML. Rendering is done with React elements, so
 *   raw HTML in model output is shown as text.
 * - Links are restricted to http(s)/mailto; anything else stays literal text.
 * - Images are parsed as links (no remote image loading).
 *
 * Scope: headings, paragraphs, fenced code, lists, blockquotes, tables, rules,
 * emphasis, inline code, links and line breaks. Unsupported syntax degrades to
 * text instead of throwing, which keeps streaming output stable.
 */

export type Align = "left" | "center" | "right" | null;

export type Inline =
  | { type: "text"; text: string }
  | { type: "strong"; children: Inline[] }
  | { type: "em"; children: Inline[] }
  | { type: "del"; children: Inline[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; children: Inline[] }
  | { type: "break" };

export interface ListItem {
  blocks: Block[];
}

export type Block =
  | { type: "heading"; level: number; children: Inline[] }
  | { type: "paragraph"; children: Inline[] }
  | { type: "code"; lang: string; text: string; closed: boolean }
  | { type: "list"; ordered: boolean; start: number; items: ListItem[] }
  | { type: "blockquote"; children: Block[] }
  | { type: "hr" }
  | { type: "table"; align: Align[]; header: Inline[][]; rows: Inline[][][] };

const FENCE_RE = /^\s{0,3}(`{3,}|~{3,})\s*([^\s`]*)\s*$/;
const HEADING_RE = /^\s{0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const LIST_RE = /^(\s*)([-*+]|\d{1,9}[.)])(\s+)(.*)$/;
const QUOTE_RE = /^\s{0,3}>\s?(.*)$/;
const TABLE_SEPARATOR_RE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;

const MAX_INLINE_DEPTH = 8;

function countRun(text: string, start: number, char: string): number {
  let end = start;
  while (text[end] === char) end += 1;
  return end - start;
}

function isBlank(line: string): boolean {
  return line.trim().length === 0;
}

function indentOf(line: string): number {
  const match = /^[ \t]*/.exec(line);
  if (!match) return 0;
  let width = 0;
  for (const char of match[0]) width += char === "\t" ? 4 : 1;
  return width;
}

function isHr(line: string): boolean {
  return /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line);
}

function normalizeLine(line: string): string {
  const expanded = line.replace(/\t/g, "    ");
  return expanded.replace(/\s+$/, "");
}

function matchList(line: string) {
  const match = LIST_RE.exec(line);
  if (!match) return undefined;
  const [, indent, marker, spaces, text] = match;
  return {
    indent: indent.length,
    marker,
    spaces: spaces.length,
    text,
    ordered: /\d/.test(marker),
    start: /\d/.test(marker) ? Number.parseInt(marker, 10) : 1,
  };
}

export function isSafeHref(href: string): boolean {
  const value = href.trim();
  if (!/^(https?:|mailto:)/i.test(value)) return false;
  if (/[\u0000-\u001f\s]/.test(value)) return false;
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.hostname.length > 0;
    }
    return url.protocol === "mailto:";
  } catch {
    return false;
  }
}

function findClosingMarker(text: string, from: number, marker: string): number {
  for (let index = from; index <= text.length - marker.length; index += 1) {
    if (text[index] === "\\") {
      index += 1;
      continue;
    }
    if (text.startsWith(marker, index)) return index;
  }
  return -1;
}

function findClosingBracket(text: string, start: number): number {
  let depth = 0;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (char === "\\") {
      index += 1;
      continue;
    }
    if (char === "[") depth += 1;
    if (char === "]") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function findClosingParen(text: string, start: number): number {
  let depth = 0;
  let quote: string | undefined;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (char === "\\") {
      index += 1;
      continue;
    }
    if (quote) {
      if (char === quote) quote = undefined;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === "(") depth += 1;
    if (char === ")") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

interface ParsedLink {
  href: string;
  label: string;
  end: number;
}

function parseLinkAt(text: string, start: number): ParsedLink | undefined {
  if (text[start] !== "[") return undefined;
  const labelEnd = findClosingBracket(text, start);
  if (labelEnd < 0 || text[labelEnd + 1] !== "(") return undefined;
  const hrefEnd = findClosingParen(text, labelEnd + 1);
  if (hrefEnd < 0) return undefined;

  const raw = text.slice(labelEnd + 2, hrefEnd).trim();
  const href = raw.split(/\s+/)[0] ?? "";
  if (!isSafeHref(href)) return undefined;

  return {
    href,
    label: text.slice(start + 1, labelEnd),
    end: hrefEnd + 1,
  };
}

export function parseInline(text: string, depth = 0): Inline[] {
  if (depth > MAX_INLINE_DEPTH) return [{ type: "text", text }];

  const out: Inline[] = [];
  let buffer = "";
  const flush = () => {
    if (buffer) {
      out.push({ type: "text", text: buffer });
      buffer = "";
    }
  };

  let index = 0;
  while (index < text.length) {
    const char = text[index];

    if (char === "\\" && index + 1 < text.length) {
      buffer += text[index + 1];
      index += 2;
      continue;
    }

    if (char === "\n") {
      flush();
      out.push({ type: "break" });
      index += 1;
      continue;
    }

    if (char === "`") {
      const run = countRun(text, index, "`");
      const marker = "`".repeat(run);
      const close = text.indexOf(marker, index + run);
      if (close >= 0) {
        flush();
        let code = text.slice(index + run, close);
        if (code.startsWith(" ") && code.endsWith(" ") && code.trim()) {
          code = code.slice(1, -1);
        }
        out.push({ type: "code", text: code });
        index = close + run;
        continue;
      }
      buffer += marker;
      index += run;
      continue;
    }

    if (char === "*" || char === "_") {
      const run = countRun(text, index, char);
      const strong = run >= 2;
      const marker = strong ? char.repeat(2) : char;
      const previous = text[index - 1] ?? "";
      const next = text[index + marker.length] ?? "";
      if (char === "_" && /\w/.test(previous) && /\w/.test(next)) {
        buffer += char;
        index += 1;
        continue;
      }
      const close = findClosingMarker(text, index + marker.length, marker);
      if (close > index + marker.length) {
        flush();
        out.push({
          type: strong ? "strong" : "em",
          children: parseInline(text.slice(index + marker.length, close), depth + 1),
        });
        index = close + marker.length;
        continue;
      }
      buffer += marker;
      index += marker.length;
      continue;
    }

    if (char === "~" && text[index + 1] === "~") {
      const close = findClosingMarker(text, index + 2, "~~");
      if (close > index + 2) {
        flush();
        out.push({ type: "del", children: parseInline(text.slice(index + 2, close), depth + 1) });
        index = close + 2;
        continue;
      }
      buffer += "~~";
      index += 2;
      continue;
    }

    if (char === "!" && text[index + 1] === "[") {
      const link = parseLinkAt(text, index + 1);
      if (link) {
        flush();
        const label = link.label.trim() || "图片";
        out.push({
          type: "link",
          href: link.href,
          children: [{ type: "text", text: label }],
        });
        index = link.end;
        continue;
      }
    }

    if (char === "[") {
      const link = parseLinkAt(text, index);
      if (link) {
        flush();
        out.push({
          type: "link",
          href: link.href,
          children: parseInline(link.label, depth + 1),
        });
        index = link.end;
        continue;
      }
    }

    if (char === "<") {
      const close = text.indexOf(">", index + 1);
      if (close > index + 1) {
        const candidate = text.slice(index + 1, close).trim();
        if (isSafeHref(candidate)) {
          flush();
          out.push({
            type: "link",
            href: candidate,
            children: [{ type: "text", text: candidate }],
          });
          index = close + 1;
          continue;
        }
      }
    }

    buffer += char;
    index += 1;
  }

  flush();
  return out;
}

function isTableStart(lines: string[], index: number): boolean {
  const line = lines[index];
  const next = lines[index + 1];
  return Boolean(line && next && line.includes("|") && TABLE_SEPARATOR_RE.test(next));
}

function splitTableRow(line: string): string[] {
  const sentinel = "\u0000PIPE";
  let source = line.trim();
  if (source.startsWith("|")) source = source.slice(1);
  if (source.endsWith("|")) source = source.slice(0, -1);
  source = source.replace(/\\\|/g, sentinel);
  return source.split("|").map((cell) => cell.replaceAll(sentinel, "|").trim());
}

function parseAlign(cell: string): Align {
  const left = cell.startsWith(":");
  const right = cell.endsWith(":");
  if (left && right) return "center";
  if (right) return "right";
  if (left) return "left";
  return null;
}

function startsBlock(lines: string[], index: number): boolean {
  const line = lines[index];
  return (
    FENCE_RE.test(line) ||
    HEADING_RE.test(line) ||
    isHr(line) ||
    QUOTE_RE.test(line) ||
    Boolean(matchList(line)) ||
    isTableStart(lines, index)
  );
}

function parseFence(lines: string[], start: number) {
  const opening = FENCE_RE.exec(lines[start]);
  if (!opening) return undefined;
  const marker = opening[1];
  const fenceChar = marker[0];
  const fenceLength = marker.length;
  const lang = opening[2] ?? "";
  const body: string[] = [];
  let index = start + 1;
  let closed = false;

  while (index < lines.length) {
    const line = lines[index];
    const match = /^\s{0,3}(`{3,}|~{3,})\s*$/.exec(line);
    if (match && match[1][0] === fenceChar && match[1].length >= fenceLength) {
      closed = true;
      index += 1;
      break;
    }
    body.push(line);
    index += 1;
  }

  return {
    block: { type: "code" as const, lang, text: body.join("\n"), closed },
    next: index,
  };
}

function parseList(lines: string[], start: number) {
  const first = matchList(lines[start]);
  if (!first) return undefined;
  const ordered = first.ordered;
  const baseIndent = first.indent;
  const items: ListItem[] = [];
  let index = start;

  while (index < lines.length) {
    const item = matchList(lines[index]);
    if (!item || item.indent !== baseIndent || item.ordered !== ordered) break;

    const contentIndent = item.indent + item.marker.length + item.spaces;
    const itemLines = [item.text];
    index += 1;

    while (index < lines.length) {
      const line = lines[index];

      if (isBlank(line)) {
        let lookahead = index + 1;
        while (lookahead < lines.length && isBlank(lines[lookahead])) lookahead += 1;
        if (lookahead >= lines.length) {
          index = lookahead;
          break;
        }
        const nextItem = matchList(lines[lookahead]);
        if (nextItem && nextItem.indent === baseIndent) {
          index = lookahead;
          break;
        }
        if (indentOf(lines[lookahead]) > baseIndent) {
          itemLines.push("");
          index += 1;
          continue;
        }
        index = lookahead;
        break;
      }

      const nextItem = matchList(line);
      if (nextItem && nextItem.indent === baseIndent) break;

      const indent = indentOf(line);
      if (indent >= contentIndent) {
        itemLines.push(line.slice(contentIndent));
        index += 1;
        continue;
      }
      if (indent > baseIndent) {
        itemLines.push(line.trimStart());
        index += 1;
        continue;
      }
      if (!nextItem) {
        itemLines.push(line);
        index += 1;
        continue;
      }
      break;
    }

    items.push({ blocks: parseBlocks(itemLines) });
  }

  return {
    block: { type: "list" as const, ordered, start: first.start, items },
    next: index,
  };
}

function parseTable(lines: string[], start: number) {
  const header = splitTableRow(lines[start]);
  const separator = splitTableRow(lines[start + 1]);
  const align = separator.map(parseAlign);
  const rows: Inline[][][] = [];
  let index = start + 2;

  while (index < lines.length && lines[index].includes("|") && !isBlank(lines[index])) {
    const cells = splitTableRow(lines[index]);
    const row = header.map((_, cellIndex) => parseInline(cells[cellIndex] ?? ""));
    rows.push(row);
    index += 1;
  }

  return {
    block: {
      type: "table" as const,
      align,
      header: header.map((cell) => parseInline(cell)),
      rows,
    },
    next: index,
  };
}

function parseBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (isBlank(line)) {
      index += 1;
      continue;
    }

    const fence = parseFence(lines, index);
    if (fence) {
      blocks.push(fence.block);
      index = fence.next;
      continue;
    }

    const heading = HEADING_RE.exec(line);
    if (heading) {
      blocks.push({
        type: "heading",
        level: heading[1].length,
        children: parseInline(heading[2]),
      });
      index += 1;
      continue;
    }

    if (isHr(line)) {
      blocks.push({ type: "hr" });
      index += 1;
      continue;
    }

    if (QUOTE_RE.test(line)) {
      const quoteLines: string[] = [];
      while (index < lines.length) {
        const match = QUOTE_RE.exec(lines[index]);
        if (!match) break;
        quoteLines.push(match[1]);
        index += 1;
      }
      blocks.push({ type: "blockquote", children: parseBlocks(quoteLines) });
      continue;
    }

    const list = parseList(lines, index);
    if (list) {
      blocks.push(list.block);
      index = list.next;
      continue;
    }

    if (isTableStart(lines, index)) {
      const table = parseTable(lines, index);
      blocks.push(table.block);
      index = table.next;
      continue;
    }

    const paragraph: string[] = [];
    while (index < lines.length && !isBlank(lines[index]) && !startsBlock(lines, index)) {
      paragraph.push(lines[index]);
      index += 1;
    }
    blocks.push({ type: "paragraph", children: parseInline(paragraph.join("\n")) });
  }

  return blocks;
}

export function parseMarkdown(source: string): Block[] {
  const normalized = source.replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n").map(normalizeLine);
  return parseBlocks(lines);
}
