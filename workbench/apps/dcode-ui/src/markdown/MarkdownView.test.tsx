import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MarkdownView } from "./MarkdownView";

describe("MarkdownView", () => {
  it("escapes raw HTML instead of executing it", () => {
    const html = renderToStaticMarkup(
      <MarkdownView source={"<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>"} />,
    );
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
  });

  it("renders safe links with noreferrer/noopener", () => {
    const html = renderToStaticMarkup(<MarkdownView source="[site](https://example.com)" />);
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noreferrer noopener"');
  });

  it("does not turn unsafe links into anchors", () => {
    const html = renderToStaticMarkup(<MarkdownView source="[click](javascript:alert(1))" />);
    expect(html).not.toContain("href=");
    expect(html).toContain("javascript:alert(1)");
  });

  it("renders markdown structure", () => {
    const html = renderToStaticMarkup(
      <MarkdownView source={"## Title\n\n- one\n- two\n\n```ts\nconst ok = true;\n```"} />,
    );
    expect(html).toContain("<h2");
    expect(html).toContain("<ul>");
    expect(html).toContain("<li>one</li>");
    expect(html).toContain("tok-keyword");
    expect(html.replace(/<[^>]+>/g, "")).toContain("const ok = true;");
  });
});
