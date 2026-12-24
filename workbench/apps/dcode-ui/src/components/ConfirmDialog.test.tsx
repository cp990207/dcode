import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "../components/ConfirmDialog";

describe("ConfirmDialog", () => {
  it("renders an optional alternate action without making it the default", () => {
    const html = renderToStaticMarkup(
      <ConfirmDialog
        title="保留草稿"
        confirmLabel="替换"
        alternateLabel="追加到末尾"
        onConfirm={vi.fn()}
        onAlternate={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(html).toContain("替换");
    expect(html).toContain("追加到末尾");
  });
});
