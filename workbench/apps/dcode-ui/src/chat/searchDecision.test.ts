import { describe, expect, it } from "vitest";
import type { ModelToolCall } from "../../../dcode-desktop/src/chat/ModelAdapter";
import {
  buildWebToolPlannerPrompt,
  extractSearchQueries,
  MAX_SEARCH_QUERY_CHARS,
} from "../../../dcode-desktop/src/chat/searchDecision";

const now = new Date("2026-12-24T06:32:00.000Z");

function call(query: string, id = "call_1"): ModelToolCall {
  return { id, name: "web_search", arguments: JSON.stringify({ query }) };
}

describe("model-driven search query extraction", () => {
  it("uses the model query for non-keyword phrasing when the model calls the tool", () => {
    const queries = extractSearchQueries({
      calls: [call("云城美术馆 预约规则")],
      mode: "auto",
      fallbackText: "那边现在怎么弄",
    });
    expect(queries).toEqual(["云城美术馆 预约规则"]);
  });

  it("does not fall back to keyword matching in auto mode", () => {
    expect(extractSearchQueries({
      calls: [],
      mode: "auto",
      fallbackText: "今天的新闻、天气和最新价格",
    })).toEqual([]);
  });

  it("falls back to the user question in always mode only", () => {
    expect(extractSearchQueries({
      calls: [],
      mode: "always",
      fallbackText: "  帮我核对这条公告 ",
    })).toEqual(["帮我核对这条公告"]);
  });

  it("deduplicates case-insensitively, skips malformed arguments and caps the query count", () => {
    const queries = extractSearchQueries({
      mode: "auto",
      fallbackText: "fallback",
      calls: [
        { id: "bad", name: "web_search", arguments: "{" },
        call("   "),
        { id: "other", name: "other_tool", arguments: '{"query":"other"}' },
        call("News Today", "a"),
        call("news today", "b"),
        call("second query", "c"),
        call("third query", "d"),
      ],
    });
    expect(queries).toEqual(["News Today", "second query"]);
  });

  it("bounds oversized model queries by Unicode code point", () => {
    const [query] = extractSearchQueries({ calls: [call("搜".repeat(400))], mode: "auto", fallbackText: "" });
    expect(Array.from(query)).toHaveLength(MAX_SEARCH_QUERY_CHARS);
  });
});

describe("web tool planner prompt", () => {
  it("supplies local time, auto rules, date resolution and explicit no-web priority", () => {
    const prompt = buildWebToolPlannerPrompt({ mode: "auto", now, timeZone: "Asia/Shanghai" });
    expect(prompt).toContain("Asia/Shanghai");
    expect(prompt).toContain("2026");
    expect(prompt).toContain("Mode is AUTO");
    expect(prompt).toContain("translation");
    expect(prompt).toContain("Never call web_search");
    expect(buildWebToolPlannerPrompt({ mode: "always", now, timeZone: "UTC" })).toContain("Mode is ALWAYS");
  });
});
