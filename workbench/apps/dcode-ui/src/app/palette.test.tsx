import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CommandPalette } from "./CommandPalette";
import { ShortcutHelp } from "./ShortcutHelp";
import type { CommandItem } from "./commands";

const commands: CommandItem[] = [
  { id: "new", label: "新建会话", group: "操作", hint: "Ctrl N" },
  { id: "settings", label: "打开设置", group: "视图", keywords: "provider" },
];

describe("CommandPalette", () => {
  it("renders commands, groups and keyboard hints", () => {
    const html = renderToStaticMarkup(
      <CommandPalette commands={commands} onRun={() => undefined} onClose={() => undefined} />,
    );
    expect(html).toContain("搜索命令、会话或操作");
    expect(html).toContain("新建会话");
    expect(html).toContain("打开设置");
    expect(html).toContain("Ctrl N");
    expect(html).toContain("↑↓ 选择");
  });
  it("renders unavailable commands as disabled with a reason", () => {
    const html = renderToStaticMarkup(
      <CommandPalette
        commands={[{ id: "terminal", label: "终端", group: "视图", available: false, unavailableReason: "未接入终端服务" }]}
        onRun={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(html).toContain("disabled");
    expect(html).toContain("未接入终端服务");
  });
});

describe("ShortcutHelp", () => {
  it("lists the main shortcuts", () => {
    const html = renderToStaticMarkup(<ShortcutHelp onClose={() => undefined} />);
    expect(html).toContain("快捷键");
    expect(html).toContain("Ctrl K");
    expect(html).toContain("Shift A");
    expect(html).toContain("输入框内不触发字符快捷键");
  });
});
