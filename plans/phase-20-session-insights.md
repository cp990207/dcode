# Phase 20：会话面板、上下文洞察与任务摘要

> 状态：已通过 Gate（2026-12-14）
> 分支：`phase/20-session-insights`
> 调研：[docs/research/session-insights-2026-12-14.md](../docs/research/session-insights-2026-12-14.md)

## 目标

复刻 DSH 新版截图中的 Session Panel 外壳、`dsh-context` 上下文卡片、官方子 Agent 入口/列表和 Todo 摘要，并让“时间线”入口可用。界面与交互按截图 1:1 对齐；数据只使用 ZCode 现有权威投影或持久消息，不修改 Agent 核心。

## 阶段拆分

### P20-0 审计与规格（完成）

- 更新 DSH 参考快照，核对运行时与 profile 插件版本。
- 拆解截图元素、数据所有者、CSS 尺寸与交互。
- 建立本计划和 UI 行为规格。

### P20-1 数据归一化与只读查询 ✅

- 新增 `zcode/sessionInsights.ts`：解析 `readSession` 的 step-finish、tool、timeline、todos。
- 新增上下文组成映射：细类别 → 七段估算。
- 扩展子 Agent 合并：投影 running/ended + 行窗口，按 childSessionId 去重。
- 在 `ZCodeSessionClient` 增加 `loadSessionInsights()`，并行调用 `readSession(existing-only)` 与 `getContextComposition`。
- `useZCodeSession` 持有 insights loading/error/data，面板打开时按 revision 节流刷新。

### P20-2 Session Panel 与子 Agent ✅

- 新增 `SessionInsightsPopover`：环境、上下文、子 Agent 三个可折叠分区。
- 新增 `ContextDeltaChart`：20 柱、正增量堆叠、净减少红线、悬停/键盘读数。
- 新增 `SubagentList`：状态、标题、耗时、打开子会话。
- 顶栏新增子 Agent 入口；运行中显示计数与轻量描边。
- 浮层支持 Esc、外点、IME、焦点返回、窄屏与 reduced motion。

### P20-3 Todo 摘要 ✅

- 新增 `TaskDock`：默认折叠，显示完成/进行中/待办计数，展开显示任务列表。
- 数据优先 `view.plan.items`，缺失时使用 insights todos。
- 空列表不渲染；长任务单行 ellipsis；最大列表高度 180px。

### P20-4 上下文时间线 ✅

- 新增“上下文”标签页与 `ContextTimelineView`。
- Step/Turn 聚合、Total/Delta 切换、总览/自适应、横向滚动。
- 请求柱悬停与点击固定，详情显示真实 input/output/cache。
- 压缩、模型切换、子 Agent 等事件映射到最近请求旗标。

### P20-5 回归与收口 ✅

- 纯函数测试：空/畸形数据、请求序列、delta、组成映射、工具/命令/技能、todos、子 Agent 合并。
- 组件测试：浮层、图表、子 Agent 行、TaskDock、时间线控制与空态。
- UX E2E：真实会话打开面板、子 Agent 入口、任务折叠、时间线切换、390px 无溢出。
- 视觉基线：浮层、时间线、任务摘要、子 Agent 状态，明暗 × 1280/768。
- 运行 UI 单测、构建、smoke、UX、视觉、typecheck、Lint、核心边界与独立验收。

### P20-6 上下文摘要布局（2026-12-15）✅

- 按用户设计保留上方会话面板，在浮层底部新增截图中的 DSH“上下文已用”摘要卡。
- 抽出可复用 `ContextUsageSummary`；优先快照 breakdown，缺失时回退 `getContextComposition` 三组归类。
- 摘要不创建嵌套 dialog；空上下文不渲染；UX、smoke 与明暗/窄屏视觉基线覆盖顺序、图例和读数。

Gate：[docs/phase-20-gate.md](../docs/phase-20-gate.md)。独立验收 `passed=true`。

## 0.16.0 发布 ✅

- 产品版本升级为 `0.16.0`，阶段文案为 `Phase 20 · 会话面板、上下文洞察与任务摘要`。
- 提交后从干净工作区构建 ZIP、NSIS、portable 与 win-unpacked，运行桌面七项回归。
- 已创建 annotated `phase-20-done` 与 `v0.16.0` tag；发布证据见 Gate 与状态报告。

## 数据与界面验收

| 功能 | 可观察验收 |
| --- | --- |
| 环境 | 显示工作区名称与完整路径，路径可复制/可读 |
| 当前上下文 | used/max 与 V4 一致，百分比一位小数且封顶 100% |
| 组成条 | 有真实组成时七段渲染；无数据时回退三组并标注估算 |
| 增量图 | 最近 20 个 step-finish 请求；柱高按 gross，净减少显示红线 |
| 统计 | 工具/命令/技能来自持久消息；子 Agent 来自 V4 投影 |
| 子 Agent | running/ended 合并去重，运行耗时每秒更新，点击打开 childSessionId |
| 顶部入口 | 仅 running/attention 计数；窄屏保留图标与计数 |
| 任务 | 完成/进行中/待办计数正确；默认折叠；空态不渲染 |
| 时间线 | Step/Turn 与 Total/Delta 真实改变数据投影；请求详情可固定 |
| 交互 | Esc/外点关闭、焦点返回、IME 不抢键、reduced motion 生效 |

## 风险与降级

- `readSession` 在旧 CLI 或会话不在内存时失败：面板显示可重试错误，不阻塞聊天。
- 持久消息窗口不足以覆盖 20 柱：按实际数量渲染，不补造历史。
- V4 无法精确拆分消息类别：七段组成明确使用 `~` 估算，详情说明来源。
- Web connection 不保证 live telemetry：以持久 `step-finish` 为权威，live metrics 仅可选增强。
- 视觉基线更新属于有意变更：逐张审查截图差异，不以更新基线掩盖回归。
