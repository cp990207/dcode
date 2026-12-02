import type { ContextInfo } from "../zcode/context";

export interface PanelsFixture {
  plan: any;
  context: ContextInfo;
}

export const DEMO_PANELS: PanelsFixture = {
  plan: {
    items: [
      { id: "1", content: "读取入口与配置", status: "completed" },
      { id: "2", content: "补齐时间线渲染", status: "completed" },
      { id: "3", content: "验证长会话性能", status: "in_progress" },
      { id: "4", content: "整理验收证据", status: "pending" },
    ],
  },
  context: {
    used: 68_400,
    max: 200_000,
    percent: 34.2,
    threshold: 170_000,
    thresholdPercent: 85,
    level: "ok",
    cache: {
      inputTokens: 52_000,
      cacheReadTokens: 41_000,
      cacheWriteTokens: 3_200,
      hitRate: 0.79,
    },
    breakdown: [
      { source: "system_tool_schemas", label: "系统工具定义", chars: 48_000, share: 0.52 },
      { source: "messages", label: "消息历史", chars: 26_000, share: 0.28 },
      { source: "mcp_tool_schemas", label: "MCP 工具定义", chars: 12_000, share: 0.13 },
      { source: "skills", label: "Skills", chars: 6_000, share: 0.07 },
    ],
    cumulative: {
      inputTokens: 320_000,
      outputTokens: 48_000,
      cacheReadTokens: 210_000,
      cacheWriteTokens: 12_000,
    },
  },
};
