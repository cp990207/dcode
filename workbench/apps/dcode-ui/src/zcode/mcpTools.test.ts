import { describe, expect, it } from "vitest";
import {
  collectObservedMcpTools,
  mcpToolStatusLabel,
  parseMcpToolName,
} from "./mcpTools";
import type { Row } from "./rows";

describe("MCP tool names", () => {
  it("parses model-visible mcp__server__tool names", () => {
    expect(parseMcpToolName("mcp__node_repl__js")).toEqual({
      server: "node_repl",
      tool: "js",
    });
    expect(parseMcpToolName("mcp__plugin_zcode-cua_computer-use__click")).toEqual({
      server: "plugin_zcode-cua_computer-use",
      tool: "click",
    });
  });

  it("ignores built-in tools and malformed names", () => {
    expect(parseMcpToolName("Read")).toBeUndefined();
    expect(parseMcpToolName("mcp__serveronly")).toBeUndefined();
    expect(parseMcpToolName("mcp____tool")).toBeUndefined();
    expect(parseMcpToolName(undefined)).toBeUndefined();
  });
});

describe("observed MCP calls", () => {
  it("aggregates call counts and statuses from toolCall rows", () => {
    const rows = [
      { rowId: 1, kind: "toolCall", toolName: "mcp__node_repl__js", status: "success" },
      { rowId: 2, kind: "toolCall", toolName: "mcp__node_repl__js", status: "error" },
      { rowId: 3, kind: "toolCall", toolName: "mcp__image_search__search", status: "success" },
      { rowId: 4, kind: "toolCall", toolName: "Read", status: "success" },
      { rowId: 5, kind: "assistantText", text: "mcp__not__a_tool" },
    ] as Row[];

    const observed = collectObservedMcpTools(rows);

    expect(observed).toHaveLength(2);
    expect(observed[0]).toMatchObject({
      name: "mcp__node_repl__js",
      server: "node_repl",
      tool: "js",
      calls: 2,
      success: 1,
      failed: 1,
      lastStatus: "error",
    });
    expect(observed[1].calls).toBe(1);
  });

  it("labels visible tool statuses", () => {
    expect(mcpToolStatusLabel("success")).toBe("成功");
    expect(mcpToolStatusLabel("pendingApproval")).toBe("待审批");
    expect(mcpToolStatusLabel("weird")).toBe("weird");
  });
});
