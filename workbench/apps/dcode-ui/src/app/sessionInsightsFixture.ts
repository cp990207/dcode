import type { ContextInfo } from "../zcode/context";
import type { SessionInsights } from "../zcode/sessionInsights";
import type { SubagentListItem } from "../zcode/subagents";

export const DEMO_INSIGHTS_NOW = 1_700_000_000_000;
export const DEMO_WORKSPACE_LABEL = "workspace";
export const DEMO_WORKSPACE_PATH = "D:/workspace/dcode";

export const DEMO_INSIGHTS_CONTEXT: ContextInfo = {
  used: 235_800,
  max: 1_000_000,
  percent: 23.58,
  threshold: 850_000,
  thresholdPercent: 85,
  level: "ok",
  cache: {
    inputTokens: 180_000,
    cacheReadTokens: 150_000,
    cacheWriteTokens: 8_000,
    hitRate: 0.83,
  },
  breakdown: [
    { source: "system_prompt", label: "系统提示", chars: 12_000, share: 0.05 },
    { source: "system_tool_schemas", label: "系统工具定义", chars: 48_000, share: 0.2 },
    { source: "mcp_tool_schemas", label: "MCP 工具定义", chars: 18_000, share: 0.08 },
    { source: "skills", label: "Skills", chars: 8_000, share: 0.03 },
    { source: "messages", label: "消息历史", chars: 149_800, share: 0.64 },
  ],
  cumulative: {
    inputTokens: 4_800_000,
    outputTokens: 320_000,
    cacheReadTokens: 3_900_000,
    cacheWriteTokens: 120_000,
  },
};

export const DEMO_INSIGHTS: SessionInsights = {
  sessionId: "demo-session",
  composition: {
    categories: [
      { id: "system_prompt", tokens: 12_000 },
      { id: "meta_user_context", tokens: 4_000 },
      { id: "system_tool_schemas", tokens: 42_000 },
      { id: "mcp_tool_schemas", tokens: 18_000 },
      { id: "skills", tokens: 8_000 },
      { id: "messages", tokens: 151_800 },
    ],
  },
  requests: Array.from({ length: 21 }, (_, index) => {
    const input = 118_000 + index * 5_200 + (index % 4) * 1_800;
    const output = 1_200 + (index % 5) * 420;
    const cacheRead = Math.round(input * 0.72);
    const cacheWrite = Math.round(input * 0.04);
    return {
      id: `demo-request-${index}`,
      messageId: `demo-message-${index}`,
      partId: `demo-part-${index}`,
      at: DEMO_INSIGHTS_NOW - (21 - index) * 45_000,
      turn: Math.floor(index / 5) + 1,
      step: index + 1,
      input,
      output,
      reasoning: Math.round(output * 0.35),
      cacheRead,
      cacheWrite,
      total: input + output,
      summary: index % 3 === 0 ? "读取配置并检查引用残留" : "运行回归测试并汇总结果",
    };
  }),
  toolCalls: 118,
  tools: [
    { name: "Read", count: 42 },
    { name: "Bash", count: 24 },
    { name: "Edit", count: 18 },
    { name: "Grep", count: 16 },
    { name: "Write", count: 10 },
  ],
  commandRuns: 14,
  skillLoads: 4,
  skills: ["goal-verify", "dsh-doc", "office", "diagnose-windows-sandbox-acl"],
  todos: [
    { content: "更新参考代码并核对版本", status: "completed", priority: "high" },
    { content: "拆解上下文与子智能体功能", status: "completed", priority: "high" },
    { content: "实现会话面板与时间线", status: "completed", priority: "high" },
    { content: "运行独立验收", status: "in_progress", priority: "high" },
  ],
  events: [
    { id: "demo-model", at: DEMO_INSIGHTS_NOW - 600_000, kind: "model", label: "模型切换" },
    { id: "demo-compact", at: DEMO_INSIGHTS_NOW - 300_000, kind: "compaction", label: "上下文压缩" },
    { id: "demo-subagent", at: DEMO_INSIGHTS_NOW - 120_000, kind: "subagent", label: "子 Agent · 独立验收" },
  ],
  messageChars: { user: 24_000, assistant: 68_000, tool: 59_800 },
  messageCount: 200,
  truncated: true,
};

export const DEMO_SUBAGENTS: SubagentListItem[] = [
  {
    id: "child:demo-child",
    title: "独立验收 ZCode 修复",
    status: "running",
    summary: "复跑测试并检查旧导入与版本声明",
    childSessionId: "demo-child",
    startedAt: DEMO_INSIGHTS_NOW - 97_000,
    source: "projection",
  },
];
