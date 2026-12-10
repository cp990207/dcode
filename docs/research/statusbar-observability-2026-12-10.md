# 状态栏信息密度与运行态可观测性调研

> 日期：2026-12-10
> 触发：用户提供 DSH 底部状态栏截图，希望复刻并补足 dcode 当前状态栏的信息展示。
> 结论：Phase 8 已具备 DSH 四段式雏形；本轮在不改 ZCode 核心、协议和 Server API 的前提下，对齐当前 DSH 的视觉与统计口径，并增加运行态、子 Agent 和窗口范围等真实可用的信息。

## 1. 现状与问题

dcode 当前状态栏由 [ComposerStatsDock.tsx](../../workbench/apps/dcode-ui/src/app/ComposerStatsDock.tsx) 与 [ContextPopover.tsx](../../workbench/apps/dcode-ui/src/app/ContextPopover.tsx) 组合，Phase 8 已实现：

1. 会话活动：轮次、步骤、会话输出速度；
2. 累计用量：总 token、缓存命中率；
3. 最近一轮：输出速度、输出 token；
4. 上下文环：已用百分比与详情浮层。

但与用户提供的当前 DSH 截图相比，仍有以下差距：

- DSH 当前把四段读数放在同一紧凑行内，组间只用留白分组；dcode 仍保留组间分隔符，视觉密度和分组节奏不同。
- dcode 只展示核心已经报告的统计，运行中的当前工具、活跃用时、API 重试、待审批、子 Agent 与连接状态没有进入状态栏。
- 子 Agent 信息是 `App.tsx` 中的裸文本，没有统一的外观、明细和窄屏策略。
- DSH 的轮次/步骤来自全量 `sessionStats` 投影；ZCode V4 只提供尾部行窗口和全量 `usage.cumulative`。dcode 必须明确区分“全量用量”和“当前窗口活动统计”，不能把窗口计数冒充全量会话计数。
- 现有测试覆盖了四段静态读数，但没有覆盖运行态、重试、审批、断线、子 Agent 和超窄屏。

## 2. DSH 状态栏组成

运行中的 Desktop 安装版本为 `@deepseek-ai/dsh-desktop-runtime 0.2.2-rc.5`，其 CLI 与客户端包版本同为 `0.2.2-rc.5`。本仓库只读参考快照为 `references/dsh@841f76d3c519`。

当前 profile 启用了 `dsh-live-token-stats@0.4.9`，因此用户截图中的状态栏不是纯官方组件：官方只注册 Activity、Usage 两个 pill，加上 InputBar 中的 ContextMeter；第三段 `68.7 tok/s · 1,248 token` 来自该插件。

| 区段 | 展示 | 数据来源 | 口径 |
| --- | --- | --- | --- |
| Activity | `N 轮 M 步 · X tok/s` | 官方 `sessionStats` 投影，缺失时回退到当前节点窗口 | 步骤 = 已结束的 assistant step；速度 = 有首 token 且 usage 合法节点的输出 token / decode 时长 |
| Usage | `X tok · 缓存命中 Y%` | 官方 `tokenUsage` 投影 | 总量 = 未缓存输入 + 缓存读 + 缓存写 + 输出；命中率 = 缓存读 / 三个输入桶之和 |
| Live / Turn | `X tok/s · N token` | 用户插件 `dsh-live-token-stats` | 当前或最近一个 step；生成中显示滑动窗口速度，空闲显示上次结算 step 的平均速度 |
| Context | 环形进度 + 百分比 | 官方 `contextPressure` / `contextBreakdown` | 百分比来自 provider 锚点的上下文压力投影；组成条按系统提示、工具、消息比例分配 |

dcode 现有的“最近一轮”是 Phase 8 的产品扩展，不是官方 DSH 底部组件。受 ZCode V4 字段限制，本轮保留该扩展并明确标注，不把它冒充为插件的 step 级实时统计。

关键参考文件：

- `references/dsh/packages/client/ui-chat/src/client/chat/StatsPills.tsx:24-83,108-119,166-176,251-347`
- `references/dsh/packages/client/ui-conversation/src/client/skeleton/ContextMeter.tsx:57-95,98-165`
- `references/dsh/packages/client/ui-chat/src/client/contract/turn-metrics.ts:12-42`
- `references/dsh/packages/session/session-stats/src/projection.ts`
- `references/dsh/packages/llm/token-meter/src/projection.ts`
- 运行中安装：`D:/Program Files/deepseek-harness/resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-client-ui-chat/src/client/chat/StatsPills.tsx`
- 当前 profile：`C:/Users/caope/.dsh/profiles/desktop/package.json:17-27`、`cordis.patch.yml:14-18`
- 实时插件：`C:/Users/caope/.dsh/profiles/desktop/node_modules/dsh-live-token-stats/README.md:19-45`、`lib/client.js:425-475`

DSH 的设计要点：

- 官方统计投影跨越分页和压缩，不随当前窗口变化；
- 官方 step 只统计已结束的 step，运行中的当前 step 不计入；
- 官方速度是首 token 到消息结算的 decode 吞吐，不是整轮墙钟速度；
- 实时插件段是 step 级扩展，依赖 Host 拦截 `llm/stream` 和浏览器轮询，V4 快照无法等价提供；
- 无真实计时时不伪造速度；
- 无计费输入时不显示缓存命中；
- 99.95% 不会被四舍五入成 100%；
- 每个 pill 可打开自己的明细，Esc 和外部点击关闭；
- 明暗主题、窄屏和可访问名称都由同一组件结构保证。

## 3. ZCode V4 可映射字段

| dcode 需要的信息 | ZCode V4 来源 | 可映射性 |
| --- | --- | --- |
| 轮次 | `rows.window` 中的 `turnHeader` | 可映射，但仅当前加载窗口 |
| 步骤 / 响应数 | `assistantResponseId` 去重 + 无 ID 的 `assistantText` | 仅代理值；不能等价于 DSH 已结束 step 数 |
| 会话速度 | `turnHeader.outputTokens` + `modelDurationMs` | 仅近似；普通 Provider 可能没有 `modelDurationMs`，此时隐藏速度 |
| 累计输入 / 输出 / 缓存 | `usage.cumulative.inputTokens/outputTokens/cacheReadTokens/cacheWriteTokens` | 完整可映射；`inputTokens` 已包含缓存桶 |
| 缓存命中率 | `cacheReadTokens / inputTokens` | 与 DSH 等价，不重复加缓存桶 |
| 最近一轮 | 最后一个有用量或运行中的 `turnHeader` | 可映射，但属于 dcode 扩展，不是 DSH 官方底部段 |
| step 级实时速度 / TTFT | V4 snapshot 未提供逐 delta 时间戳与 step usage | 不可映射；截图插件段无法真实复刻 |
| 上下文 | `usage.contextWindow.usedTokens/maxTokens/breakdown` | 完整可映射；不是 DSH 的 provider-anchored projectedTokens |
| 当前工具 / 活跃用时 | `toolCall.status/toolName`、`turnHeader.activeMs` | 可映射当前窗口 |
| API 重试 | `control.apiRetry.attempt/maxAttempts/nextRetryAt/reasonCode` | 完整可映射 |
| 待审批 | `pendingInteractions[kind=permission]` | 完整可映射 |
| 子 Agent | `subagents.running/endedTotal`，缺失时回退 `subagent` 行 | 完整可映射 |
| 连接状态 | dcode 客户端连接状态 | UI 本地真实状态 |
| 全量轮次 / 步骤 / TTFT | V4 snapshot 未提供 | 不可映射；除非修改核心并先立 ADR，本轮不做 |

协议证据：

- `workbench/.work/zcode/packages/shared/src/zcode-protocol-v4/snapshot.ts:134-146,197-215,510-519,551-597`
- `workbench/.work/zcode/packages/shared/src/zcode-protocol-v4/rows.ts:66-115`
- `workbench/apps/dcode-ui/src/zcode/rows.ts:6-67`
- `workbench/apps/dcode-ui/src/app/composerStats.ts:66-139`

## 4. 方案与边界

### 4.1 保留四段式主体

- Activity、Usage、Turn、Context 的顺序、图标和读数格式保持用户截图风格。
- 明确 Turn 是 dcode 的“最近一轮”扩展；不宣称复刻截图插件的 step 级实时统计。
- 组间移除多余分隔符，用统一间距分组；组内仍保留 `·`。
- 最近一轮单位统一为 `token`，与截图文案一致。
- Context 继续使用 14px 环形进度，保持在最右。

### 4.2 增加真实运行态

新增一个紧凑的运行时 pill，按以下优先级展示唯一状态：

1. 连接已断开；
2. 待审批；
3. API 重试；
4. 主任务运行中（当前工具 + 活跃用时）；
5. 无运行时状态时不渲染，避免空闲噪音。

子 Agent 单独显示运行/结束数量，点击可查看明细。运行时 pill 与子 Agent pill 都使用既有浮层模式，不引入新交互范式。

### 4.3 明确统计范围

- 累计 token 明确来自核心全量投影。
- 轮次、步骤、工具数和当前工具来自当前加载窗口。
- 当 snapshot 报告 `rows.totalCount` 大于已加载行数时，在 Activity 明细中显示“当前加载窗口”，不把窗口计数写成全量会话计数。
- 速度只在存在可信模型时长时显示；运行态可使用核心 `activeMs`，但不把 wall clock 当成 decode 速度。

### 4.4 组件与状态所有权

- `composerStats.ts` 继续作为纯派生层，不持有可变状态。
- 新增 `runtimeStatus.ts` 纯函数派生运行态，组件只读取结果。
- 新增通用 `StatPopoverButton.tsx`，让统计、运行时和子 Agent 共用同一浮层行为。
- `ComposerStatsDock` 负责统计区组合；`App.tsx` 只传入 `view` 和连接状态。
- 弹层开合是组件本地状态；会话事实仍由 ZCode snapshot/delta 单一拥有。

本次不改变 ZCode 核心、V4 协议、Server API、桌面壳或 references，不新增架构决策 ADR；相关边界已由 ADR-001/002 覆盖。

## 5. 测试与验收

- 纯函数：空态、缺字段、运行态优先级、重试、审批、断线、子 Agent、窗口截断。
- 组件：静态四段读数、运行时 pill、子 Agent pill、明细浮层结构。
- UX E2E：DSH 对齐读数、运行时读数、浮层 Esc/外点、768px 与 390px 无横向溢出。
- 视觉：新增 idle 与 running 两个状态栏目标，明暗 × 1280/768 基线更新。
- 回归：UI 单测、构建、smoke、UX、视觉、类型检查、Lint、架构检查、核心边界、`git diff --check`。
- 独立验收：全新子代理亲自执行相关命令并返回 JSON；只有 `passed=true` 且 evidence 非空才收口。

## 6. 风险

- ZCode 的全量轮次/步骤无法从 UI 层恢复；本轮明确标注窗口范围，不伪造全量数据。
- 普通 Provider 缺少 decode 时长时速度会隐藏；这是诚实降级，不是回归。
- 状态栏在超窄屏可能拥挤；通过分级隐藏和图标-only 运行时 pill 解决。
- 视觉基线依赖本机字体与浏览器；按既有策略更新并复跑。
