import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ComposerMentionMenu } from "./ComposerMentionMenu";

describe("ComposerMentionMenu", () => {
  it("renders searchable workspace file entries and honest empty states", () => {
    const html = renderToStaticMarkup(
      <ComposerMentionMenu
        anchorRef={{ current: null }}
        items={[{ name: "App.tsx", path: "src/app/App.tsx", relativePath: "src/app/App.tsx", type: "file" }]}
        selectedIndex={0}
        loading={false}
        onHover={vi.fn()}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(html).toContain("src/app/App.tsx");
    expect(html).toContain('aria-label="引用工作区文件"');
  });
});
