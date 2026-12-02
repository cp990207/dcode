const LANGUAGE_ALIASES: Record<string, string> = {
  ts: "ts",
  typescript: "ts",
  js: "js",
  javascript: "js",
  jsx: "jsx",
  tsx: "tsx",
  json: "json",
  bash: "bash",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  py: "python",
  python: "python",
  html: "html",
  css: "css",
  scss: "scss",
  md: "markdown",
  markdown: "markdown",
  yml: "yaml",
  yaml: "yaml",
  sql: "sql",
  go: "go",
  rust: "rust",
  rs: "rust",
  java: "java",
  c: "c",
  cpp: "cpp",
  "c++": "cpp",
  csharp: "csharp",
  cs: "csharp",
  diff: "diff",
  patch: "diff",
};

const COLLAPSE_LINES = 40;
const COLLAPSE_CHARS = 8000;
const PREVIEW_LINES = 12;
const PREVIEW_CHARS = 2000;

export interface CodeBlockMeta {
  language: string;
  lines: number;
  chars: number;
  long: boolean;
  preview: string;
  hiddenLines: number;
}

export function normalizeLanguage(lang?: string): string {
  const value = (lang ?? "").trim().toLowerCase();
  if (!value) return "text";
  return LANGUAGE_ALIASES[value] ?? value.slice(0, 16);
}

export function codeBlockMeta(text: string, lang?: string): CodeBlockMeta {
  const normalized = text.replace(/\r\n?/g, "\n");
  const allLines = normalized.split("\n");
  const lines = normalized.length === 0 ? 0 : allLines.length;
  const long = lines > COLLAPSE_LINES || normalized.length > COLLAPSE_CHARS;
  const preview = long
    ? allLines.slice(0, PREVIEW_LINES).join("\n").slice(0, PREVIEW_CHARS)
    : normalized;

  return {
    language: normalizeLanguage(lang),
    lines,
    chars: normalized.length,
    long,
    preview,
    hiddenLines: long ? Math.max(0, lines - PREVIEW_LINES) : 0,
  };
}
