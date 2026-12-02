import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DiffView } from "./DiffView";
import type { FileDiffDisplay } from "./diff";

const display: FileDiffDisplay = {
  filePath: "README.md",
  additions: 1,
  deletions: 1,
  structuredPatch: [{ lines: ["@@ -1,2 +1,2 @@", " same", "-old", "+new"] }],
};

describe("DiffView", () => {
  it("renders unified diff by default with a mode switch", () => {
    const html = renderToStaticMarkup(<DiffView display={display} />);
    expect(html).toContain("统一");
    expect(html).toContain("并排");
    expect(html).toContain("diff-line del");
    expect(html).toContain("diff-line add");
    expect(html).not.toContain("diff-split-row");
  });

  it("renders side-by-side rows", () => {
    const html = renderToStaticMarkup(<DiffView display={display} initialMode="split" />);
    expect(html).toContain("diff-split-body");
    expect(html).toContain("diff-split-row");
    expect(html).toContain("diff-cell del");
    expect(html).toContain("diff-cell add");
    expect(html.replace(/<[^>]+>/g, "")).toContain("old");
    expect(html.replace(/<[^>]+>/g, "")).toContain("new");
  });

  it("shows the truncation notice", () => {
    const html = renderToStaticMarkup(<DiffView display={{ ...display, truncated: true }} />);
    expect(html).toContain("已截断");
  });
});
