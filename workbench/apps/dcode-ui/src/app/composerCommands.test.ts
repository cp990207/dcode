import { describe, expect, it } from "vitest";
import {
  buildComposerCommandGroups,
  defaultComposerSelection,
  detectSlashTrigger,
  filterComposerCommandGroups,
  flattenComposerCommands,
  insertComposerCommand,
  shouldSubmitOnEnter,
  type ComposerCommandInput,
} from "./composerCommands";

const catalog: ComposerCommandInput = {
  builtin: [
    { name: "goal", description: "Show or set the current session goal.", source: "builtin" },
    { name: "compact", description: "Compact the current conversation.", source: "builtin" },
    { name: "init", description: "Create or update workspace AGENTS.md instructions.", source: "builtin" },
  ],
  commands: [
    { name: "/goal", description: "用户层覆盖不应替换内置描述", enabled: true, source: "user" },
    { name: "workflow", description: "Design and launch a dynamic workflow.", enabled: true, source: "plugin", pluginName: "flow" },
    { name: "disabled-command", description: "hidden", enabled: false },
  ],
  skills: [
    { name: "review", description: "Code review skill", scope: "workspace", enabled: true },
    { name: "disabled-skill", description: "hidden", enabled: false },
  ],
  agents: [
    { name: "Explore", description: "Search code", source: "built-in", enabled: true },
    { name: "disabled-agent", description: "hidden", enabled: false },
  ],
};

describe("detectSlashTrigger", () => {
  it("opens at the start of the draft", () => {
    expect(detectSlashTrigger("/", 1)).toEqual({ start: 0, end: 1, query: "" });
  });

  it("opens after whitespace and keeps the token span", () => {
    expect(detectSlashTrigger("hello /comp world", 11)).toEqual({ start: 6, end: 11, query: "comp" });
  });

  it("reports the query at the caret inside a token", () => {
    expect(detectSlashTrigger("hello /comp world", 9)).toEqual({ start: 6, end: 11, query: "co" });
  });

  it("opens after punctuation and Chinese text", () => {
    expect(detectSlashTrigger("你好（/go", 6)).toEqual({ start: 3, end: 6, query: "go" });
  });

  it("does not open inside a word", () => {
    expect(detectSlashTrigger("foo/bar", 7)).toBeNull();
  });

  it("does not open on URL separators", () => {
    expect(detectSlashTrigger("https://example.com", 19)).toBeNull();
    expect(detectSlashTrigger("a//b", 4)).toBeNull();
  });

  it("does not open when the caret has no slash token", () => {
    expect(detectSlashTrigger("hello world", 5)).toBeNull();
  });
});

describe("buildComposerCommandGroups", () => {
  it("groups commands, skills and agents and hides disabled rows", () => {
    const groups = buildComposerCommandGroups(catalog);
    expect(groups.map((group) => group.id)).toEqual(["command", "skill", "agent"]);
    expect(groups[0].items.map((item) => item.name)).toEqual(["goal", "compact", "init", "workflow"]);
    expect(groups[1].items.map((item) => item.insert)).toEqual(["$review"]);
    expect(groups[2].items.map((item) => item.insert)).toEqual(["@Explore"]);
  });

  it("keeps the builtin description when a user command collides", () => {
    const groups = buildComposerCommandGroups(catalog);
    const goal = groups[0].items.find((item) => item.name === "goal");
    expect(goal?.description).toContain("session goal");
    expect(goal?.source).toBe("builtin");
  });

  it("normalizes a leading slash on user command names", () => {
    const groups = buildComposerCommandGroups({ commands: [{ name: "/plan", description: "Plan" }] });
    expect(groups[0].items[0]).toMatchObject({ name: "plan", insert: "/plan" });
  });
});

describe("filterComposerCommandGroups", () => {
  const groups = buildComposerCommandGroups(catalog);

  it("keeps catalog order for an empty query", () => {
    const filtered = filterComposerCommandGroups(groups, "  ");
    expect(flattenComposerCommands(filtered).map((item) => item.name)).toEqual([
      "goal",
      "compact",
      "init",
      "workflow",
      "review",
      "Explore",
    ]);
  });

  it("ranks name prefixes ahead of description matches", () => {
    const filtered = filterComposerCommandGroups(groups, "comp");
    expect(flattenComposerCommands(filtered)[0]?.name).toBe("compact");
  });

  it("matches descriptions, including Chinese descriptions", () => {
    const chinese = buildComposerCommandGroups({
      builtin: [{ name: "compact", description: "压缩当前对话上下文", source: "builtin" }],
    });
    const filtered = filterComposerCommandGroups(chinese, "压缩");
    expect(flattenComposerCommands(filtered)[0]?.name).toBe("compact");
  });

  it("requires every space-separated term", () => {
    expect(flattenComposerCommands(filterComposerCommandGroups(groups, "compact conversation"))).toHaveLength(1);
    expect(flattenComposerCommands(filterComposerCommandGroups(groups, "compact 不存在"))).toHaveLength(0);
  });

  it("drops groups with no matches", () => {
    const filtered = filterComposerCommandGroups(groups, "review");
    expect(filtered.map((group) => group.id)).toEqual(["skill"]);
  });

  it("defaults the highlight to the best prefix match", () => {
    const filtered = filterComposerCommandGroups(groups, "expl");
    expect(flattenComposerCommands(filtered)[defaultComposerSelection(filtered, "expl")]?.name).toBe(
      "Explore",
    );
  });
});

describe("insertComposerCommand", () => {
  it("replaces the token and keeps the existing trailing space", () => {
    expect(insertComposerCommand("hello /comp world", { start: 6, end: 11 }, "/compact")).toEqual({
      draft: "hello /compact world",
      caret: 15,
    });
  });

  it("adds one space when the token ends the draft", () => {
    expect(insertComposerCommand("/go", { start: 0, end: 3 }, "/goal")).toEqual({
      draft: "/goal ",
      caret: 6,
    });
  });

  it("preserves text before and after the token", () => {
    expect(insertComposerCommand("a /x b", { start: 2, end: 4 }, "/goal")).toEqual({
      draft: "a /goal b",
      caret: 8,
    });
  });
});

describe("shouldSubmitOnEnter", () => {
  it("submits a plain Enter", () => {
    expect(shouldSubmitOnEnter({ key: "Enter" })).toBe(true);
  });

  it("does not submit Shift+Enter", () => {
    expect(shouldSubmitOnEnter({ key: "Enter", shiftKey: true })).toBe(false);
  });

  it("does not submit while composing", () => {
    expect(shouldSubmitOnEnter({ key: "Enter", isComposing: true })).toBe(false);
    expect(shouldSubmitOnEnter({ key: "Enter", keyCode: 229 })).toBe(false);
  });

  it("does not submit while the palette is open", () => {
    expect(shouldSubmitOnEnter({ key: "Enter" }, true)).toBe(false);
  });
});
