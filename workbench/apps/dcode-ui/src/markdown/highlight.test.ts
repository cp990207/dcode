import { describe, expect, it } from "vitest";
import { highlightCode, type CodeToken } from "./highlight";

function textOf(tokens: CodeToken[]): string {
  return tokens.map((token) => token.text).join("");
}

function kinds(tokens: CodeToken[]): string[] {
  return tokens.map((token) => token.kind);
}

describe("syntax highlighting", () => {
  it("preserves every character in TypeScript code", () => {
    const code = [
      "const message: string = \"hello\"; // note",
      "function greet(name: string) {",
      "  return 42;",
      "}",
      "console.log(greet(\"world\"));",
    ].join("\n");
    const tokens = highlightCode(code, "typescript");

    expect(textOf(tokens)).toBe(code);
    expect(tokens).toContainEqual({ kind: "keyword", text: "const" });
    expect(tokens).toContainEqual({ kind: "type", text: "string" });
    expect(tokens).toContainEqual({ kind: "string", text: "\"hello\"" });
    expect(tokens).toContainEqual({ kind: "comment", text: "// note" });
    expect(tokens).toContainEqual({ kind: "function", text: "greet" });
    expect(tokens).toContainEqual({ kind: "number", text: "42" });
    expect(tokens).toContainEqual({ kind: "builtin", text: "console" });
    expect(tokens).toContainEqual({ kind: "function", text: "log" });
  });

  it("highlights literals and properties", () => {
    const code = "const ok = true;\nconst value = state.count;";
    const tokens = highlightCode(code, "ts");
    expect(tokens).toContainEqual({ kind: "literal", text: "true" });
    expect(tokens).toContainEqual({ kind: "property", text: "count" });
  });

  it("highlights JSON without losing characters", () => {
    const code = "{\"name\":\"dcode\",\"ok\":true,\"count\":3}";
    const tokens = highlightCode(code, "json");
    expect(textOf(tokens)).toBe(code);
    expect(tokens).toContainEqual({ kind: "string", text: "\"name\"" });
    expect(tokens).toContainEqual({ kind: "literal", text: "true" });
    expect(tokens).toContainEqual({ kind: "number", text: "3" });
  });

  it("highlights CSS properties, selectors and numbers", () => {
    const code = "@media (min-width: 40rem) {\n.card { color: #ff0000; padding: 12px; }\n}";
    const tokens = highlightCode(code, "css");
    expect(textOf(tokens)).toBe(code);
    expect(tokens).toContainEqual({ kind: "keyword", text: "@media" });
    expect(tokens).toContainEqual({ kind: "tag", text: "card" });
    expect(tokens).toContainEqual({ kind: "property", text: "color" });
    expect(tokens).toContainEqual({ kind: "number", text: "#ff0000" });
    expect(tokens).toContainEqual({ kind: "number", text: "12px" });
  });

  it("highlights HTML tags, attributes and entities", () => {
    const code = "<div class=\"card\" data-id=\"1\">Hello &amp;</div>";
    const tokens = highlightCode(code, "html");
    expect(textOf(tokens)).toBe(code);
    expect(tokens).toContainEqual({ kind: "tag", text: "div" });
    expect(tokens).toContainEqual({ kind: "attr", text: "class" });
    expect(tokens).toContainEqual({ kind: "string", text: "\"card\"" });
    expect(tokens).toContainEqual({ kind: "literal", text: "&amp;" });
    expect(tokens).toContainEqual({ kind: "plain", text: "Hello " });
  });

  it("highlights shell builtins, flags and variables", () => {
    const code = [
      "#!/usr/bin/env bash",
      "set -euo pipefail",
      "name=\"dcode\"",
      "echo $name | grep dcode",
    ].join("\n");
    const tokens = highlightCode(code, "bash");
    expect(textOf(tokens)).toBe(code);
    expect(tokens).toContainEqual({ kind: "comment", text: "#!/usr/bin/env bash" });
    expect(tokens).toContainEqual({ kind: "builtin", text: "set" });
    expect(tokens).toContainEqual({ kind: "attr", text: "-euo" });
    expect(tokens).toContainEqual({ kind: "string", text: "\"dcode\"" });
    expect(tokens).toContainEqual({ kind: "variable", text: "$name" });
    expect(tokens).toContainEqual({ kind: "builtin", text: "echo" });
    expect(tokens).toContainEqual({ kind: "builtin", text: "grep" });
  });

  it("highlights Python decorators, definitions and builtins", () => {
    const code = [
      "@decorator",
      "def greet(name: str) -> int:",
      "    # note",
      "    return 42",
    ].join("\n");
    const tokens = highlightCode(code, "python");
    expect(textOf(tokens)).toBe(code);
    expect(tokens).toContainEqual({ kind: "function", text: "decorator" });
    expect(tokens).toContainEqual({ kind: "keyword", text: "def" });
    expect(tokens).toContainEqual({ kind: "function", text: "greet" });
    expect(tokens).toContainEqual({ kind: "builtin", text: "str" });
    expect(tokens).toContainEqual({ kind: "comment", text: "# note" });
    expect(tokens).toContainEqual({ kind: "number", text: "42" });
  });

  it("falls back to plain text for unknown languages", () => {
    const code = "some => unknown { language }";
    const tokens = highlightCode(code, "brainfuck");
    expect(tokens).toEqual([{ kind: "plain", text: code }]);
  });

  it("keeps unclosed strings and comments as single tokens", () => {
    const stringCode = "const value = \"unterminated";
    const stringTokens = highlightCode(stringCode, "ts");
    expect(textOf(stringTokens)).toBe(stringCode);
    expect(stringTokens.at(-1)).toEqual({ kind: "string", text: "\"unterminated" });

    const commentCode = "// trailing comment";
    const commentTokens = highlightCode(commentCode, "ts");
    expect(commentTokens).toEqual([{ kind: "comment", text: commentCode }]);
  });

  it("preserves unicode and emoji", () => {
    const code = "const 名称 = \"中文🚀\";";
    const tokens = highlightCode(code, "ts");
    expect(textOf(tokens)).toBe(code);
    expect(tokens).toContainEqual({ kind: "string", text: "\"中文🚀\"" });
  });

  it("returns no tokens for empty input", () => {
    expect(highlightCode("", "ts")).toEqual([]);
  });

  it("does not drop characters on mixed samples", () => {
    const samples: Array<[string, string]> = [
      ["ts", "const x = `a ${b}`;\n// c\n"],
      ["json", "{\"a\":[1,2,3],\"b\":null}"],
      ["css", "a::before { content: \"x\"; margin: -1px; }"],
      ["html", "<!-- c --><input disabled value='x' />"],
      ["bash", "if [ -f \"$file\" ]; then cat \"$file\"; fi"],
      ["python", "'''doc'''\nx = [i for i in range(3)]\n"],
    ];
    for (const [language, code] of samples) {
      const tokens = highlightCode(code, language);
      expect(textOf(tokens), language).toBe(code);
      expect(kinds(tokens).length).toBeGreaterThan(0);
    }
  });
});
