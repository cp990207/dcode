# 事件模型映射：ZCode V4 → DSH 展示

> 目标：确定新 UI 的最小数据契约。结论：ZCode V4 的 `ConversationRow` + `pendingInteractions` + `fileChanges` + `usage` 能覆盖 DSH 展示模型的核心；主要缺口是 DSH 的“轨迹/上下文”视图没有直接对应，需要从 V4 的 `turnHeader`、`request` 与工具行派生。

## 1. 总映射

| DSH 展示概念 | ZCode V4 来源 | 映射方式 | 缺口 |
| --- | --- | --- | --- |
| 会话列表 | `sessions-index` topic / `sessionSummary` | 直接映射（id、title、updatedAt、running） | 无 |
| 用户消息 | `userInput` row | 直接映射 | 无 |
| 助手流式文本 | `assistantText` row + `row.delta` path `text` | 增量追加 | 无 |
| 推理/思考 | `reasoning` row | 直接映射（可折叠） | 无 |
| 工具调用 | `toolCall` row（`status`/`inputText`/`input`/`output`/`progress`） | 映射为 DSH `ToolRow` | 参数流需处理 `inputText` 增量 |
| 工具错误 | `toolCall.status="error"` + `{code,message}` | 错误卡片 | 无 |
| 审批请求 | `pendingInteractions[kind="permission"]` | `ApprovalCardInput` | 需要把 option/风险文案映射为 title/description/warning |
| 审批响应 | `resolveInteraction` command | `onAllow/onReject/onAlways` | 无 |
| 文件 diff | `conversationFileChangesV4.items[].patches[]`；或 `toolResultDisplay.kind="file_diff"` | `DiffHunk[]` | 需把 `oldStart/oldLines/...` 转为 old/new 文本 |
| 文件变更卡 | `conversationFileChangesV4` | 变更列表 | 无 |
| 计划 | `snapshot.plan`、`sessionConfig.planEnabled`、`ExitPlanMode` 行 | `SubmittedPlan` / `PlanProjection` | 需要将 plan markdown 从工具行提取 |
| 待办 | 工具行中的 todo 工具（若使用） | `TodoItem[]` | ZCode 是否原生 todo 待确认 |
| token 用量 | `snapshot.usage`、`v4/conversation/usage` | `TurnTokenUsage` / UsagePill | 字段名需对照 |
| 上下文压力 | 待确认 ZCode 是否暴露 context window/压缩状态 | `ContextPressureProjection` | **可能缺失**，可先隐藏 |
| 子 Agent | `subagent` row + `subagents` projection | 子会话/树 | 无 |
| 错误 | `turnHeader.state="failed"`、`sessionControl.lastError` | `TurnErrorNode` | 无 |
| 请求/上下文轨迹 | V4 `request` 相关行/快照字段（待确认） | DSH 轨迹视图 | **部分缺口**，MVP 可先不做 |

## 2. 最小 MVP 事件集

Phase 1 必须支持：

```text
sessions-index snapshot/delta
conversation snapshot
userInput
assistantText (streaming)
toolCall (input/running/success/error)
pendingInteractions (permission)
resolveInteraction
conversationFileChanges (diff)
usage
turnHeader (turn 状态/耗时)
error
```

Phase 2 再补：

```text
reasoning
subagent
plan
compaction
hooks
request/context timeline
```

## 2.1 S1 实测帧结构（2026-12-02）

来自 `artifacts/spikes/s1-connect.log`：

```jsonc
{
  "wireVersion": 3,
  "kind": "complete",
  "deliveryKind": "online",
  "logicalFrameId": "...",
  "logicalFrameOrdinal": 4,
  "topic": "conversation/sess_...",
  "subscriptionId": "sub-...",
  "frame": {
    "topic": "conversation/sess_...",
    "subscriptionId": "sub-...",
    "fromSeq": 23,
    "toSeq": 24,
    "payload": {
      "kind": "snapshot" | "deltas",
      // snapshot: { snapshot: ConversationSnapshot }
      // deltas: { deltas: Delta[] }
    }
  }
}
```

Delta ops observed：

- `row.appended` / `row.upserted`：完整行对象（turnHeader/userInput/assistantText/toolCall）
- `row.delta`：文本增量（`path: "text"` 等）
- `state.updated`：`revision`、`usage`、`control`、`availability`

实测行字段：

| 行 | 字段 |
| --- | --- |
| `turnHeader` | `state`（running/completedSuccess）、`startedAt`、`endedAt`、`activeMs`、`outputTokens`、`origin` |
| `assistantText` | `text`、`state`（streaming/complete）、`assistantResponseId`、`actions` |
| `userInput` | 文本内容（S1 已出现） |
| `usage.contextWindow` | `usedTokens`、`maxTokens`、`cache`、`breakdown[]` |
| `usage.cumulative` | `inputTokens`、`outputTokens`、`cacheReadTokens`、`cacheWriteTokens` |
| `control` | `phase`、`sessionEnded`、`canStop`、`lastError` |
| `availability` | fork/compact/switchModelConfig/rewindFiles 等 |



## 3. 字段对照（S1 后更新）

| 展示字段 | ZCode V4 | 状态 |
| --- | --- | --- |
| 消息 id | `row.rowId` | 已确认 |
| 角色 | `row.kind`（`userInput`/`assistantText`） | 已确认 |
| 文本增量 | delta `{rowId, path:"text", append}` | 已确认 |
| 工具名 | `toolCall.toolName` | schema 已确认（运行待 Phase 1） |
| 工具参数 | `toolCall.input` / `inputText` | schema 已确认 |
| 工具结果 | `toolCall.output` / `outputPreview` | schema 已确认 |
| 工具状态 | `toolCall.status` | schema 已确认 |
| 审批选项 | `pendingInteractions.payload` | 待运行确认 |
| diff hunks | `fileChanges.items[].patches[]` | schema 已确认（运行待 Phase 1） |
| 用量 | `snapshot.usage`（contextWindow/cumulative） | 已确认 |
| 上下文窗口 | `usage.contextWindow.usedTokens/maxTokens` | 已确认 |

> 无法映射的字段标注“隐藏/降级”，不阻塞 MVP。

## 4. 设计决策

1. 新 UI 内部使用一个 **ConversationViewModel**，由 V4 行/快照投影而来；组件不直接依赖 ZCode 类型。
2. 工具卡按 `toolCall.status` 驱动状态机；流式参数用 `inputText` 增量。
3. 审批卡从 `pendingInteractions` 生成；决策回传 `resolveInteraction`。
4. diff 统一为 `DiffHunk[]`，无论来源是工具结果还是文件变更。
5. 用量/上下文缺失时隐藏对应 pill（DSH 的优雅降级惯例）。
