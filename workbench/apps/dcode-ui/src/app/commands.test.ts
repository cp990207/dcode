import { describe, expect, it } from "vitest";
import { DESKTOP_COMMANDS, filterCommands, type CommandItem } from "./commands";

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

describe("DESKTOP_COMMANDS", () => {
  it("contains every legacy native-menu action with stable ids", () => {
    expect(DESKTOP_COMMANDS.map((item) => item.id)).toEqual(
      expect.arrayContaining([
        "open-logs",
        "reload",
        "quit",
        "edit-undo",
        "edit-redo",
        "edit-cut",
        "edit-copy",
        "edit-paste",
        "edit-select-all",
        "zoom-in",
        "zoom-out",
        "zoom-reset",
        "toggle-devtools",
        "about",
      ]),
    );
    expect(DESKTOP_COMMANDS.find((item) => item.id === "open-logs")?.label).toBe("打开日志");
    expect(DESKTOP_COMMANDS.find((item) => item.id === "reload")?.hint).toBe("Ctrl R");
    expect(DESKTOP_COMMANDS.find((item) => item.id === "edit-undo")?.hint).toBe("Ctrl Z");
    expect(DESKTOP_COMMANDS.find((item) => item.id === "edit-select-all")?.hint).toBe("Ctrl A");
  });

  it("contains the settings, navigation and mode command entries", () => {
    expect(DESKTOP_COMMANDS.map((item) => item.id)).toEqual(
      expect.arrayContaining([
        "open-workspace",
        "new-session",
        "toggle-sidebar",
        "toggle-details",
        "toggle-terminal",
        "settings",
        "plugins",
        "diagnostics",
        "shortcuts",
        "theme",
        "mode-code",
        "mode-chat",
        "mode-work",
      ]),
    );
  });

  it("uses unique ids and explains every unavailable command", () => {
    expect(new Set(DESKTOP_COMMANDS.map((item) => item.id)).size).toBe(DESKTOP_COMMANDS.length);
    for (const command of DESKTOP_COMMANDS) {
      expect(command.label.trim().length).toBeGreaterThan(0);
      expect(command.group.trim().length).toBeGreaterThan(0);
      if (command.available === false) {
        expect(command.unavailableReason?.trim().length).toBeGreaterThan(0);
      }
    }
    expect(DESKTOP_COMMANDS.find((item) => item.id === "toggle-terminal")).toMatchObject({
      available: false,
      unavailableReason: "未接入终端服务",
    });
  });

  it("keeps availability metadata compatible with palette filtering", () => {
    const terminal = DESKTOP_COMMANDS.find((item) => item.id === "toggle-terminal");
    expect(terminal).toBeDefined();
    expect(filterCommands([terminal!], "终端")).toEqual([terminal]);
    expect(filterCommands([terminal!], "TERMINAL")).toEqual([terminal]);
  });
});
