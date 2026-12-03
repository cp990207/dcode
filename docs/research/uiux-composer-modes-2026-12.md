# 输入区模式与状态审计（2026-12）

> 触发：第四轮试用反馈（2026-12-03）。范围：输入区模式、计划面板、底部状态栏。
> 结论：三项都能在不改 ZCode 核心的前提下完成；模式切换复用 V4 `switchCollaborationMode`，状态栏数据已全部在快照中。

## 1. 现状盘点

| 编号 | 位置 | 现状 | 问题 |
| --- | --- | --- | --- |
| UX-042 | `App.tsx:1979` | 输入区左下角为静态文本 `工作区内修改` | 不可选择、不反映核心 `config.mode`、完全访问等模式无法触达 |
| UX-043 | `App.tsx:803` | `view.plan` 存在时渲染 `PlanPanel` | 面板始终完全展开，长计划占用大量纵向空间 |
| UX-044 | `PlanPanel.tsx` | 头部只有“计划 + 进度” | 无折叠入口、无当前步骤摘要、无键盘交互 |
| UX-045 | `App.tsx:874-890` | 状态栏为“轮 / 行 / tok / 上下文环” | 缺少 DSH 的轮步、速度、缓存命中与最近一轮读数 |
| UX-046 | `zcode/connection.ts` | 只有 `switchModel`，无模式命令 | 核心模式能力未暴露；无 CAS 收敛 |
| UX-047 | `app/` | 无模式偏好/统计纯函数 | 模式无法跨会话记忆；统计逻辑会散落在 JSX |

证据：

- 模式静态文本：`workbench/apps/dcode-ui/src/app/App.tsx:1979`。
- 计划无条件渲染：`workbench/apps/dcode-ui/src/app/App.tsx:803`、`PlanPanel.tsx:8-35`。
- 状态栏结构：`App.tsx:874-890`。
- 连接层命令：`connection.ts:533-556`（仅模型）。
- 快照字段：`view.config.mode/planEnabled`（`apps/dcode-ui/src/zcode/rows.ts:11`）、`view.usage.cumulative/contextWindow`、`row.kind=turnHeader`。

## 2. 参考实现事实

### 2.1 ZCode 模式

- V4 命令：`switchCollaborationMode { mode }`，值域 `["build","edit","plan","yolo","guarded"]`；`auto` 明确不进 UI 命令面。
  - `references/zcode/packages/shared/src/zcode-protocol-v4/command.ts:349-354`。
- 核心 `CollaborationMode`：`plan | build | edit | yolo | guarded | auto`。
  - `references/zcode/apps/zcode-cli/packages/adapters/src/storage/session-store/codecs.ts:28-37`。
- 中文文案（ZCode UI）：
  - `mode.label.glm.plan = 计划模式`，`plan` 说明“编辑前先出计划”；
  - `mode.label.glm.build = 变更前确认`，说明“改文件前先问我”；
  - `mode.label.glm.guarded = 自主模式`，说明“在有风险时询问”；
  - `mode.label.glm.yolo = 完全访问`，说明“减少确认次数”。
  - `references/zcode/packages/ui/src/i18n/locales/zh-CN.ts:7608-7634`。
- 完全访问风险确认：标题“要启用完全访问吗？”，列出文件/终端/网络三类风险，需勾选“我已了解风险，并对自己的数据安全负责”后“确认启用”。
  - `zh-CN.ts:7617-7630`。
- 模式切换为 CAS 命令；宿主用 stale ACK 的 `revisionAtDecision` 收敛后重试。
  - `references/zcode/packages/services/src/zcode-agent/zcodeTaskServiceAdapter.ts:1118-1168`。

### 2.2 DSH 状态栏

- 组件：`ActivityPill`（轮/步 + 会话速度）、`UsagePill`（累计 token + 缓存命中）、`TurnUsagePanel`（本轮用量）、上下文环。
  - `references/dsh/packages/client/ui-chat/src/client/chat/StatsPills.tsx:245-380`。
- 文案：`stats.counts = {turns} 轮 {steps} 步`；`stats.cacheHit = 缓存命中 {percent}%`；`message.tokensPerSecond = {tps} tok/s`；`message.turnUsage.count = {count} tok`。
  - `references/dsh/packages/client/ui-chat/src/client/locale.ts:85-90,207-217`。
- 语义：`steps` = assistant 节点数；会话速度 = `decodeTokens / decodeMs`；缓存命中 = `cacheRead / (uncachedInput + cacheRead + cacheWrite)`；无计费输入时不显示。
  - `StatsPills.tsx:58-137,275-310`。

### 2.3 ZCode 快照可用字段

- `config.mode`：会话协作模式，默认 `build`；`planEnabled` 独立标记。
  - `references/zcode/packages/shared/src/zcode-protocol-v4/session-config.ts:12-32`。
- `usage.cumulative`：`inputTokens/outputTokens/cacheReadTokens/cacheWriteTokens`；`contextWindow.usedTokens/maxTokens`。
  - `references/zcode/packages/shared/src/zcode-protocol-v4/snapshot.ts:197-216`。
- `turnHeader`：`outputTokens`、`modelDurationMs`、`toolDurationMs`、`startedAt/endedAt/activeMs`、`state`。
  - `references/zcode/packages/shared/src/zcode-protocol-v4/rows.ts:60-110`。

## 3. 决策

1. 模式菜单只放用户点名的四档：`plan/build/guarded/yolo`；`edit` 不作为候选，历史值归一为 `build`。
2. 完全访问沿用 ZCode 的二次确认语义；确认后才发送命令。
3. 模式按工作区持久化（`localStorage`），新会话创建后自动套用；打开已有会话以核心快照为准。
4. 状态栏采用 DSH 四段式：会话活动、累计用量、最近一轮、上下文环；前两段提供明细浮层。
5. 统计全部由纯函数从 `view` 派生，不改协议、不新增 Server API。

## 4. 非目标与风险

- 不实现计划独立 toggle（ZCode 桌面端最新形态），维持“计划模式”作为四档之一。
- 运行中切换模式由核心裁决；UI 只保证不阻塞输入与不提前改选中态。
- **速度口径限制**：核心的 `turnHeader.modelDurationMs` 只在 highspeed Provider 下写入；普通轮次没有可靠的 decode 时长。状态栏只在有 `modelDurationMs`（或运行中有 `activeMs`）时显示 tok/s，其余显示 token 数，绝不把整轮 wall time 当 decode 速度。
- 缓存字段在不同 Provider 可能全为 0：隐藏缓存命中，不显示 `0%` 噪声；部分命中不会四舍五入成 100%（99.95% 保持 99.95%）。
- `usage.cumulative.inputTokens` 已包含 cache read/write（AI SDK v6 口径），总量按 `input + output` 计算，不重复加缓存桶。
- 行计数来自 tail window；超长会话的“轮/步”可能少于全量历史，累计 token 仍来自全量 `usage.cumulative`。
- 计划折叠不持久化到服务端；同一浏览器会话内保持。

## 5. 验证计划

- 单测：`accessModes`、`cas`、`composerStats`、`panels`（ModeMenu/PlanPanel/状态栏）。
- E2E：四档切换、完全访问取消/确认、新会话继承、计划折叠高度、状态栏读数。
- 视觉：`mode-menu`、`plan-collapsed`、`statusbar-stats`（明暗 × 1280/768）。
- 回归：构建、单测、smoke、UX E2E、韧性、视觉、启动、数据、核心边界、doctor。
