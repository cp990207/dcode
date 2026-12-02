import { describe, expect, it } from "vitest";
import { filterCommands, type CommandItem } from "./commands";

const commands: CommandItem[] = [
  { id: "new", label: "新建会话", group: "操作", keywords: "new session ctrl n" },
  { id: "settings", label: "打开设置", group: "视图", keywords: "settings provider 模型" },
  { id: "theme", label: "切换主题", group: "外观", keywords: "theme dark light" },
  { id: "session-1", label: "会话：性能检查", group: "会话", keywords: "性能检查" },
];

describe("filterCommands", () => {
  it("returns all commands for an empty query", () => {
    expect(filterCommands(commands, "  ")).toEqual(commands);
  });

  it("matches labels, groups and keywords", () => {
    expect(filterCommands(commands, "设置").map((item) => item.id)).toEqual(["settings"]);
    expect(filterCommands(commands, "视图").map((item) => item.id)).toEqual(["settings"]);
    expect(filterCommands(commands, "provider").map((item) => item.id)).toEqual(["settings"]);
    expect(filterCommands(commands, "性能").map((item) => item.id)).toEqual(["session-1"]);
  });

  it("requires every term to match", () => {
    expect(filterCommands(commands, "打开 模型").map((item) => item.id)).toEqual(["settings"]);
    expect(filterCommands(commands, "打开 性能")).toEqual([]);
  });

  it("is case-insensitive", () => {
    expect(filterCommands(commands, "THEME").map((item) => item.id)).toEqual(["theme"]);
  });

  it("returns an empty list when nothing matches", () => {
    expect(filterCommands(commands, "不存在")).toEqual([]);
  });
});
