# DSH UI 组件盘点

> 结论：DSH 的视觉原语（`ui-primitives`）、store、dockkit、主题 CSS、`ToolRow`、`DiffBlock`、`ApprovalCard`、`TodoPanel`、`TurnUsagePanel` 可脱离 Cordis 复用；完整 `ChatView`/`InputBar`/`SidebarRoot` 与 Cordis slot/loader 深耦合，建议只借鉴交互与 DOM 结构。

## 1. 前端架构

```text
index.html → apps/web/src/main.ts → AppWebEntry
  → Cordis Loader → 各 client 插件 apply(ctx)
  → ui-renderer 挂 React root → ui-layout AppFrame 填 root slot
```

- 入口：`apps/web/src/main.ts:3-37`；`packages/client/web/src/boot.ts:23-102`。
- Client 包由 tsdown 构建为 DSH module-loader bundle（`packages/client/tsdown.client.ts:1-30`），**不是普通 ESM 组件库**。
- 组件树由 slot 组成：`ui-slots/src/client/index.ts:26-116`、`ui-renderer/src/client/registry.ts`。
- 状态：`dsh-client-store`（zustand vanilla + immer，React-free）；React 绑定 `useSyncExternalStoreWithSelector`。
- 传输：HTTP POST unary + `/api/remote.mux` WebSocket 多路复用；`session.follow` 推 snapshot/event/assistant-stream。

## 2. 组件复用清单

| 组件 | 路径 | 依赖 | 评级 |
| --- | --- | --- | --- |
| `DiffBlock` / `DiffHunk` | `ui-primitives/src/client/DiffBlock.tsx:18,168` | React + `diff` + shiki | **直接复用** |
| `ToolRow` | `ui-tool/src/client/tool/components/ToolRow.tsx:32-171` | `ui-primitives` + 文案 | **直接复用**（需自备 `useDisclosure`） |
| `ToolDetails` | `ui-tool/src/client/tool/components/ToolDetails.tsx:119` | `CodeBlock` / `MarkdownText` | **直接/适配** |
| `ToolRow` 模型 | `ui-tool/src/client/tool/models/tool-call-model.ts:396` | 纯 TS | **直接复用** |
| `diffCardModel` | `ui-tool/.../models/diff-card-model.ts:15-102` | 纯 TS | **直接复用** |
| `ApprovalCard` | `ui-approval/src/client/ApprovalCard.tsx:14` | `renderSlot` + `useDocumentPortal`（空实现可） | **适配后复用** |
| `PendingApproval` 类型 | `ui-approval/src/client/contract/slots.ts:84` | 纯 TS | **直接复用** |
| `TodoPanel` | `ui-conversation/.../skeleton/TodoPanel.tsx:65` | 普通 props + `t` | **直接复用** |
| `TurnUsagePanel` | `ui-chat/.../TurnUsagePanel.tsx:31` | 普通 props + `t` | **直接复用** |
| `ContextMeter` | `ui-conversation/.../ContextMeter.tsx:49` | `useProjection` | **适配**（换 selector hook） |
| `ChatView` / `ChatFlow` / `ChatNodeSeat` | `ui-chat/src/client/chat/*` | slot + `useChat*` + `useSession` | **仅参考/适配** |
| `InputBar` | `ui-conversation/.../InputBar.tsx:46` | Lexical + input machine + 附件 + 快捷键 | **仅参考**（建议重写） |
| `SidebarRoot` / `WorkspaceBrowser` | `ui-sidebar` / `ui-workspace` | `ctx.layout`、services、shortcuts | **仅参考** |
| `ui-dockkit` | `packages/client/ui-dockkit` | 纯 TS + `ui-primitives` | **直接复用** |
| 主题 CSS | `ui-theme/src/styles/{design-platform,base,scrollbar,focus,shiki}.css` | 纯 CSS | **直接复用** |
| `ui-primitives` 其他 | Button/Tooltip/DisclosureRow/StateDot/CodeBlock/MarkdownText/JsonTree | React + 第三方 | **直接复用** |

## 3. 关键数据契约

### 3.1 ChatSnapshot（时间线）

`ui-chat/src/client/contract/snapshot.ts:111`

- `order: string[]`
- `nodes: ChatNodeStore`
- `locations`、`navigation`、`timeline`、`legacy`

ChatNode 类型：`contract/chat-nodes.ts`（`assistant-step`、`tool-call`、`turn-tail`、`turn-error` 等）。

### 3.2 工具卡

`ToolRow` 需要：

`variant`、`title`、`summary`、`bodyRaw`、`output`、`terminal`、`diff`、`read`、`search`、`web`、`details`、`state`、`filePath`、`onOpenFile`、`inspect`、`useDisclosure`、`t`。

最小 diff 数据：`DiffHunk[] = { path, oldText, newText }`。

### 3.3 审批

`ApprovalCardInput`（`ui-approval/src/client/contract/slots.ts:207`）：

`requestKey`、`title`、`description`、`warning`、`subject`、`callId`、`allowLabel`、`canAnswer`、`onAllow`、`onReject`、`onAlways`。

决策：`allowed-once | rejected | cancelled | unavailable`。

### 3.4 Todo / Usage / Plan

- `TodoItem { content, status: 'pending'|'in_progress'|'completed' }`
- `TokenUsageProjection`、`ContextPressureProjection`、`ContextBreakdownProjection`（`llm/token-meter/src/projection.ts`）
- `TurnTokenUsage`（`ui-chat/src/client/contract/chat-nodes.ts:81`）
- `SubmittedPlan { callId, markdown, title }`；`PlanProjection { active, pending }`

## 4. 复用路径

### 路径 A（推荐先做）：只复用视觉原语

复制 `ui-primitives`（DiffBlock/CodeBlock/Tooltip/DisclosureRow/StateDot/MarkdownText/JsonTree）、`ui-theme` token CSS、`ToolRow` + 模型、`TodoPanel`、`TurnUsagePanel`。

- 优点：零 Cordis，改动小。
- 缺点：时间线折叠/分组/流式要自己实现。

### 路径 B（高收益）：复用 conversation 装配核心

复制 `ui-conversation` 的 contract/assembler/registries、`ui-chat` 的 conversation-nodes 与 `chat-snapshot-builder`，用自建事件窗口驱动；审批/diff/todo/token 作为独立卡片接入。

- 优点：时间线折叠/分组逻辑成熟。
- 风险：`UiConversation`/`ConversationBinding` 是 Cordis Service，需要自写轻量 binding；需要实测。

### 路径 C（不推荐）：整体嵌入 DSH Client

需要 Cordis Loader、module table、动态 bundle；等于带走 DSH 运行时，适合直接 `dsh web` + iframe，而非外部 React 应用。

## 5. 许可

- DSH 根许可 MIT（`LICENSE:1-3`），各 UI 包 `license: MIT`。
- 复制代码需保留版权与许可文本；字体 Montserrat 为 SIL OFL 1.1，需附带 OFL。
- 品牌：不得用 “DeepSeek Harness” 作为项目名（`BRAND_GUIDELINES.md`）；MIT 不包含商标授权。

## 6. 测试参考

- `apps/web/tests/approval-composer.e2e.ts`、`context-meter.e2e.ts`、`diff-context.e2e.ts`、`tool-details.e2e.ts`、`plan-review.e2e.ts`、`todo-row.expected.e2e.ts`、`chat-flow-layout.e2e.ts`、`session-replay-reload.e2e.ts`。
- DSH 的回归基线是 ARIA snapshot + session JSONL + workspace expected，没有像素级 screenshot diff；我们可自行加 Playwright 截图基线。
