import { normalizeLanguage } from "./codeMeta";

export type TokenKind =
  | "plain"
  | "keyword"
  | "string"
  | "number"
  | "comment"
  | "function"
  | "type"
  | "property"
  | "tag"
  | "attr"
  | "operator"
  | "punctuation"
  | "literal"
  | "variable"
  | "builtin";

export interface CodeToken {
  kind: TokenKind;
  text: string;
}

const TS_KEYWORDS = new Set([
  "abstract", "as", "async", "await", "break", "case", "catch", "class", "const",
  "continue", "declare", "default", "delete", "do", "else", "enum", "export",
  "extends", "finally", "for", "from", "function", "get", "if", "implements",
  "import", "in", "infer", "instanceof", "interface", "is", "keyof", "let",
  "namespace", "new", "of", "private", "protected", "public", "readonly",
  "return", "satisfies", "set", "static", "switch", "throw", "try", "type",
  "typeof", "var", "void", "while", "with", "yield",
]);

const TS_LITERALS = new Set(["true", "false", "null", "undefined", "NaN", "Infinity"]);

const TS_TYPES = new Set([
  "any", "bigint", "boolean", "never", "number", "object", "string", "symbol",
  "unknown", "void",
]);

const JS_BUILTINS = new Set([
  "Array", "Boolean", "Date", "Error", "JSON", "Map", "Math", "Number",
  "Object", "Promise", "Proxy", "RegExp", "Set", "String", "Symbol",
  "WeakMap", "WeakSet", "console", "document", "exports", "globalThis",
  "module", "process", "require", "window",
]);

const PY_KEYWORDS = new Set([
  "False", "None", "True", "and", "as", "assert", "async", "await", "break",
  "case", "class", "continue", "def", "del", "elif", "else", "except",
  "finally", "for", "from", "global", "if", "import", "in", "is", "lambda",
  "match", "nonlocal", "not", "or", "pass", "raise", "return", "try", "while",
  "with", "yield",
]);

const PY_LITERALS = new Set(["True", "False", "None"]);

const PY_BUILTINS = new Set([
  "Exception", "ValueError", "TypeError", "RuntimeError", "bool", "bytes",
  "dict", "enumerate", "filter", "float", "frozenset", "int", "isinstance",
  "len", "list", "map", "max", "min", "object", "open", "print", "range",
  "reversed", "self", "set", "sorted", "str", "sum", "super", "tuple", "zip",
]);

const BASH_KEYWORDS = new Set([
  "case", "do", "done", "elif", "else", "esac", "fi", "for", "function",
  "if", "in", "select", "then", "until", "while",
]);

const BASH_BUILTINS = new Set([
  "alias", "awk", "bash", "break", "cat", "cd", "chmod", "chown", "continue",
  "cp", "curl", "echo", "exec", "exit", "export", "find", "git", "grep",
  "head", "kill", "ln", "local", "ls", "mkdir", "mv", "node", "npm", "pnpm",
  "printf", "ps", "pwd", "read", "return", "rm", "sed", "set", "shift",
  "sleep", "sort", "source", "tail", "tar", "touch", "trap", "unset", "wc",
  "xargs",
]);

const C_OPERATORS = [
  ">>>=", "**=", "<<=", ">>=", "&&=", "||=", "??=", "===", "!==", "...",
  ">>>", "=>", "==", "!=", "<=", ">=", "&&", "||", "??", "?.", "**", "++",
  "--", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<", ">>",
];

const PY_OPERATORS = [
  "**=", "//=", ">>=", "<<=", "==", "!=", "<=", ">=", ":=", "->", "+=", "-=",
  "*=", "/=", "%=", "&=", "|=", "^=", "**", "//", "<<", ">>",
];

const CSS_OPERATORS = ["~=", "|=", "^=", "$=", "*=", "=>"];

function isDigit(char: string | undefined): boolean {
  return char !== undefined && char >= "0" && char <= "9";
}

function isSpace(char: string | undefined): boolean {
  return char !== undefined && /\s/.test(char);
}

function isIdentStart(char: string | undefined): boolean {
  return char !== undefined && /[A-Za-z_$]/.test(char);
}

function isIdentPart(char: string | undefined): boolean {
  return char !== undefined && /[A-Za-z0-9_$]/.test(char);
}

function makeSink() {
  const tokens: CodeToken[] = [];
  return {
    tokens,
    push(kind: TokenKind, text: string) {
      if (!text) return;
      const last = tokens[tokens.length - 1];
      if (last && last.kind === kind) last.text += text;
      else tokens.push({ kind, text });
    },
  };
}

function scanQuoted(code: string, start: number, quote: string, allowNewline: boolean): number {
  let index = start + 1;
  while (index < code.length) {
    const char = code[index];
    if (char === "\\") {
      index += 2;
      continue;
    }
    if (char === quote) return index + 1;
    if (!allowNewline && char === "\n") return index;
    index += 1;
  }
  return index;
}

function scanTriple(code: string, start: number, quote: string): number {
  const marker = quote.repeat(3);
  const end = code.indexOf(marker, start + 3);
  return end < 0 ? code.length : end + 3;
}

function prevSignificant(code: string, start: number): string {
  let index = start - 1;
  while (index >= 0 && isSpace(code[index])) index -= 1;
  return index >= 0 ? code[index] : "";
}

function nextSignificant(code: string, start: number): string {
  let index = start;
  while (index < code.length && isSpace(code[index])) index += 1;
  return index < code.length ? code[index] : "";
}

function matchOperator(code: string, start: number, operators: string[]): string | undefined {
  for (const operator of operators) {
    if (code.startsWith(operator, start)) return operator;
  }
  return undefined;
}

function lastWord(tokens: CodeToken[]): string {
  for (let index = tokens.length - 1; index >= 0; index -= 1) {
    const text = tokens[index].text.trim();
    if (text) return text;
  }
  return "";
}

interface CLikeConfig {
  keywords: Set<string>;
  literals: Set<string>;
  builtins: Set<string>;
  types: Set<string>;
  lineComments: boolean;
  blockComments: boolean;
  templates: boolean;
  singleQuotes: boolean;
}

function scanCLike(code: string, config: CLikeConfig): CodeToken[] {
  const { tokens, push } = makeSink();
  let index = 0;

  while (index < code.length) {
    const char = code[index];

    if (isSpace(char)) {
      const start = index;
      while (index < code.length && isSpace(code[index])) index += 1;
      push("plain", code.slice(start, index));
      continue;
    }

    if (config.lineComments && char === "/" && code[index + 1] === "/") {
      const start = index;
      index += 2;
      while (index < code.length && code[index] !== "\n") index += 1;
      push("comment", code.slice(start, index));
      continue;
    }

    if (config.blockComments && char === "/" && code[index + 1] === "*") {
      const start = index;
      const end = code.indexOf("*/", index + 2);
      index = end < 0 ? code.length : end + 2;
      push("comment", code.slice(start, index));
      continue;
    }

    if ((config.singleQuotes && char === "'") || char === '"') {
      const end = scanQuoted(code, index, char, false);
      push("string", code.slice(index, end));
      index = end;
      continue;
    }

    if (config.templates && char === "`") {
      const end = scanQuoted(code, index, "`", true);
      push("string", code.slice(index, end));
      index = end;
      continue;
    }

    if (isDigit(char) || (char === "." && isDigit(code[index + 1]))) {
      const match = /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.[\d_]*)?(?:[eE][+-]?\d+)?n?)/.exec(
        code.slice(index),
      );
      if (match) {
        push("number", match[0]);
        index += match[0].length;
        continue;
      }
    }

    if (isIdentStart(char)) {
      const start = index;
      index += 1;
      while (index < code.length && isIdentPart(code[index])) index += 1;
      const word = code.slice(start, index);
      const previous = prevSignificant(code, start);
      const next = nextSignificant(code, index);

      let kind: TokenKind = "plain";
      if (config.keywords.has(word)) kind = "keyword";
      else if (config.literals.has(word)) kind = "literal";
      else if (config.builtins.has(word)) kind = "builtin";
      else if (config.types.has(word)) kind = "type";
      else if (next === "(") kind = "function";
      else if (previous === ".") kind = "property";
      else if (/^[A-Z]/.test(word)) kind = "type";

      push(kind, word);
      continue;
    }

    const operator = matchOperator(code, index, C_OPERATORS);
    if (operator) {
      push("operator", operator);
      index += operator.length;
      continue;
    }

    if ("{}()[];,.:".includes(char)) {
      push("punctuation", char);
      index += 1;
      continue;
    }

    push("plain", char);
    index += 1;
  }

  return tokens;
}

function scanJson(code: string): CodeToken[] {
  return scanCLike(code, {
    keywords: new Set(),
    literals: new Set(["true", "false", "null"]),
    builtins: new Set(),
    types: new Set(),
    lineComments: false,
    blockComments: false,
    templates: false,
    singleQuotes: false,
  });
}

function scanCss(code: string): CodeToken[] {
  const { tokens, push } = makeSink();
  let index = 0;

  while (index < code.length) {
    const char = code[index];

    if (isSpace(char)) {
      const start = index;
      while (index < code.length && isSpace(code[index])) index += 1;
      push("plain", code.slice(start, index));
      continue;
    }

    if (char === "/" && code[index + 1] === "*") {
      const start = index;
      const end = code.indexOf("*/", index + 2);
      index = end < 0 ? code.length : end + 2;
      push("comment", code.slice(start, index));
      continue;
    }

    if (char === "'" || char === '"') {
      const end = scanQuoted(code, index, char, false);
      push("string", code.slice(index, end));
      index = end;
      continue;
    }

    if (char === "@") {
      const start = index;
      index += 1;
      while (index < code.length && /[A-Za-z0-9_-]/.test(code[index])) index += 1;
      push("keyword", code.slice(start, index));
      continue;
    }

    if (char === "#") {
      const start = index;
      index += 1;
      while (index < code.length && /[0-9a-fA-F]/.test(code[index])) index += 1;
      if (index > start + 1) {
        push("number", code.slice(start, index));
        continue;
      }
      push("punctuation", "#");
      continue;
    }

    if (isDigit(char) || ((char === "." || char === "-") && isDigit(code[index + 1]))) {
      const match = /^-?(?:\d*\.?\d+)(?:[eE][+-]?\d+)?(?:%|[a-zA-Z]+)?/.exec(
        code.slice(index),
      );
      if (match) {
        push("number", match[0]);
        index += match[0].length;
        continue;
      }
    }

    if (isIdentStart(char) || (char === "-" && isIdentStart(code[index + 1]))) {
      const start = index;
      index += 1;
      while (index < code.length && /[A-Za-z0-9_-]/.test(code[index])) index += 1;
      const word = code.slice(start, index);
      const previous = prevSignificant(code, start);
      const next = nextSignificant(code, index);

      let kind: TokenKind = "plain";
      if (word.startsWith("--")) kind = "variable";
      else if (word === "important" && previous === "!") kind = "keyword";
      else if (next === ":") kind = "property";
      else if (next === "(") kind = "function";
      else if (previous === "." || previous === "#") kind = "tag";
      else if (/^[A-Z]/.test(word)) kind = "type";

      push(kind, word);
      continue;
    }

    const operator = matchOperator(code, index, CSS_OPERATORS);
    if (operator) {
      push("operator", operator);
      index += operator.length;
      continue;
    }

    if ("{}();:,".includes(char)) {
      push("punctuation", char);
      index += 1;
      continue;
    }

    if ("=><!+~*|".includes(char)) {
      push("operator", char);
      index += 1;
      continue;
    }

    push("plain", char);
    index += 1;
  }

  return tokens;
}

function scanHtml(code: string): CodeToken[] {
  const { tokens, push } = makeSink();
  let index = 0;

  while (index < code.length) {
    if (code.startsWith("<!--", index)) {
      const end = code.indexOf("-->", index + 4);
      const next = end < 0 ? code.length : end + 3;
      push("comment", code.slice(index, next));
      index = next;
      continue;
    }

    if (code[index] === "<") {
      if (code.startsWith("<!", index)) {
        const end = code.indexOf(">", index + 2);
        const next = end < 0 ? code.length : end + 1;
        push("keyword", code.slice(index, next));
        index = next;
        continue;
      }

      const isClosing = code[index + 1] === "/";
      push("punctuation", isClosing ? "</" : "<");
      index += isClosing ? 2 : 1;

      while (index < code.length && isSpace(code[index])) {
        push("plain", code[index]);
        index += 1;
      }

      const tagStart = index;
      while (index < code.length && /[A-Za-z0-9:-]/.test(code[index])) index += 1;
      if (index > tagStart) push("tag", code.slice(tagStart, index));

      while (index < code.length) {
        const char = code[index];
        if (isSpace(char)) {
          const start = index;
          while (index < code.length && isSpace(code[index])) index += 1;
          push("plain", code.slice(start, index));
          continue;
        }
        if (char === ">") {
          push("punctuation", ">");
          index += 1;
          break;
        }
        if (char === "/" && code[index + 1] === ">") {
          push("punctuation", "/>");
          index += 2;
          break;
        }
        if (char === "=") {
          push("operator", "=");
          index += 1;
          continue;
        }
        if (char === '"' || char === "'") {
          const end = scanQuoted(code, index, char, true);
          push("string", code.slice(index, end));
          index = end;
          continue;
        }
        const attrStart = index;
        while (
          index < code.length &&
          !isSpace(code[index]) &&
          !">=/'".includes(code[index])
        ) {
          index += 1;
        }
        if (index > attrStart) push("attr", code.slice(attrStart, index));
        else {
          push("plain", char);
          index += 1;
        }
      }
      continue;
    }

    if (code[index] === "&") {
      const match = /^&[A-Za-z0-9#]+;/.exec(code.slice(index));
      if (match) {
        push("literal", match[0]);
        index += match[0].length;
        continue;
      }
    }

    const start = index;
    while (index < code.length && code[index] !== "<" && code[index] !== "&") index += 1;
    if (index === start) {
      push("plain", code[index]);
      index += 1;
    } else {
      push("plain", code.slice(start, index));
    }
  }

  return tokens;
}

function scanBash(code: string): CodeToken[] {
  const { tokens, push } = makeSink();
  let index = 0;

  while (index < code.length) {
    const char = code[index];

    if (isSpace(char)) {
      const start = index;
      while (index < code.length && isSpace(code[index])) index += 1;
      push("plain", code.slice(start, index));
      continue;
    }

    if (char === "#") {
      const start = index;
      while (index < code.length && code[index] !== "\n") index += 1;
      push("comment", code.slice(start, index));
      continue;
    }

    if (char === "'" || char === '"') {
      const end = scanQuoted(code, index, char, true);
      push("string", code.slice(index, end));
      index = end;
      continue;
    }

    if (char === "$") {
      const start = index;
      index += 1;
      if (code[index] === "{") {
        const end = code.indexOf("}", index + 1);
        index = end < 0 ? code.length : end + 1;
      } else {
        while (index < code.length && /[A-Za-z0-9_?$#@!*-]/.test(code[index])) index += 1;
      }
      push("variable", code.slice(start, index));
      continue;
    }

    if (isDigit(char)) {
      if (code[index + 1] === ">") {
        push("operator", code.slice(index, index + 2));
        index += 2;
        continue;
      }
      const start = index;
      while (index < code.length && isDigit(code[index])) index += 1;
      push("number", code.slice(start, index));
      continue;
    }

    if (char === "-" && /[A-Za-z-]/.test(code[index + 1] ?? "")) {
      const start = index;
      index += 1;
      while (index < code.length && /[A-Za-z0-9-]/.test(code[index])) index += 1;
      push("attr", code.slice(start, index));
      continue;
    }

    if (isIdentStart(char) || char === "/" || char === ".") {
      const start = index;
      while (index < code.length && /[A-Za-z0-9_./:@%~+-]/.test(code[index])) index += 1;
      const word = code.slice(start, index);
      const last = lastWord(tokens);
      let kind: TokenKind = "plain";
      if (BASH_KEYWORDS.has(word)) kind = "keyword";
      else if (BASH_BUILTINS.has(word)) kind = "builtin";
      else if (last === "function") kind = "function";
      push(kind, word);
      continue;
    }

    if ("|&;<>=".includes(char)) {
      const start = index;
      index += 1;
      while (index < code.length && "|&;<>".includes(code[index])) index += 1;
      push("operator", code.slice(start, index));
      continue;
    }

    if ("(){}[]".includes(char)) {
      push("punctuation", char);
      index += 1;
      continue;
    }

    push("plain", char);
    index += 1;
  }

  return tokens;
}

function scanPython(code: string): CodeToken[] {
  const { tokens, push } = makeSink();
  let index = 0;

  while (index < code.length) {
    const char = code[index];

    if (isSpace(char)) {
      const start = index;
      while (index < code.length && isSpace(code[index])) index += 1;
      push("plain", code.slice(start, index));
      continue;
    }

    if (char === "#") {
      const start = index;
      while (index < code.length && code[index] !== "\n") index += 1;
      push("comment", code.slice(start, index));
      continue;
    }

    if (char === "'" || char === '"' || /[rRbBuUfF]/.test(char)) {
      const match = /^(?:[rRbBuUfF]{1,2})?('''|"""|'|")/.exec(code.slice(index));
      if (match) {
        const quote = match[1];
        const prefixLength = match[0].length - quote.length;
        const start = index;
        const end =
          quote.length === 3
            ? scanTriple(code, index + prefixLength, quote[0])
            : scanQuoted(code, index + prefixLength, quote, true);
        push("string", code.slice(start, end));
        index = end;
        continue;
      }
    }

    if (isDigit(char)) {
      const match = /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.[\d_]*)?(?:[eE][+-]?\d+)?[jJ]?)/.exec(
        code.slice(index),
      );
      if (match) {
        push("number", match[0]);
        index += match[0].length;
        continue;
      }
    }

    if (isIdentStart(char)) {
      const start = index;
      index += 1;
      while (index < code.length && /[A-Za-z0-9_]/.test(code[index])) index += 1;
      const word = code.slice(start, index);
      const previous = prevSignificant(code, start);
      const last = lastWord(tokens);
      let kind: TokenKind = "plain";
      if (PY_KEYWORDS.has(word)) kind = "keyword";
      else if (PY_LITERALS.has(word)) kind = "literal";
      else if (PY_BUILTINS.has(word)) kind = "builtin";
      else if (last === "def" || previous === "@") kind = "function";
      else if (last === "class") kind = "type";
      else if (/^[A-Z]/.test(word)) kind = "type";
      push(kind, word);
      continue;
    }

    const operator = matchOperator(code, index, PY_OPERATORS);
    if (operator) {
      push("operator", operator);
      index += operator.length;
      continue;
    }

    if ("+-*/%=<>!&|^~@".includes(char)) {
      push("operator", char);
      index += 1;
      continue;
    }

    if ("(){}[],.:;".includes(char)) {
      push("punctuation", char);
      index += 1;
      continue;
    }

    push("plain", char);
    index += 1;
  }

  return tokens;
}

export function highlightCode(code: string, language?: string): CodeToken[] {
  if (!code) return [];
  const lang = normalizeLanguage(language);

  switch (lang) {
    case "ts":
    case "tsx":
    case "js":
    case "jsx":
      return scanCLike(code, {
        keywords: TS_KEYWORDS,
        literals: TS_LITERALS,
        builtins: JS_BUILTINS,
        types: TS_TYPES,
        lineComments: true,
        blockComments: true,
        templates: true,
        singleQuotes: true,
      });
    case "json":
      return scanJson(code);
    case "css":
    case "scss":
      return scanCss(code);
    case "html":
      return scanHtml(code);
    case "bash":
      return scanBash(code);
    case "python":
      return scanPython(code);
    default:
      return [{ kind: "plain", text: code }];
  }
}
