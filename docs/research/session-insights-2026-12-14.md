# 会话面板、上下文洞察与任务摘要复刻调研

> 日期：2026-12-14
> 触发：用户提供两张新版 DSH 截图，要求更新参考代码、拆解功能并一比一复刻。
> 结论：截图由官方 Session Panel / Subagents / Todo 能力与社区插件 `dsh-context@0.92.0` 组合而成。dcode 可在不修改 ZCode 核心的前提下，通过现有 V4 快照、`readSession` 只读快照和 `getContextComposition` 查询复刻可见界面与主要数据语义。

## 1. 参考版本

- DSH 运行时：`0.3.0-rc.1`，由 `Runtime.getVersion` 实测。
- DSH 参考快照：`references/dsh@bb6cdc38265d`，通过 `scripts/update-references.sh dsh` 更新。
- Windows `tar` 无法创建上游示例符号链接 `apps/desktop/.env.linux.example`；更新时仅跳过该无关示例，其余快照与清单由脚本生成。
- 截图上下文卡片来自当前 profile 的 `dsh-context@0.92.0`，构建 commit `1bbfac686e4d8000a06421d5153602adec17257e`，Apache-2.0。精确源码副本保存在 gitignored `artifacts/dsh-context-0.92.0/`，仅用于审计。

## 2. 两张截图的功能清单

| 区域 | 可见功能 | 真实归属 | dcode 复刻要求 |
| --- | --- | --- | --- |
| 浮层外壳 | 环境标题、工作目录、分区折叠、Esc/外点关闭、焦点返回 | 官方 `ui-session-panel` | 1:1 结构、尺寸、交互与可访问性 |
| 上下文头部 | `235.8k / 1M tokens`、`23.6%`、当前组成条 | `dsh-context` Session Panel Card | 当前 V4 用量 + 细类别组成查询；百分比一位小数 |
| 增量图 | 最近 20 个模型请求的正增量堆叠柱、净减少红线、悬停读数、旗标 | `dsh-context` | 从持久消息的 `step-finish` usage 重建真实请求序列；无数据时明确空态 |
| 统计脚注 | 工具、命令、技能、子 Agent 计数与折叠按钮 | `dsh-context` | 工具/命令/技能从持久消息统计；子 Agent 从 V4 投影统计 |
| 子智能体区 | 分区总数徽标、状态点、标题、运行耗时/结束时间、点击打开 | 官方 `ui-subagent` activity | 合并 V4 `running/ended` 与行窗口，按 childSessionId 去重 |
| 顶部入口 | `子智能体 1`、运行中描边、窄屏仅图标/计数 | 官方 `SessionPanelToggle` island | 只统计 running/attention；点击打开同一浮层并定位子 Agent 区 |
| 输入区上方 | `任务 3已完成 · 1进行中`、默认折叠、展开列表 | 官方 `TodoDock/TodoPanel` | 优先 V4 `plan.items`，持久 `todos` 兜底；空列表不渲染 |
| 时间线入口 | Step/Turn、Total/Delta、请求详情、事件定位 | `dsh-context` | 新增上下文标签页，使用同一真实请求序列 |

## 3. 关键源码证据

### 3.1 官方外壳与活动

- Session Panel 注册、Environment 与 Toggle：`references/dsh/packages/client/ui-session-panel/src/client/index.ts:70-143`。
- 浮层尺寸、分区标题、行对齐：`references/dsh/packages/client/ui-session-panel/src/client/SessionPanel.module.css:12-125,152-359,442-666`。
- Toggle 的 island 只统计 `running/attention`：`references/dsh/packages/client/ui-session-panel/src/client/island.ts:12-21`。
- 子 Agent activity 数据与行生成：`references/dsh/packages/client/ui-subagent/src/client/index.ts:70-116`、`SubagentCatalog.tsx:481-553`。
- Todo 摘要与折叠列表：`references/dsh/packages/client/ui-conversation/src/client/skeleton/TodoPanel.tsx:51-109`。

### 3.2 `dsh-context` 卡片

- 卡片注册与外壳：`artifacts/dsh-context-0.92.0/src/client/index.ts`、`components/contextPanel.tsx:128-507`。
- 最近 21 条请求取 baseline + 20 柱：`panelSeries.ts:59-75`。
- 柱的 `gross = Σ max(delta, 0)`、`net = Σ delta`：`panelSeries.ts:38-57`。
- 当前占用优先官方 projected/sampled pressure：`headline.ts:17-47`。
- 卡片 CSS：`styles/contextPanel.css:1-75`；组成条高 10px、增量图高 52px、旗标带 14px。

## 4. ZCode 可复用数据面

### 4.1 V4 实时快照

- 当前上下文：`usage.contextWindow.usedTokens/maxTokens/breakdown/cache`。
- 当前计划：`plan.items[{id,content,status}]`，状态为 `pending/inProgress/completed`。
- 子 Agent：`subagents.childSessionIds/running/ended/endedTotal`；running 项有 `childSessionId/subagentType/title/summary/status/startedAt`，ended 预览有 `endedAt`。
- 行窗口：`toolCall/subagent/timelineMarker` 可补当前窗口统计和事件。

### 4.2 持久消息只读查询

现有 `zcodeAgentService.readSession` 返回 `ZCodeSessionStateSnapshot`，无需修改核心：

- `messages[].parts[]` 的 `step-finish` 带 `tokens:{input,output,reasoning,cache:{read,write}}`，可重建每个模型请求的真实 token 序列。
- `tool` part 带 `tool/state.input/state.output`，可统计工具调用、Bash/Pwsh 命令与 Skill 加载。
- `timeline` part 可提供压缩、模型切换等事件。
- `todos/todoGroups` 提供持久任务列表，可作为 V4 plan 的冷恢复兜底。

该查询必须使用 `runtimePolicy:"existing-only"`，避免为了打开洞察面板拉起 Agent；消息上限取满足最近 20 柱的最小窗口，并在 UI 中标注统计范围。

补充审计确认：

- 每个 model-backed step 在持久消息中产生 `step-start` + `step-finish`，`step-finish.tokens` 直接来自该次 provider usage；因此最近 20 柱是真实请求序列，不是 renderer 估算。
- `input` 已包含 cache read/write，`reasoning` 是 output 子集；总计与增量都不能重复相加。
- `contentProfile:"index"` 更适合 token/todos，但会清空 tool input/output；本实现选择 `full` 以统计 Bash/Skill 与消息组成，且只按需打开、限制返回消息数。
- `readSession` 的 `messageLimit` 在 SQLite 读取/解码之后才切片，不能降低主要读取成本；因此不在流式期间轮询，只在面板/标签页打开或显式重试时读取。
- `snapshot.todos` 是当前持久事实；V4 `plan.items` 是 TodoWrite 的实时投影。UI 用 plan 保持实时更新，persisted todos 作为冷历史兜底。

### 4.3 上下文细类别

现有 `getContextComposition({sessionId})` 返回 `system_prompt/meta_user_context/skills/tool_prompt/*_tool_schemas/messages/compact_summary` 等类别的 token 数。可映射为系统、工具、技能、消息四组；消息内部再按持久文本字符占比估计用户/助手/工具结果三段。所有组成数值沿用 `~` 估算标识，不冒充 provider 精确值。

## 5. 实现边界

- 只修改 `workbench/apps/dcode-ui` 与仓库文档/测试脚本；ZCode Agent 核心、V4 schema、Server API 均不改。
- `SessionView` 继续拥有实时会话事实；洞察面板的持久查询由 `useZCodeSession` 单独持有 loading/error/data，不写回核心快照。
- 子 Agent 列表由 V4 投影与行窗口纯函数合并；任务摘要由 plan/todos 纯函数派生。
- 时间线使用持久 `step-finish` 数据，不根据输出速度或墙钟伪造输入 token。
- 组成条的颜色复刻 DSH 七段视觉；ZCode 无法精确拆分的类别使用明确估算，并在详情中说明口径。

## 6. 验收

1. 上下文浮层包含环境、当前用量、七段组成、20 柱增量图、四项统计、子 Agent 分区。
2. 顶部子 Agent 入口只统计运行中/需处理项；点击打开浮层并定位列表。
3. 任务摘要默认折叠，完成/进行中/待办计数与真实 plan/todos 一致。
4. 上下文标签页支持 Step/Turn、Total/Delta、请求选择与事件旗标。
5. 空数据、加载、错误、窄屏、Esc、外点、焦点返回和 reduced motion 均有覆盖。
6. UI 单测、构建、smoke、UX、视觉、类型检查、Lint 与独立验收通过。
