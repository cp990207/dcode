import { Fragment, type ReactNode } from "react";
import { parseMarkdown, type Block, type Inline } from "../markdown/parse";
import type { ChatSource } from "./types";

const CITATION_RE = /\[\[(S\d+)\]\]/g;
const ESCAPED_CITATION_RE = /(\\*)\[\[(S\d+)\]\]/g;
const PLACEHOLDER_RE = /\uE000(\d+)\uE001/g;

export interface CitationIndex {
  byId: Map<string, number>;
  numbered: Array<{ source: ChatSource; number: number }>;
}

interface PlaceholderStore {
  source: string;
  values: Map<number, string>;
}

function createPlaceholderStore(source: string): PlaceholderStore {
  return { source, values: new Map() };
}

function replaceWithPlaceholder(store: PlaceholderStore, value: string): string {
  const id = store.values.size + 1;
  store.values.set(id, value);
  return `\uE000${id}\uE001`;
}

function restorePlaceholders(store: PlaceholderStore, text: string): string {
  return text.replace(PLACEHOLDER_RE, (_match, id: string) => store.values.get(Number(id)) ?? _match);
}

/** Protect escaped citation markers before the Markdown parser removes backslashes. */
export function prepareCitationSource(source: string): {
  source: string;
  restore: (text: string) => string;
} {
  const store = createPlaceholderStore(source);
  const protectSegment = (segment: string) =>
    segment.replace(ESCAPED_CITATION_RE, (match, slashes: string, id: string) => {
      if (slashes.length % 2 === 0) return match;
      return `${"\\".repeat(Math.max(0, slashes.length - 1))}${replaceWithPlaceholder(store, `[[${id}]]`)}`;
    });
  const protectLine = (line: string) => {
    let output = "";
    let cursor = 0;
    while (cursor < line.length) {
      if (line[cursor] !== "`") {
        const nextCode = line.indexOf("`", cursor);
        const end = nextCode < 0 ? line.length : nextCode;
        output += protectSegment(line.slice(cursor, end));
        cursor = end;
        continue;
      }
      let run = 1;
      while (line[cursor + run] === "`") run += 1;
      const marker = "`".repeat(run);
      const close = line.indexOf(marker, cursor + run);
      if (close < 0) {
        output += protectSegment(line.slice(cursor));
        break;
      }
      output += line.slice(cursor, close + run);
      cursor = close + run;
    }
    return output;
  };

  const lines = source.split("\n");
  const protectedLines: string[] = [];
  let fence: { char: string; length: number } | undefined;
  for (const line of lines) {
    const opening = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (!fence && opening) {
      fence = { char: opening[1][0], length: opening[1].length };
      protectedLines.push(line);
      continue;
    }
    if (fence) {
      const closing = /^\s{0,3}(`{3,}|~{3,})\s*$/.exec(line);
      if (closing && closing[1][0] === fence.char && closing[1].length >= fence.length) fence = undefined;
      protectedLines.push(line);
      continue;
    }
    protectedLines.push(protectLine(line));
  }
  store.source = protectedLines.join("\n");
  return {
    source: store.source,
    restore: (text) => restorePlaceholders(store, text),
  };
}

function collectInlineCitations(nodes: Inline[], visit: (text: string) => void): void {
  for (const node of nodes) {
    switch (node.type) {
      case "text":
        visit(node.text);
        break;
      case "strong":
      case "em":
      case "del":
        collectInlineCitations(node.children, visit);
        break;
      case "code":
      case "link":
      case "break":
        break;
    }
  }
}

function collectBlockCitations(block: Block, visit: (text: string) => void): void {
  switch (block.type) {
    case "heading":
    case "paragraph":
      collectInlineCitations(block.children, visit);
      break;
    case "list":
      for (const item of block.items) {
        for (const child of item.blocks) collectBlockCitations(child, visit);
      }
      break;
    case "blockquote":
      for (const child of block.children) collectBlockCitations(child, visit);
      break;
    case "table":
      for (const cell of block.header) collectInlineCitations(cell, visit);
      for (const row of block.rows) {
        for (const cell of row) collectInlineCitations(cell, visit);
      }
      break;
    case "code":
    case "hr":
      break;
  }
}

export function buildCitationIndex(source: string, sources: ChatSource[]): CitationIndex {
  const byId = new Map<string, number>();
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const visit = (text: string) => {
    for (const match of text.matchAll(CITATION_RE)) {
      const id = match[1];
      if (byId.has(id) || !sourceById.has(id)) continue;
      byId.set(id, byId.size + 1);
    }
  };
  for (const block of parseMarkdown(source)) collectBlockCitations(block, visit);
  return {
    byId,
    numbered: [...byId.entries()]
      .sort((left, right) => left[1] - right[1])
      .flatMap(([id, number]) => {
        const source = sourceById.get(id);
        return source ? [{ source, number }] : [];
      }),
  };
}

export function inlinePlainText(nodes: Inline[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case "text":
          return node.text;
        case "strong":
        case "em":
        case "del":
          return inlinePlainText(node.children);
        case "code":
          return node.text;
        case "link":
          return inlinePlainText(node.children);
        case "break":
          return "\n";
      }
    })
    .join("");
}

function sourceDate(source: ChatSource): string {
  if (!source.publishedAt) return "发布日期未知";
  if (/^\d{4}-\d{2}-\d{2}$/.test(source.publishedAt)) return source.publishedAt;
  const date = new Date(source.publishedAt);
  if (Number.isNaN(date.getTime())) return source.publishedAt;
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function sourceDomain(source: ChatSource): string {
  try {
    return new URL(source.url).hostname;
  } catch {
    return source.domain;
  }
}

export interface CitationRenderOptions {
  index: CitationIndex;
  sources: ChatSource[];
  onOpenSource: (source: ChatSource) => void;
  restore?: (text: string) => string;
  streaming?: boolean;
}

/** Render only complete, known markers; an unfinished trailing marker stays buffered. */
export function renderCitationText(
  text: string,
  options: CitationRenderOptions,
): ReactNode[] {
  const output: ReactNode[] = [];
  let key = 0;
  const renderChunk = (chunk: string) => {
    let cursor = 0;
    const pushText = (value: string) => {
      if (value) output.push(<Fragment key={`text-${key++}`}>{value}</Fragment>);
    };
    while (cursor < chunk.length) {
      const start = chunk.indexOf("[[", cursor);
      if (start < 0) {
        pushText(chunk.slice(cursor));
        break;
      }
      pushText(chunk.slice(cursor, start));
      const close = chunk.indexOf("]]", start + 2);
      if (close < 0) {
        // Streaming buffers an unfinished marker; a terminal malformed marker
        // remains visible as inert text instead of disappearing forever.
        if (!options.streaming) pushText(chunk.slice(start));
        break;
      }
      const id = chunk.slice(start + 2, close);
      const number = options.index.byId.get(id);
      const source = options.sources.find((candidate) => candidate.id === id);
      if (number === undefined || !source) {
        pushText(chunk.slice(start, close + 2));
      } else {
        output.push(
          <span className="chat-citation-wrap" key={`citation-${key++}`}>
            <button
              type="button"
              className="chat-citation"
              aria-label={`来源 ${number}：${source.title}，${sourceDomain(source)}，${sourceDate(source)}`}
              onClick={() => options.onOpenSource(source)}
            >
              {number}
            </button>
            <span className="chat-citation-preview" role="tooltip" aria-hidden="true">
              <strong>{source.title}</strong>
              <span>{sourceDomain(source)} · {sourceDate(source)}</span>
            </span>
          </span>,
        );
      }
      cursor = close + 2;
    }
  };

  for (const part of text.split(/(\uE000\d+\uE001)/g)) {
    const placeholder = /^\uE000(\d+)\uE001$/.exec(part);
    if (placeholder) {
      output.push(<Fragment key={`escaped-${key++}`}>{options.restore?.(part) ?? part}</Fragment>);
    } else {
      renderChunk(part);
    }
  }
  return output;
}

function findClosingBracket(text: string, start: number): number {
  let depth = 0;
  for (let index = start; index < text.length; index += 1) {
    if (text[index] === "\\") {
      index += 1;
      continue;
    }
    if (text[index] === "[") depth += 1;
    if (text[index] === "]" && --depth === 0) return index;
  }
  return -1;
}

function findClosingParen(text: string, start: number): number {
  let depth = 0;
  for (let index = start; index < text.length; index += 1) {
    if (text[index] === "\\") {
      index += 1;
      continue;
    }
    if (text[index] === "(") depth += 1;
    if (text[index] === ")" && --depth === 0) return index;
  }
  return -1;
}

/** Protect fenced/inline code and link syntax so copied citations match rendered text. */
function protectCodeAndLinks(source: string): { source: string; store: PlaceholderStore } {
  const store = createPlaceholderStore(source);
  const lines = source.split("\n");
  const protectedLines: string[] = [];
  let fence: { char: string; length: number } | undefined;
  for (const line of lines) {
    const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (!fence && marker) {
      fence = { char: marker[1][0], length: marker[1].length };
      protectedLines.push(replaceWithPlaceholder(store, line));
      continue;
    }
    if (fence) {
      const close = /^\s{0,3}(`{3,}|~{3,})\s*$/.exec(line);
      if (close && close[1][0] === fence.char && close[1].length >= fence.length) fence = undefined;
      protectedLines.push(replaceWithPlaceholder(store, line));
      continue;
    }
    protectedLines.push(line);
  }
  let text = protectedLines.join("\n");
  let output = "";
  let cursor = 0;
  while (cursor < text.length) {
    if (text[cursor] === "`") {
      let run = 1;
      while (text[cursor + run] === "`") run += 1;
      const marker = "`".repeat(run);
      const close = text.indexOf(marker, cursor + run);
      if (close >= 0) {
        output += replaceWithPlaceholder(store, text.slice(cursor, close + run));
        cursor = close + run;
        continue;
      }
    }
    if (text[cursor] === "<") {
      const close = text.indexOf(">", cursor + 1);
      if (close > cursor + 1 && /^<?https?:\/\//i.test(text.slice(cursor + 1, close).trim())) {
        output += replaceWithPlaceholder(store, text.slice(cursor, close + 1));
        cursor = close + 1;
        continue;
      }
    }
    if (text[cursor] === "[") {
      const labelEnd = findClosingBracket(text, cursor);
      if (labelEnd >= 0 && text[labelEnd + 1] === "(") {
        const hrefEnd = findClosingParen(text, labelEnd + 1);
        if (hrefEnd >= 0) {
          output += replaceWithPlaceholder(store, text.slice(cursor, hrefEnd + 1));
          cursor = hrefEnd + 1;
          continue;
        }
      }
    }
    output += text[cursor];
    cursor += 1;
  }
  return { source: output, store };
}

export function expandChatCitations(source: string, sources: ChatSource[]): string {
  const prepared = prepareCitationSource(source);
  const index = buildCitationIndex(prepared.source, sources);
  const protectedResult = protectCodeAndLinks(prepared.source);
  const expanded = protectedResult.source.replace(CITATION_RE, (match, id: string) => {
    const number = index.byId.get(id);
    return number === undefined ? match : `[${number}]`;
  });
  const references = index.numbered.map(
    ({ source, number }) => `[${number}] ${source.title} — ${source.url}`,
  );
  const restored = restorePlaceholders(protectedResult.store, expanded);
  return [prepared.restore(restored), ...references].join("\n\n");
}
