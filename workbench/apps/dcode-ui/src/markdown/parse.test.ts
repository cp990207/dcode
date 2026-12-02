import { describe, expect, it } from "vitest";
import { isSafeHref, parseInline, parseMarkdown, type Block, type Inline } from "./parse";

function inlineText(nodes: Inline[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case "text":
        case "code":
          return node.text;
        case "break":
          return "\n";
        case "link":
        case "strong":
        case "em":
        case "del":
          return inlineText(node.children);
      }
    })
    .join("");
}

function collectLinks(blocks: Block[]): string[] {
  const links: string[] = [];
  const visitInline = (nodes: Inline[]) => {
    for (const node of nodes) {
      if (node.type === "link") {
        links.push(node.href);
        visitInline(node.children);
      } else if (node.type === "strong" || node.type === "em" || node.type === "del") {
        visitInline(node.children);
      }
    }
  };
  const visitBlocks = (items: Block[]) => {
    for (const block of items) {
      if (block.type === "paragraph" || block.type === "heading") visitInline(block.children);
      if (block.type === "blockquote") visitBlocks(block.children);
      if (block.type === "list") {
        for (const item of block.items) visitBlocks(item.blocks);
      }
      if (block.type === "table") {
        block.header.forEach(visitInline);
        block.rows.forEach((row) => row.forEach(visitInline));
      }
    }
  };
  visitBlocks(blocks);
  return links;
}

describe("markdown parsing", () => {
  it("parses headings, paragraphs and emphasis", () => {
    const blocks = parseMarkdown("# Title\n\nHello **world** and *now*.");

    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toMatchObject({ type: "heading", level: 1 });
    expect(inlineText((blocks[0] as Extract<Block, { type: "heading" }>).children)).toBe("Title");
    const paragraph = blocks[1] as Extract<Block, { type: "paragraph" }>;
    expect(paragraph.type).toBe("paragraph");
    expect(paragraph.children.map((node) => node.type)).toEqual([
      "text",
      "strong",
      "text",
      "em",
      "text",
    ]);
    expect(inlineText(paragraph.children)).toBe("Hello world and now.");
  });

  it("keeps a C# heading hash when there is no separating space", () => {
    const blocks = parseMarkdown("# C#");
    expect(inlineText((blocks[0] as Extract<Block, { type: "heading" }>).children)).toBe("C#");
  });

  it("parses fenced code with language and preserves content", () => {
    const blocks = parseMarkdown("```ts\nconst a = 1;\nconsole.log(a);\n```");
    expect(blocks[0]).toEqual({
      type: "code",
      lang: "ts",
      text: "const a = 1;\nconsole.log(a);",
      closed: true,
    });
  });

  it("keeps an unclosed fence as a code block while streaming", () => {
    const blocks = parseMarkdown("```js\nconst value = 1");
    expect(blocks[0]).toMatchObject({ type: "code", lang: "js", closed: false });
    expect((blocks[0] as Extract<Block, { type: "code" }>).text).toBe("const value = 1");
  });

  it("parses unordered lists with nested ordered lists", () => {
    const blocks = parseMarkdown("- one\n- two\n  1. nested\n  2. next");
    expect(blocks).toHaveLength(1);
    const list = blocks[0] as Extract<Block, { type: "list" }>;
    expect(list.ordered).toBe(false);
    expect(list.items).toHaveLength(2);
    expect(list.items[1].blocks.map((block) => block.type)).toEqual(["paragraph", "list"]);
    const nested = list.items[1].blocks[1] as Extract<Block, { type: "list" }>;
    expect(nested.ordered).toBe(true);
    expect(nested.start).toBe(1);
    expect(nested.items).toHaveLength(2);
  });

  it("parses blockquotes recursively", () => {
    const blocks = parseMarkdown("> quoted **text**\n> second line");
    expect(blocks[0].type).toBe("blockquote");
    const quote = blocks[0] as Extract<Block, { type: "blockquote" }>;
    expect(quote.children).toHaveLength(1);
    expect(inlineText((quote.children[0] as Extract<Block, { type: "paragraph" }>).children)).toBe(
      "quoted text\nsecond line",
    );
  });

  it("parses tables with alignment", () => {
    const blocks = parseMarkdown("| name | value |\n| :--- | ---: |\n| a | 1 |");
    const table = blocks[0] as Extract<Block, { type: "table" }>;
    expect(table.type).toBe("table");
    expect(table.align).toEqual(["left", "right"]);
    expect(table.header.map(inlineText)).toEqual(["name", "value"]);
    expect(table.rows[0].map(inlineText)).toEqual(["a", "1"]);
  });

  it("parses rules, inline code and escapes", () => {
    const blocks = parseMarkdown("---\n\n`a < b` and \\*literal\\*");
    expect(blocks[0]).toEqual({ type: "hr" });
    const paragraph = blocks[1] as Extract<Block, { type: "paragraph" }>;
    expect(paragraph.children[0]).toEqual({ type: "code", text: "a < b" });
    expect(inlineText(paragraph.children)).toBe("a < b and *literal*");
  });

  it("turns single newlines into breaks", () => {
    const nodes = parseInline("line one\nline two");
    expect(nodes.map((node) => node.type)).toEqual(["text", "break", "text"]);
  });

  it("refuses unsafe link schemes and keeps the text", () => {
    const blocks = parseMarkdown("[click](javascript:alert(1)) and [data](data:text/html,x)");
    expect(collectLinks(blocks)).toEqual([]);
    expect(inlineText((blocks[0] as Extract<Block, { type: "paragraph" }>).children)).toContain(
      "javascript:alert(1)",
    );
  });

  it("accepts http(s) and mailto links with titles", () => {
    const blocks = parseMarkdown(
      '[site](https://example.com "title") [mail](mailto:a@example.com) <https://example.com/x>',
    );
    expect(collectLinks(blocks)).toEqual([
      "https://example.com",
      "mailto:a@example.com",
      "https://example.com/x",
    ]);
  });

  it("treats raw HTML as text", () => {
    const blocks = parseMarkdown("<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>");
    expect(collectLinks(blocks)).toEqual([]);
    expect(inlineText((blocks[0] as Extract<Block, { type: "paragraph" }>).children)).toBe(
      "<script>alert(1)</script>",
    );
    expect(inlineText((blocks[1] as Extract<Block, { type: "paragraph" }>).children)).toContain(
      "<img src=x onerror=alert(1)>",
    );
  });

  it("renders images as links without embedding remote content", () => {
    const blocks = parseMarkdown("![diagram](https://example.com/a.png)");
    expect(collectLinks(blocks)).toEqual(["https://example.com/a.png"]);
    expect(inlineText((blocks[0] as Extract<Block, { type: "paragraph" }>).children)).toBe("diagram");
  });

  it("does not turn snake_case into emphasis", () => {
    const nodes = parseInline("snake_case_name");
    expect(nodes).toEqual([{ type: "text", text: "snake_case_name" }]);
  });

  it("keeps incomplete streaming markers as literal text", () => {
    expect(inlineText(parseInline("**bold"))).toBe("**bold");
    expect(inlineText(parseInline("`code"))).toBe("`code");
    expect(inlineText(parseInline("[link](https://"))).toBe("[link](https://");
    expect(parseMarkdown("```ts\nconst a = 1").at(0)?.type).toBe("code");
  });

  it("validates hrefs without throwing", () => {
    expect(isSafeHref("https://example.com")).toBe(true);
    expect(isSafeHref("mailto:a@example.com")).toBe(true);
    expect(isSafeHref("javascript:alert(1)")).toBe(false);
    expect(isSafeHref("//example.com")).toBe(false);
    expect(isSafeHref("https://exa mple.com")).toBe(false);
  });
});
