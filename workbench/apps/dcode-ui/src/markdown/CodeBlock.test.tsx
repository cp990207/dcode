import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CodeBlock } from "./CodeBlock";

function render(text: string, lang = "ts", closed = true) {
  return renderToStaticMarkup(
    <CodeBlock block={{ type: "code", lang, text, closed }} />,
  );
}

describe("CodeBlock", () => {
  it("renders the language banner and copy action", () => {
    const html = render("const ok = true;");
    expect(html).toContain("md-code-banner");
    expect(html).toContain(">ts<");
    expect(html).toContain(">1 行<");
    expect(html).toContain(">复制<");
    expect(html).not.toContain("md-code-toggle");
  });

  it("collapses a long closed block and exposes an expand button", () => {
    const text = Array.from({ length: 45 }, (_, index) => `line ${index}`).join("\n");
    const html = render(text);
    expect(html).toContain("md-code is-collapsed");
    expect(html).toContain('line <span class="tok-number">0</span>');
    expect(html).not.toContain('line <span class="tok-number">44</span>');
    expect(html).toContain("展开全部（45 行");
  });

  it("does not collapse while the block is still streaming", () => {
    const text = Array.from({ length: 45 }, (_, index) => `line ${index}`).join("\n");
    const html = render(text, "ts", false);
    expect(html).not.toContain("is-collapsed");
    expect(html).toContain('line <span class="tok-number">44</span>');
    expect(html).not.toContain("md-code-toggle");
    expect(html).toContain("生成中…");
    expect(html).toContain("disabled");
  });

  it("uses a character summary for very long single-line code", () => {
    const html = render("x".repeat(8001), "text");
    expect(html).toContain("展开全部（8001 字符）");
  });

  it("renders an empty block without a toggle", () => {
    const html = render("", "");
    expect(html).toContain(">text<");
    expect(html).toContain(">0 行<");
    expect(html).not.toContain("md-code-toggle");
  });

  it("highlights tokens and escapes raw HTML inside code", () => {
    const html = render("const x = \"<script>\";", "ts");
    expect(html).toContain("tok-keyword");
    expect(html).toContain("tok-string");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("leaves unknown languages as plain text", () => {
    const html = render("const x = 1;", "unknown-lang");
    expect(html).not.toContain("tok-keyword");
    expect(html).toContain("const x = 1;");
  });
});
