import type { Row } from "../zcode/rows";

/** Deterministic usage for the status-bar visual target. */
export const DEMO_VISUAL_USAGE = {
  contextWindow: {
    usedTokens: 4_000,
    maxTokens: 200_000,
    autoCompactThresholdTokens: 170_000,
  },
  cumulative: {
    inputTokens: 1_600_000,
    outputTokens: 80_000,
    cacheReadTokens: 1_488_000,
    cacheWriteTokens: 12_000,
  },
};

/**
 * Deterministic rows for the visual baseline. No timestamps, random data or
 * live session state are allowed here; changing this fixture requires a
 * baseline update.
 */
export function makeToolProcessRows(): Row[] {
  return [
    {
      rowId: 1,
      kind: "turnHeader",
      state: "running",
      activeMs: 2_480,
      outputTokens: 420,
      modelDurationMs: 1_860,
      toolDurationMs: 620,
    } as Row,
    {
      rowId: 2,
      kind: "userInput",
      text: "检查工具调用展示，并修复发现的问题。",
    } as Row,
    {
      rowId: 3,
      kind: "toolCall",
      toolName: "Read",
      status: "success",
      input: { file_path: "src/app/App.tsx" },
      outputPreview: { text: JSON.stringify({ text: "import { ToolGroup } from './ToolCall'" }) },
      durationMs: 38,
    } as Row,
    {
      rowId: 4,
      kind: "toolCall",
      toolName: "Edit",
      status: "success",
      input: { file_path: "src/app/App.tsx", description: "separate tool controls from turn state" },
      outputPreview: { text: JSON.stringify({ text: "Updated src/app/App.tsx" }) },
      durationMs: 126,
    } as Row,
    {
      rowId: 5,
      kind: "assistantText",
      state: "completed",
      text: "已拆分工具与轮次状态，继续运行测试确认。",
    } as Row,
    {
      rowId: 6,
      kind: "toolCall",
      toolName: "Bash",
      status: "running",
      input: { description: "run UI tests", command: "pnpm --filter @dcode/ui test" },
    } as Row,
    {
      rowId: 7,
      kind: "assistantText",
      state: "streaming",
      text: "测试正在运行，等待结果…",
    } as Row,
  ];
}

export function makeToolErrorRows(): Row[] {
  return [
    {
      rowId: 1,
      kind: "turnHeader",
      state: "completed",
      activeMs: 860,
      outputTokens: 180,
      modelDurationMs: 520,
      toolDurationMs: 340,
    } as Row,
    {
      rowId: 2,
      kind: "userInput",
      text: "修复这个文件的写入问题。",
    } as Row,
    {
      rowId: 3,
      kind: "toolCall",
      toolName: "Write",
      status: "error",
      input: { file_path: "src/protected.ts", content: "export const ready = true;" },
      error: { message: "EACCES: permission denied, open 'src/protected.ts'" },
      durationMs: 340,
    } as Row,
    {
      rowId: 4,
      kind: "assistantText",
      state: "completed",
      text: "写入失败：当前目录没有权限。请检查文件权限后重试。",
    } as Row,
  ];
}

export function makeLeadingToolRows(): Row[] {
  return [
    {
      rowId: 1,
      kind: "toolCall",
      toolName: "Read",
      status: "success",
      input: { file_path: "README.md" },
      outputPreview: { text: JSON.stringify({ text: "# dcode" }) },
      durationMs: 42,
    } as Row,
    {
      rowId: 2,
      kind: "assistantText",
      state: "completed",
      text: "已读取 README，这是快照尾部没有轮次头时的结论。",
    } as Row,
  ];
}

export function makeVisualRows(): Row[] {
  return [
    {
      rowId: 1,
      kind: "turnHeader",
      state: "completed",
      activeMs: 842,
      outputTokens: 520,
      modelDurationMs: 5_120,
      toolDurationMs: 842,
    } as Row,
    {
      rowId: 2,
      kind: "userInput",
      text: "请检查 README，并给出下一步建议。",
    } as Row,
    {
      rowId: 3,
      kind: "toolCall",
      assistantResponseId: "visual-response-1",
      toolName: "Read",
      status: "success",
      input: { file_path: "README.md" },
      outputPreview: { text: JSON.stringify({ text: "# dcode\n\n个人编码工作台" }) },
      durationMs: 42,
    } as Row,
    {
      rowId: 4,
      kind: "assistantText",
      assistantResponseId: "visual-response-1",
      state: "completed",
      text: [
        "## 结论",
        "",
        "已读取 README，建议补充 **安装步骤** 与运行示例。",
        "",
        "- 安装依赖",
        "- 配置 Provider",
        "- 运行验证",
        "",
        "```ts",
        "const value = 1;",
        "console.log(value);",
        "```",
        "",
        "| 项目 | 状态 |",
        "| --- | --- |",
        "| 文档 | OK |",
      ].join("\n"),
    } as Row,
    {
      rowId: 5,
      kind: "turnHeader",
      state: "completed",
      activeMs: 1_280,
      outputTokens: 310,
      modelDurationMs: 2_980,
      toolDurationMs: 410,
    } as Row,
    {
      rowId: 6,
      kind: "userInput",
      text: "再检查一下错误处理。",
    } as Row,
    {
      rowId: 7,
      kind: "assistantText",
      assistantResponseId: "visual-response-2",
      state: "completed",
      text: "当前错误处理集中在连接层，建议在 UI 上保留可重试入口。",
    } as Row,
  ];
}
