import { describe, expect, it } from "vitest";
import {
  aggregateTimelineRequests,
  contextCompositionParts,
  eventsForRequests,
  insightDeltaSteps,
  mergeInsightTodos,
  normalizeSessionInsights,
  taskCounts,
} from "./sessionInsights";

function message(role: "user" | "assistant", parts: any[], created: number) {
  return {
    info: {
      role,
      time: { created, completed: created + 10 },
      semantics: { kind: role === "user" ? "user_prompt" : "assistant_response" },
    },
    parts,
  };
}

function finish(partId: string, input: number, output: number, cacheRead = 0, cacheWrite = 0) {
  return {
    type: "step-finish",
    partId,
    messageId: `m-${partId}`,
    tokens: { input, output, reasoning: 0, cache: { read: cacheRead, write: cacheWrite } },
  };
}

describe("session insights normalization", () => {
  it("reads real request usage, tools, commands, skills, events and todos", () => {
    const snapshot = {
      messages: [
        message("user", [{ type: "text", partId: "u1", text: "修复并验证" }], 100),
        message(
          "assistant",
          [
            { type: "text", partId: "t1", text: "先读取文件" },
            {
              type: "tool",
              partId: "tool-read",
              tool: "Read",
              state: { status: "completed", input: {}, output: "file contents" },
            },
            {
              type: "tool",
              partId: "tool-bash",
              tool: "Bash",
              state: { status: "completed", input: { command: "pnpm test" }, output: "ok" },
            },
            {
              type: "tool",
              partId: "tool-skill",
              tool: "Skill",
              state: { status: "completed", input: { skill: "goal-verify" }, output: "loaded" },
            },
            finish("s1", 1000, 100, 600, 100),
          ],
          200,
        ),
        message("assistant", [finish("s2", 1400, 120, 800, 100)], 300),
        message("assistant", [{ type: "compaction", partId: "c1", auto: true }], 400),
      ],
      todos: [{ content: "修复", status: "completed", priority: "high" }],
    };

    const insights = normalizeSessionInsights(snapshot, null, "session-1", 200);
    expect(insights.requests).toHaveLength(2);
    expect(insights.requests[1]).toMatchObject({ input: 1400, output: 120, cacheRead: 800 });
    expect(insights.toolCalls).toBe(3);
    expect(insights.commandRuns).toBe(1);
    expect(insights.skillLoads).toBe(1);
    expect(insights.skills).toEqual(["goal-verify"]);
    expect(insights.todos).toEqual([{ content: "修复", status: "completed", priority: "high" }]);
    expect(insights.events[0]).toMatchObject({ kind: "compaction", label: "上下文压缩" });
    expect(insights.truncated).toBe(false);
  });

  it("returns safe empty values for missing data", () => {
    const insights = normalizeSessionInsights({}, null, "empty", 200);
    expect(insights.requests).toEqual([]);
    expect(insights.toolCalls).toBe(0);
    expect(insights.todos).toEqual([]);
    expect(insightDeltaSteps(insights.requests)).toEqual([]);
  });

  it("computes baseline-plus-20 deltas without double-counting cache", () => {
    const requests = [
      { id: "a", input: 1000, output: 100, cacheRead: 600, cacheWrite: 100 },
      { id: "b", input: 1300, output: 120, cacheRead: 700, cacheWrite: 100 },
      { id: "c", input: 900, output: 80, cacheRead: 500, cacheWrite: 100 },
    ].map((request, index) => ({
      messageId: request.id,
      partId: request.id,
      at: index,
      turn: 1,
      step: index + 1,
      reasoning: 0,
      total: request.input + request.output,
      summary: "",
      ...request,
    }));
    const steps = insightDeltaSteps(requests);
    expect(steps).toHaveLength(2);
    expect(steps[0].net).toBe(320);
    expect(steps[0].gross).toBe(320);
    expect(steps[1].net).toBe(-440);
    expect(steps[1].gross).toBe(0);
  });

  it("maps fine composition into seven estimated visual segments", () => {
    const insights = normalizeSessionInsights(
      {
        messages: [
          message("user", [{ type: "text", partId: "u", text: "1234" }], 1),
          message(
            "assistant",
            [
              { type: "text", partId: "a", text: "12345678" },
              {
                type: "tool",
                partId: "tool",
                tool: "Read",
                state: { status: "completed", input: {}, output: "123456789012" },
              },
            ],
            2,
          ),
        ],
      },
      {
        categories: [
          { id: "system_prompt", tokens: 1000 },
          { id: "system_tool_schemas", tokens: 2000 },
          { id: "skills", tokens: 500 },
          { id: "messages", tokens: 3000 },
        ],
      },
      "s",
    );
    const parts = contextCompositionParts(
      { used: 6500, max: 10000, percent: 65, level: "ok", breakdown: [], cumulative: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 } },
      insights.composition,
      insights,
    );
    expect(parts.map((part) => part.key)).toEqual([
      "system",
      "tools",
      "user",
      "inject",
      "skill",
      "assistant",
      "tool",
    ]);
    expect(parts.find((part) => part.key === "system")?.tokens).toBe(1000);
    expect(parts.find((part) => part.key === "tools")?.tokens).toBe(2000);
    expect(parts.reduce((sum, part) => sum + part.tokens, 0)).toBeCloseTo(6500);
  });

  it("merges live plan todos and aggregates turns", () => {
    const todos = mergeInsightTodos(
      { items: [{ content: "A", status: "completed" }, { content: "B", status: "inProgress" }] },
      [{ content: "old", status: "pending" }],
    );
    expect(taskCounts(todos)).toEqual({ completed: 1, active: 1, pending: 0, total: 2 });
    expect(mergeInsightTodos({ items: [] }, [{ content: "旧任务", status: "pending" }])).toEqual([]);
    const requests = [
      { id: "1", messageId: "m1", partId: "p1", turn: 1, step: 1, at: 1, input: 10, output: 2, reasoning: 0, cacheRead: 0, cacheWrite: 0, total: 12, summary: "a" },
      { id: "2", messageId: "m2", partId: "p2", turn: 1, step: 2, at: 2, input: 20, output: 3, reasoning: 0, cacheRead: 0, cacheWrite: 0, total: 23, summary: "b" },
      { id: "3", messageId: "m3", partId: "p3", turn: 2, step: 3, at: 3, input: 30, output: 4, reasoning: 0, cacheRead: 0, cacheWrite: 0, total: 34, summary: "c" },
    ];
    const aggregated = aggregateTimelineRequests(requests, "turn");
    expect(aggregated).toHaveLength(2);
    expect(aggregated[0]).toMatchObject({ input: 20, output: 5, total: 23, requestCount: 2 });
  });

  it("attaches events to the nearest preceding request", () => {
    const requests = [
      { id: "1", at: 100 },
      { id: "2", at: 200 },
    ] as any;
    const attached = eventsForRequests(requests, [
      { id: "e", at: 150, kind: "compaction", label: "压缩" },
      { id: "early", at: 50, kind: "model", label: "早期" },
    ]);
    expect(attached).toHaveLength(1);
    expect(attached[0].requestIndex).toBe(0);
  });
});
