# Phase 19：状态栏信息密度与运行态可观测性（2026-12-10）

> 调研：[docs/research/statusbar-observability-2026-12-10.md](../docs/research/statusbar-observability-2026-12-10.md)
> 分支：`phase/19-statusbar`；发布收尾分支 `fix/statusbar-release-0.15.0`。Phase 19 作为新功能发布，产品版本升级为 `0.15.0`；既有 `v0.14.0` 保持指向 `e86589a`，阶段标签 `phase-19-done` 与版本标签 `v0.15.0` 在最终发布提交创建。
> 目标：复刻用户截图中的 DSH 风格状态栏（官方 Activity/Usage/Context + 插件式 Turn 读数），并补足 dcode 的运行态、子 Agent、统计范围和窄屏信息展示。截图第三段实际来自 `dsh-live-token-stats` 插件；dcode 保留“最近一轮”作为明确标注的扩展，不伪造 step 级实时数据。

## 0. 范围与非目标

**范围内**

- Activity / Usage / Turn / Context 四段式读数的视觉与口径对齐。
- 运行态 pill：断线、待审批、API 重试、主任务运行中。
- 子 Agent pill：运行/结束数量与明细。
- Activity 明细补充模型/推理档、工具数、当前工具、活跃用时和统计范围。
- 状态栏通用浮层按钮，统一 Esc、外点、焦点和无障碍行为。
- 单一浮层协调、portal 渲染与流式读数变化后的重新定位，避免被移动侧栏遮罩覆盖。
- 确定性 idle/running 夹具、单测、UX E2E、视觉基线与文档收口。

**非目标**

- 不修改 ZCode Agent 核心、V4 协议、Server API、桌面壳或 references。
- 不伪造全量轮次/步骤、TTFT 或 Provider 未报告的 decode 速度。
- 不引入图表、历史曲线、远程遥测或新存储。
- 开发阶段不升级产品版本、不构建桌面包、不创建发布 tag；最终发布收尾按用户明确要求重建桌面包。独立发布审查确认同版本覆盖会造成追溯不一致，因此 Phase 19 发布升级为 `0.15.0`，保留既有 `v0.14.0` 标签与历史口径。

## 1. 任务拆分

### P19-0 审计与规格 ✅

- [x] 读取仓库进度、路线图、Phase 8/18 计划、经验日志与 DSH 文档定位方式。
- [x] 审计 DSH `StatsPills` / `ContextMeter` / `sessionStats` / `tokenUsage`。
- [x] 审计 dcode `ComposerStatsDock` / `composerStats` / `SessionView` / 测试链路。
- [x] 记录数据映射、统计范围、组件所有权和验收标准。
- [x] 建立 `phase/19-statusbar` 分支。

**验收**：调研文档包含安装版本、关键文件、公式、可映射/不可映射字段与非目标。

### P19-1 数据投影与窗口范围 ✅

- 扩展 `SessionView`，保留 snapshot 的 `rows.totalCount/firstRowId`。
- `applyDeltas` 在新增行时同步窗口计数；不改变核心行归属语义。
- 扩展 `composerStats.ts`：
  - `toolCalls`：当前窗口工具调用数；
  - `runningTool`：最后一个运行中工具名；
  - `activeMs`：当前运行轮活跃用时；
  - `rowsTruncated`：已加载行数少于 snapshot 全量行数。
- 新增 `runtimeStatus.ts`，纯函数派生运行态优先级与明细。

**验收**：空态无 NaN；窗口计数不冒充全量；运行态优先级确定；无真实计时不输出速度。

### P19-2 通用浮层与统计组件 ✅

- 新增 `StatPopoverButton.tsx`，承接现有 `StatButton` 的弹层逻辑。
- `ComposerStatsDock` 统一协调 `openStat`，确保同一时间最多一个浮层。
- 浮层通过 portal 渲染到 `document.body`，层级高于移动侧栏与遮罩。
- 浮层定位在读数变化时重新计算，避免流式宽度变化后错位。
- `ComposerStatsDock` 补充 Activity 明细：模型/推理档、工具数、当前工具、活跃用时、统计范围。
- 新增运行时 pill 与子 Agent pill，复用同一浮层行为。
- 最近一轮单位改为 `token`，组间分隔符改为统一间距。

**验收**：三个统计 pill 的现有读数不回归；运行时/子 Agent 只在有真实数据时出现；同一时间最多一个浮层；Esc/外点关闭并归还焦点；流式更新后浮层仍贴合触发器。

### P19-3 App 接线与响应式样式 ✅

- `App.tsx` 向 `ComposerStatsDock` 传入完整 `view` 与 `connected`。
- 移除状态栏中的裸子 Agent 文本，统一由 pill 展示。
- `StatusbarPreview` 支持确定性运行态与窗口夹具。
- `styles-status.css` 增加运行时/子 Agent 状态样式与超窄屏规则。

**验收**：1280/768/390px 在侧栏展开/收起时均无横向溢出；≤900px 仍隐藏最近一轮；≤640px 运行时退化为图标-only，缓存命中次级文本可收起；截断时保留完整可访问名称。

### P19-4 自动化测试与视觉基线 ✅

- 扩展 `composerStats.test.ts`、`rows.test.ts`，新增 `runtimeStatus.test.ts`。
- 扩展 `panels.test.tsx` 覆盖运行时/子 Agent/空态。
- `e2e-ux.mjs` 增加 idle/running 状态栏夹具、明细和窄屏断言。
- `e2e-visual.mjs` 新增 `statusbar-runtime` 目标；idle 目标改用独立状态栏夹具。
- 执行 `bash scripts/e2e-visual.sh --update`，人工检查明暗与窄屏图，再普通复跑。

**验收**：UI 单测、构建、smoke、UX、视觉全部通过；`git diff --check` 通过。

### P19-5 文档与独立验收 ✅

- 更新 `progress/status.md`、`plans/roadmap.md`、`AGENTS.md`、README、dogfooding 与经验日志。
- 新增 `docs/phase-19-gate.md`，记录真实命令结果和限制。
- 派全新独立验证者只读复跑相关命令并返回 JSON。
- 独立验收通过后完成开发收口；提交、合并、阶段标签与桌面包重建按用户后续明确要求执行。

**验收**：`passed=true` 且 evidence 非空；文档互链完整；核心边界零修改。

### P19-6 发布收尾（按用户明确要求）

- [x] 提交 Phase 19 代码与文档到 `phase/19-statusbar`（`643531b`）。
- [x] 以 `--no-ff` 合并回 `main`（`e5f7dd9`）。
- [x] Phase 19 已合并 `main`；annotated 阶段标签 `phase-19-done` 与版本标签 `v0.15.0` 已指向发布提交 `0b4f3a9`，既有 `v0.14.0` 不移动。
- [x] 完整重建 ZIP、NSIS、portable 与 win-unpacked，并记录 SHA-256 清单。
- [x] 桌面包通过七项专项回归。
- [x] 发布独立验收通过（`passed=true`，evidence 非空）。

**验收**：`main` 包含 Phase 19 全部提交；`phase-19-done` 与 `v0.15.0` 指向最终发布提交；根目录 `release/` 产物时间戳晚于本轮构建；桌面回归与独立验收通过。

### P19-7 独立审查修正

- [x] `row.upserted` 命中未加载 rowId 时按 V4 语义 no-op，不增加 `totalCount`。
- [x] `row.removed` 删除窗口内 `rowId >= fromRowId` 的行，并按已加载删除数递减 `totalCount`；从首行开始裁剪时清空 active-branch 锚点与计数。
- [x] 补充未知 upsert、窗口尾部 rewind、整分支 rewind 后重新 append 的回归测试。
- [x] UI 与桌面版本升级到 `0.15.0`，避免覆盖既有 `v0.14.0` 发布产物。

**验收**：行投影与 V4 `applyConversationDelta` 的窗口计数语义一致；新桌面包版本为 `0.15.0`，旧 `v0.14.0` tag 不变。

## 2. 依赖与顺序

```text
P19-0 → P19-1 → P19-2 → P19-3 → P19-4 → P19-5 → P19-6 → P19-7
```

P19-1 与 P19-2 共享 `ComposerStatsDock` 接口，按顺序实施；P19-4 依赖夹具和组件稳定后再更新视觉基线。

## 3. 验收清单

- [x] 四段式顺序、图标、格式与 DSH 对齐，Context 仍在最右。
- [x] Activity/Usage/Turn 现有读数与明细不回归。
- [x] 运行态优先级、待审批、重试、断线、当前工具和活跃用时正确。
- [x] 子 Agent 运行/结束数量与明细正确。
- [x] 窗口截断时明确统计范围，不伪造全量轮次/步骤。
- [x] 1280/768/390px 无横向溢出，超窄屏信息分级降级。
- [x] UI 单测、构建、smoke、UX、视觉、类型检查、Lint、架构与核心边界通过。
- [x] 独立验收 `passed=true`，evidence 非空。
- [x] 文档同步，Phase 19 发布版本为 `0.15.0`。
- [x] Phase 19 已提交并合并 `main`。
- [x] 最终发布提交 `0b4f3a9` 创建 annotated tag `phase-19-done` 与 `v0.15.0`。
- [x] ZIP、NSIS、portable、win-unpacked 已重建为 `0.15.0`。
- [x] 桌面七项回归通过。
- [x] 发布独立验收通过（`passed=true`，evidence 非空）。
- [x] 独立审查发现的未知 upsert 与 row.removed 计数问题已修复并补测。

## 4. 回滚策略

- 代码回退到 `main` 即可恢复 Phase 18 状态栏；无数据迁移、协议或存储变更。
- 视觉基线执行 `bash scripts/e2e-visual.sh --update` 可恢复旧目标。
- 新增字段均为 UI 投影，不涉及核心快照兼容性。
