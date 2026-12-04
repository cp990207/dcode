import { createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ComposerCommandMenu } from "./ComposerCommandMenu";
import { buildComposerCommandGroups, filterComposerCommandGroups } from "./composerCommands";

const groups = buildComposerCommandGroups({
  builtin: [
    { name: "goal", description: "Show or set the current session goal." },
    { name: "compact", description: "Compact the current conversation." },
  ],
  commands: [{ name: "workflow", description: "Design and launch a workflow.", enabled: true }],
  skills: [{ name: "review", description: "Review code", enabled: true }],
  agents: [{ name: "Explore", description: "Search code", enabled: true }],
});

const anchorRef = createRef<HTMLElement>();

function render(query = "", selectedIndex = 0) {
  return renderToStaticMarkup(
    <ComposerCommandMenu
      anchorRef={anchorRef}
      groups={filterComposerCommandGroups(groups, query)}
      selectedIndex={selectedIndex}
      query={query}
      onHover={() => undefined}
      onSelect={() => undefined}
      onClose={() => undefined}
    />,
  );
}

describe("ComposerCommandMenu", () => {
  it("renders the three groups with trigger-prefixed names", () => {
    const html = render();
    expect(html).toContain("命令");
    expect(html).toContain("技能");
    expect(html).toContain("子智能体");
    expect(html).toContain("/compact");
    expect(html).toContain("$review");
    expect(html).toContain("@Explore");
  });

  it("shows the search hint only without a query", () => {
    expect(render()).toContain("输入内容以搜索命令、技能或子智能体");
    expect(render("comp")).not.toContain("输入内容以搜索命令、技能或子智能体");
  });

  it("marks the selected row for aria-activedescendant", () => {
    const html = render("", 1);
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain("composer-command-option-1");
  });

  it("renders an empty state when nothing matches", () => {
    const html = render("不存在");
    expect(html).toContain("没有匹配的命令");
  });

  it("renders the loading state before the catalog arrives", () => {
    const html = renderToStaticMarkup(
      <ComposerCommandMenu
        anchorRef={anchorRef}
        groups={[]}
        selectedIndex={0}
        query=""
        loading
        onHover={() => undefined}
        onSelect={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(html).toContain("正在加载命令目录");
  });
});
