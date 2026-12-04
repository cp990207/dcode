# Phase 8：输入区模式与状态（2026-12-03）

> 目标：落实第四轮反馈——输入区左下角从静态“工作区内修改”改为四档可选模式；计划面板可折叠；底部状态栏参考 DSH 改为四段式读数。
> 分支：`phase/8-composer`（基于 `main`，tag `p8-start`）。
> 审计：[docs/research/uiux-composer-modes-2026-12.md](../docs/research/uiux-composer-modes-2026-12.md)。
> 证据：`artifacts/p8/`（gitignored）。

## 0. 范围与非目标

**范围内**

- 输入区模式选择器：计划模式 / 变更前确认 / 自主模式 / 完全访问。
  - 复用 V4 `switchCollaborationMode`（值域 `plan|build|guarded|yolo`，`edit` 不进入菜单）。
  - 完全访问必须经过风险确认；取消不改变当前模式。
  - 按工作区记住上次选择；新会话自动套用；打开已有会话以核心 `config.mode` 为准。
  - 触发失败内联提示，不静默、不提前改 UI 状态。
- 计划面板折叠：头部保留进度与当前步骤摘要，默认收起，可展开全部步骤；键盘可达。
- 状态栏四段式：
  1. 会话活动：`N 轮 M 步 · X tok/s`
  2. 累计用量：`X tok · 缓存命中 Y%`
  3. 最近一轮：`X tok/s · N tok`
  4. 上下文环：现有百分比触发器（右侧）。
  - 前两段可点击查看明细（模型/工具用时、输入/缓存读/缓存写/输出）。
- 单测、UX E2E、视觉基线、全量回归、Gate 文档。

**非目标**

- 不修改 ZCode 核心；不新增 Server API；不改 V4 协议。
- 不实现 `edit`（自动编辑）菜单项；核心仍可能投影该历史值，UI 回落显示“变更前确认”。
- 不实现 Agent Team 开关、计划独立 toggle、模式运行中禁用策略（沿用核心可切换能力）。
- 不重构 `styles.css`；新模式/统计样式放独立 CSS 文件。
- 不做状态栏历史曲线、导出或图表。

## 1. 任务拆分

### P8-0 审计与计划

- 分析用户截图与反馈，核对 ZCode 模式文案/协议、DSH `StatsPills` 与 `token-format`。
- 记录协议事实：`switchCollaborationMode`、`config.mode/planEnabled`、`usage`、`turnHeader` 工时字段。
- 落库审计、本计划、路线图与状态文档；建立分支与 `p8-start` tag。
- **验收**：审计含 UX-042…047 编号、证据文件:行号、决策与非目标。

### P8-1 四档模式选择器

#### P8-1.1 连接层模式命令

- `connection.ts` 新增 `switchCollaborationMode(mode)`：
  - 发送 V4 `switchCollaborationMode`，携带当前 `baseRevision/baseLogEpoch`；
  - 遇到 stale/冲突 ACK 时用回执最新 revision 重试一次（与 ZCode `sendHostCasCommandV4` 同语义）；
  - 仅 `accepted|noop|duplicate` 视为成功，其余抛出可读错误。
- 抽出纯函数 `zcode/cas.ts`（revision 收敛判定），便于单测。
- **验收**：模式切换成功后 `view.config.mode` 在下一帧变为目标值；stale 只重试一次。
- **验证**：`cas.test.ts` 单测；UX E2E 切换 `guarded` 后触发器文案变化。
- **回滚**：删除方法，UI 恢复静态标签。

#### P8-1.2 模式模型与持久化

- 新增 `app/accessModes.ts`：
  - `AccessMode = "plan" | "build" | "guarded" | "yolo"`；
  - 元数据：中文名、说明、图标名、顺序、是否需风险确认；
  - `normalizeAccessMode`：未知/`edit`/`default` → `build`，`auto`/`full-access` 别名归一到 `guarded`/`yolo`；
  - 按工作区读写 `localStorage`：`dcode-access-mode:v1:<workspace>`，损坏值回落 `build`。
- **验收**：四档顺序固定；持久化键按工作区隔离；损坏 JSON 不抛错。
- **验证**：`accessModes.test.ts` 覆盖归一、顺序、存储读写/损坏。

#### P8-1.3 模式菜单 UI

- 新增 `ModeMenu.tsx`：
  - 触发器：盾牌图标 + 当前模式名 + chevron，复用 `usePopoverPosition`（左对齐、触发器上方 8px）；
  - 菜单四行：图标 + 标题 + 一行说明 + 当前项勾选；`role="menu"`/`menuitemradio`；
  - `完全访问` 先弹 `ConfirmDialog`（风险说明 + “我已了解风险”确认），取消不发送；
  - 外点/Esc 关闭；Esc 先关确认框；失败在菜单内联显示；
  - 断线或切换中禁用。
- `App` 用 `ModeMenu` 替换 `span.access-mode`；模式来源 `view.config.mode`，本地偏好用于新会话种子。
- **验收**：四行文案与 ZCode 一致；完全访问必须二次确认；成功后才更新选中项。
- **验证**：`panels.test.tsx` 渲染/交互单测；UX E2E 四档路径与完全访问取消/确认。
- **回滚**：恢复静态 `工作区内修改`。

#### P8-1.4 新会话继承与运行中行为

- `newSession` 改为可等待：创建会话后，若工作区偏好模式与核心默认 `build` 不同，自动下发一次 `switchCollaborationMode`。
- 打开已有会话不覆盖核心模式；选择成功后写回工作区偏好。
- **验收**：新会话沿用上次模式；刷新/重连后模式来自核心快照；运行中切换不阻塞当前轮。
- **验证**：UX E2E：切到自主模式 → 新建会话 → 触发器仍为自主模式。
- **回滚**：去掉新会话自动套用，仅保留手动切换。

### P8-2 计划面板折叠

- `PlanPanel.tsx`：头部改为按钮（`aria-expanded`），保留“计划 + 进度”；收起时显示进行中步骤摘要（无则显示“暂无进行中步骤”）。
- 默认收起；展开显示进度条与完整列表；支持 Enter/Space；状态在同一会话内保持。
- 样式：`.plan-panel.collapsed` 高度约 34–38px；不改变顶部位置与宽度。
- **验收**：收起高度 ≤ 40px；展开/收起键盘可达；120 步列表不撑开折叠态。
- **验证**：`panels.test.tsx` 折叠/展开/摘要；视觉目标 `plan-collapsed`；UX E2E 断言高度。
- **回滚**：恢复始终展开的 `PlanPanel`。

### P8-3 DSH 四段式状态栏

#### P8-3.1 统计纯函数

- 新增 `app/composerStats.ts`：
  - `turns`：`turnHeader` 行数；
  - `steps`：`assistantText` 按 `assistantResponseId` 去重计数（缺失时按行计数）；
  - `sessionSpeed`：`Σ turnHeader.outputTokens / Σ turnHeader.modelDurationMs`（仅双方均 >0 的轮）；
  - `cumulativeTokens`：`inputTokens + cacheReadTokens + cacheWriteTokens + outputTokens`；
  - `cacheHitPercent`：`cacheReadTokens / (input + cacheRead + cacheWrite)`，四舍五入，0 分母返回 `null`；
  - `lastTurn`：最近有 `outputTokens` 的轮；速度优先 `modelDurationMs`，运行中可用 `activeMs` 估算；
  - `contextPercent`：复用 `normalizeContextUsage`。
- **验收**：空会话不出现除零/NaN；格式化 `1.6M`、`579 tok`、`93%`；运行中无 `modelDurationMs` 时不伪造速度。
- **验证**：`composerStats.test.ts` 覆盖空/单轮/多轮/缺字段/运行中/缓存 0。

#### P8-3.2 状态栏 UI 与明细

- `App` 状态栏改为三段读数 + 右侧上下文环：
  - 活动段、用量段、最近一轮段均为按钮；点击打开 280px 锚定浮层；
  - 活动明细：轮/步、模型用时、工具用时、会话速度；
  - 用量明细：缓存命中、输入、缓存读、缓存写、输出、总量；
  - 最近一轮明细：输出 token、模型用时、速度；
  - 无数据时隐藏对应段；窄屏（≤900px）隐藏最近一轮段。
- 保留 `title` 完整读数作为无障碍名称。
- **验收**：四段读数顺序与 DSH 截图一致；浮层 Esc/外点关闭；上下文环仍在最右。
- **验证**：`panels.test.tsx` 与 UX E2E 文案/数值断言；视觉目标 `statusbar-stats` 明暗。
- **回滚**：恢复 Phase 7 状态栏（轮/行/tok/上下文环）。

### P8-4 回归与收口

- UI 版本 `0.8.0`，`dcode.phase = "Phase 8 · 模式与状态栏"`。
- 视觉基线新增 `plan-collapsed`、`statusbar-stats`、`mode-menu`（明暗 × 1280/768），更新 manifest。
- 全量回归：构建、单测、smoke、UX E2E、韧性、视觉、启动、数据、核心边界、doctor。
- 更新 `docs/uiux-optimization-log.md`、`progress/status.md`、`progress/dogfooding.md`、`AGENTS.md`、`README.md`、`plans/roadmap.md`、`experience/log.md`。
- Gate 文档 `docs/phase-8-gate.md`：交付矩阵、回归结果、自评分、限制。
- 合并回 `main`，tag `p8-done` / `phase-8-done`。

## 2. 依赖与顺序

```
P8-0 → P8-1.1 → P8-1.2 → P8-1.3 → P8-1.4 ─┐
      P8-2 ───────────────────────────────┼→ P8-4
      P8-3.1 → P8-3.2 ────────────────────┘
```

P8-2 与 P8-3 可在 P8-1 后并行（不同文件）；P8-4 依赖全部完成。

## 3. 验收清单（Gate 前）

- [x] 模式菜单四档齐全，完全访问二次确认，失败内联提示。
- [x] 工作区偏好持久化，新会话继承，已有会话不覆盖。
- [x] 计划面板默认收起、可展开、键盘可达、摘要正确。
- [x] 状态栏四段读数与明细浮层正确，空态/窄屏不溢出。
- [x] 单测、UX E2E、smoke、韧性、视觉、启动、数据、边界、doctor 全绿。
- [x] 版本/阶段/文档/Gate 同步，合并与 tag 完成（Gate G8）。

## 4. 回滚策略

- 模式：删除 `ModeMenu`/`accessModes`/连接方法，恢复静态标签；无核心与数据变更。
- 计划：恢复始终展开；无持久化迁移。
- 状态栏：恢复 Phase 7 结构；统计纯函数删除即可。
- 视觉基线：`bash scripts/e2e-visual.sh --update` 回到 Phase 7 版本。

## 5. 进度

| 任务 | 状态 | 证据 |
| --- | --- | --- |
| P8-0 | ✅ 完成 | 审计 `uiux-composer-modes-2026-12.md`；tag `p8-start`；提交 `9d4214f` |
| P8-1.1 | ✅ 完成 | `switchCollaborationMode` + `cas.ts`；CAS 3 单测；UX E2E 切换/刷新持久化 |
| P8-1.2 | ✅ 完成 | `accessModes.ts` 6 单测（四档/归一/持久化/损坏） |
| P8-1.3 | ✅ 完成 | `ModeMenu.tsx`；四行图标/说明/勾选；完全访问风险勾选确认；UX E2E 取消/确认 |
| P8-1.4 | ✅ 完成 | `newSession` 可等待；新会话继承；UX E2E 通过 |
| P8-2 | ✅ 完成 | 默认收起 + 摘要；`initialExpanded`；UX E2E 高度/条目；视觉 2 目标 |
| P8-3.1 | ✅ 完成 | `composerStats.ts` 10 单测（空/多轮/速度/缓存/运行中/诚实百分比） |
| P8-3.2 | ✅ 完成 | 三段读数 + 明细浮层 + 右侧上下文环；UX E2E 读数/明细；视觉 `statusbar-stats` |
| P8-4 | ✅ 完成 | 258 单测；smoke/UX/视觉/韧性/启动/数据/边界/doctor；tag `p8-done` / `phase-8-done` |
