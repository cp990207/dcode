import { describe, expect, it } from "vitest";
import { contextGroups, contextSummaryGroups } from "./contextGroups";
import type { ContextInfo } from "./context";

function info(overrides: Partial<ContextInfo> = {}): ContextInfo {
  return {
    used: 100_000,
    max: 200_000,
    percent: 50,
    level: "ok",
    breakdown: [],
    cumulative: {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    },
    ...overrides,
  };
}

describe("contextGroups", () => {
  it("returns no groups without a breakdown", () => {
    expect(contextGroups(info())).toEqual([]);
  });

  it("merges the seven raw sources into the three reading groups", () => {
    const groups = contextGroups(
      info({
        breakdown: [
          { source: "system_prompt", label: "系统提示", chars: 20, share: 0.2 },
          { source: "meta_user_context", label: "用户上下文", chars: 5, share: 0.05 },
          { source: "skills", label: "Skills", chars: 5, share: 0.05 },
          { source: "tool_prompt", label: "工具提示", chars: 10, share: 0.1 },
          { source: "system_tool_schemas", label: "系统工具定义", chars: 30, share: 0.3 },
          { source: "mcp_tool_schemas", label: "MCP 工具定义", chars: 10, share: 0.1 },
          { source: "messages", label: "消息历史", chars: 20, share: 0.2 },
        ],
      }),
    );
    expect(groups.map((group) => [group.key, group.label, group.chars])).toEqual([
      ["system", "系统提示词", 40],
      ["tools", "工具定义", 40],
      ["messages", "对话消息", 20],
    ]);
  });

  it("distributes used tokens by character share and keeps the bar total exact", () => {
    const groups = contextGroups(
      info({
        used: 1000,
        percent: 40,
        breakdown: [
          { source: "system_prompt", label: "系统提示", chars: 50, share: 0.5 },
          { source: "system_tool_schemas", label: "系统工具定义", chars: 30, share: 0.3 },
          { source: "messages", label: "消息历史", chars: 20, share: 0.2 },
        ],
      }),
    );
    expect(groups.map((group) => group.tokens)).toEqual([500, 300, 200]);
    expect(groups.reduce((sum, group) => sum + group.width, 0)).toBeCloseTo(40, 6);
  });

  it("keeps unknown sources in a trailing other group", () => {
    const groups = contextGroups(
      info({
        breakdown: [
          { source: "system_prompt", label: "系统提示", chars: 50, share: 0.5 },
          { source: "future_source", label: "未来来源", chars: 50, share: 0.5 },
        ],
      }),
    );
    expect(groups.map((group) => group.key)).toEqual(["system", "tools", "messages", "other"]);
    expect(groups.at(-1)).toMatchObject({ label: "其他", chars: 50, tokens: 50_000 });
  });

  it("ignores zero and invalid character counts", () => {
    const groups = contextGroups(
      info({
        breakdown: [
          { source: "messages", label: "消息历史", chars: 0, share: 0 },
          { source: "system_prompt", label: "系统提示", chars: 25, share: 1 },
        ],
      }),
    );
    expect(groups.map((group) => [group.key, group.chars])).toEqual([
      ["system", 25],
      ["tools", 0],
      ["messages", 0],
    ]);
  });

  it("keeps tokens at zero when the provider has not reported usage", () => {
    const groups = contextGroups(
      info({
        used: 0,
        percent: 0,
        breakdown: [{ source: "messages", label: "消息历史", chars: 100, share: 1 }],
      }),
    );
    expect(groups.find((group) => group.key === "messages")).toMatchObject({
      tokens: 0,
      width: 0,
    });
  });

  it("falls back to composition token categories when the snapshot has no breakdown", () => {
    const groups = contextSummaryGroups(info(), {
      categories: [
        { id: "system_prompt", tokens: 1_000 },
        { id: "skills", tokens: 500 },
        { id: "system_tool_schemas", tokens: 2_000 },
        { id: "messages", tokens: 10_000 },
        { id: "compact_summary", tokens: 500 },
      ],
    });

    expect(groups.map((group) => [group.key, group.label, group.tokens])).toEqual([
      ["system", "系统提示词", 10_714],
      ["tools", "工具定义", 14_286],
      ["messages", "对话消息", 75_000],
    ]);
    expect(groups.reduce((sum, group) => sum + group.width, 0)).toBeCloseTo(50, 6);
  });

  it("prefers a real snapshot breakdown over the composition fallback", () => {
    const groups = contextSummaryGroups(
      info({
        breakdown: [{ source: "messages", label: "消息历史", chars: 100, share: 1 }],
      }),
      { categories: [{ id: "system_prompt", tokens: 1_000 }] },
    );

    expect(groups.map((group) => [group.key, group.tokens])).toEqual([
      ["system", 0],
      ["tools", 0],
      ["messages", 100_000],
    ]);
  });
});
