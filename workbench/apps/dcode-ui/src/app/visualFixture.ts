import type { Row } from "../zcode/rows";
import type { BackgroundWorkSummary } from "@zcode/shared/zcode-protocol-v4";
import type { GenerationRequestMetrics } from "../zcode/generationMetrics";
import type { LiveTokenSnapshot } from "./liveTokenStats";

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

export const DEMO_TOOL_NOW = 1_800_000_000_000;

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
      input: {
        file_path: "src/app/App.tsx",
        description: "separate tool controls from turn state",
      },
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
      createdAt: DEMO_TOOL_NOW - 12_000,
      startedAt: DEMO_TOOL_NOW - 12_000,
      input: { description: "run UI tests", command: "pnpm --filter @dcode/ui test" },
      outputPreview: {
        text: "running UI tests…\n12 tests passed",
        fullText: "running UI tests…\n10 tests passed\n11 tests passed\n12 tests passed",
        totalBytes: 2048,
        totalLines: 12,
        linesEstimated: false,
      },
    } as Row,
    {
      rowId: 7,
      kind: "assistantText",
      state: "streaming",
      text: "测试正在运行，等待结果…",
    } as Row,
  ];
}

/** Deterministic reproduction of the reported 1 running + 3 queued Bash group. */
export function makeToolLivenessRows(): Row[] {
  return [
    {
      rowId: 1,
      kind: "turnHeader",
      state: "running",
      activeMs: 12_000,
      outputTokens: 420,
      modelDurationMs: 1_860,
      toolDurationMs: 620,
    } as Row,
    {
      rowId: 2,
      kind: "userInput",
      text: "并行检查发布状态、仓库大小与 README 链接。",
    } as Row,
    {
      rowId: 3,
      kind: "toolCall",
      toolName: "Bash",
      status: "running",
      createdAt: DEMO_TOOL_NOW - 12_000,
      startedAt: DEMO_TOOL_NOW - 12_000,
      input: {
        description: "Check release references and repository size",
        command: "git tag --list && du -sh .",
      },
      outputPreview: {
        text: "v0.17.0\nrepository size: 184.8 MiB",
        fullText: "v0.17.0\nrepository size: 184.8 MiB",
        totalBytes: 1024,
        totalLines: 2,
        linesEstimated: false,
      },
    } as Row,
    {
      rowId: 4,
      kind: "toolCall",
      toolName: "Bash",
      status: "inputStreaming",
      createdAt: DEMO_TOOL_NOW - 10_000,
      input: {
        description: "Verify untracked state and README links",
        command: "git status --short && grep -n 'README' README.md",
      },
    } as Row,
    {
      rowId: 5,
      kind: "toolCall",
      toolName: "Bash",
      status: "inputStreaming",
      createdAt: DEMO_TOOL_NOW - 9_000,
      input: {
        description: "List GitHub repositories and commit dates",
        command: "gh repo list --json name,updatedAt",
      },
    } as Row,
    {
      rowId: 6,
      kind: "toolCall",
      toolName: "Bash",
      status: "inputStreaming",
      createdAt: DEMO_TOOL_NOW - 8_000,
      input: {
        description: "Check fixture usage and status report header",
        command: "grep -R 'fixture' scripts && head -n 5 progress/status.md",
      },
    } as Row,
  ];
}

export function makeToolBackgroundWorks(): BackgroundWorkSummary[] {
  return [
    {
      workId: "background-visual-1",
      kind: "bash",
      title: "Run integration tests in background",
      status: "running",
      startedAt: DEMO_TOOL_NOW - 45_000,
      cancellable: true,
      anchorRowId: null,
    },
  ];
}

export const DEMO_BACKGROUND_OUTPUT = {
  kind: "output" as const,
  workId: "background-visual-1",
  status: "running" as const,
  output: "integration tests started\n12 passed\n13 passed\nwaiting for final suite…",
  truncated: false,
  outputPath: "/tmp/dcode-visual-background.log",
};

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

export function makeReasoningRows(): Row[] {
  return [
    {
      rowId: 1,
      kind: "turnHeader",
      state: "completed",
      activeMs: 8_420,
      outputTokens: 680,
      modelDurationMs: 7_600,
      toolDurationMs: 820,
    } as Row,
    {
      rowId: 2,
      kind: "userInput",
      text: "为什么思考过程会突然出现？",
    } as Row,
    {
      rowId: 3,
      kind: "reasoning",
      state: "complete",
      text: [
        "先核对会话投影：reasoning 已经按文本块增量到达，问题不在核心协议。",
        "再看渲染层：默认收起的正文只在首次展开时绘制，所以看起来像整段跳出。",
        "",
        "最后把运行态展开、轻量缓冲和衬线排版拆开，既保留逐步出现的节奏，也不挤压工具与结论。",
      ].join("\n"),
    } as Row,
    {
      rowId: 4,
      kind: "assistantText",
      state: "completed",
      text: "原因是展示层默认收起，加上短思考被传输帧合并。运行态自动展开并平滑显示已到达的增量即可。",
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

export const DEMO_STATUSBAR_USAGE = {
  contextWindow: {
    usedTokens: 142_000,
    maxTokens: 200_000,
    autoCompactThresholdTokens: 170_000,
  },
  cumulative: {
    inputTokens: 68_100_000,
    outputTokens: 100_000,
    cacheReadTokens: 67_419_000,
    cacheWriteTokens: 0,
  },
};

export const DEMO_STATUSBAR_CONFIG = {
  provider: "deepseek",
  model: "deepseek-v4-pro",
  thought: "max",
  mode: "yolo",
};

export const DEMO_STATUSBAR_REQUEST_METRICS: GenerationRequestMetrics = {
  eventId: "statusbar-request-1",
  eventSeq: 1,
  sessionId: "statusbar-demo",
  requestId: "statusbar-request-1",
  // Keep a production-style long model id in the fixture so popover wrapping
  // regressions are exercised instead of hidden by the short default model.
  providerId: "minimax-m-plan",
  modelId: "cn/MiniMax-M3.1-Flash",
  occurredAt: 1_000,
  durationMs: 20_000,
  ttftMs: 1_836,
  decodeDurationMs: 18_164,
  outputTokens: 1_248,
  tps: 1_248 / 18.164,
};

function makeStatusbarLiveStats(running: boolean): LiveTokenSnapshot {
  if (!running) {
    return {
      phase: "idle",
      outputTokens: 0,
      exact: false,
      elapsedMs: 0,
      stallMs: 0,
      windowMs: 3_000,
    };
  }
  return {
    phase: "generating",
    outputTokens: 2_123,
    exact: false,
    tokensPerSecond: 53,
    avgTokensPerSecond: 40.3,
    firstTokenDelayMs: 1_200,
    elapsedMs: 52_700,
    stallMs: 2_500,
    lastSettled: {
      outputTokens: 1_966,
      exact: true,
      estimatedTokens: 2_123,
      durationMs: 68_400,
      tokensPerSecond: 28.7,
      firstTokenDelayMs: 1_100,
    },
    windowMs: 3_000,
  };
}

/** Deterministic dense status-bar fixture: 7 turns, 159 responses, 117 tok/s. */
export function makeStatusbarFixture(running = false) {
  const rows: Row[] = [];
  const outputs = [19_292, 19_292, 19_292, 19_292, 19_292, 19_292, 1_248];
  const durations = [163_640, 163_640, 163_640, 163_641, 163_641, 163_641, 18_157];
  const stepsPerTurn = [23, 23, 23, 23, 23, 22, 22];
  let response = 0;

  for (let turn = 0; turn < 7; turn += 1) {
    rows.push({
      rowId: rows.length + 1,
      kind: "turnHeader",
      state: running && turn === 6 ? "running" : "completedSuccess",
      outputTokens: outputs[turn],
      modelDurationMs: durations[turn],
      toolDurationMs: turn === 6 ? 5_843 : 1_200,
      activeMs: running && turn === 6 ? 24_000 : durations[turn] + 1_200,
    } as Row);
    for (let step = 0; step < stepsPerTurn[turn]; step += 1) {
      response += 1;
      rows.push({
        rowId: rows.length + 1,
        kind: "assistantText",
        assistantResponseId: `statusbar-response-${response}`,
        state: running && turn === 6 && step === stepsPerTurn[turn] - 1 ? "streaming" : "complete",
        text: `确定性状态栏响应 ${response}`,
      } as Row);
    }
  }

  if (running) {
    rows.push({
      rowId: rows.length + 1,
      kind: "toolCall",
      assistantResponseId: `statusbar-response-${response}`,
      toolName: "Read",
      status: "running",
      inputText: '{"file_path":"README.md"}',
      input: { file_path: "README.md" },
    } as Row);
  }

  return {
    rows,
    usage: DEMO_STATUSBAR_USAGE,
    rowsWindow: { totalCount: rows.length + (running ? 500 : 0), firstRowId: running ? 501 : 1 },
    config: DEMO_STATUSBAR_CONFIG,
    control: {
      phase: running ? "running" : "completedSuccess",
      activeWorks: running ? [{ kind: "primaryTurn", startedAt: 1_000 }] : [],
      apiRetry: null,
    },
    pendingInteractions: [],
    subagents: running ? { running: [{}, {}], endedTotal: 3 } : undefined,
    connected: true,
    liveStats: makeStatusbarLiveStats(running),
    requestMetrics: DEMO_STATUSBAR_REQUEST_METRICS,
  };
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
