# Phase 18：对话内容宽度与留白优化（2026-12-10）

> 调研：[docs/research/conversation-width-ux-2026-12-10.md](../docs/research/conversation-width-ux-2026-12-10.md)
> Gate：[docs/phase-18-gate.md](../docs/phase-18-gate.md)
> 状态：✅ 已收口（独立验收 `passed=true`）
> 说明：当前工作树已包含其他未提交修复，本轮保留这些改动，不自行提交、合并或创建版本 tag。

## 目标

让 AI 对话输出在宽窗口中充分利用可用宽度，消除正文、代码、表格、工具与思考过程的多层窄列留白，同时保持现有设计语言、用户气泡、响应式边距与单一滚动所有者。

## 范围

- 修改 `workbench/apps/dcode-ui/src/styles.css`、`styles-tools.css`、`styles-reasoning.css`。
- 扩展 `scripts/e2e-ux.mjs` 的对话几何断言。
- 更新视觉基线、状态、路线图、经验与 Gate 文档。
- 不修改 ZCode Agent 核心、协议、桌面壳、references 或用户数据。
- Phase 18 当时产品版本保持 `0.13.0`；后续 `v0.14.0` 发布包含本修复。

## 任务

### P18-0 基线与调研 ✅

- [x] 阅读仓库约定、状态、路线图、经验记录与 UI 设计规范。
- [x] 定位 `960px` 内容列与 `72ch/820px/76ch` 子组件限制。
- [x] 对比 DSH 的会话宽度控件与 dcode 的既有约束。
- [x] 记录根因、方案比较与设计决策。

### P18-1 验收规格与回归断言 ✅

- [x] 在 UX E2E 增加 1280/1600 真实会话内容列与输入区对齐断言。
- [x] 增加代码、表格、工具组、工具卡占满内容列与横向溢出检查。
- [x] 先运行新断言确认旧实现失败，再修改样式。

### P18-2 UI 实现 ✅

- [x] `--content-max` 调整为 `1440px`。
- [x] 助手正文与 Markdown 使用完整内容列宽度。
- [x] 工具组、工具卡与子 Agent 卡使用完整内容列宽度。
- [x] 思考过程使用完整内容列宽度。
- [x] 保留用户气泡、24px 最小边距、内部滚动与窄屏规则。

### P18-3 回归与视觉基线 ✅

- [x] `pnpm --filter @dcode/ui test`
- [x] `bash scripts/build-dcode-ui.sh`
- [x] `bash scripts/e2e-smoke.sh`
- [x] `bash scripts/e2e-ux.sh`
- [x] `bash scripts/e2e-visual.sh --update` 并人工检查变更图
- [x] `bash scripts/e2e-visual.sh`
- [x] `git diff --check` 与核心边界检查

### P18-4 文档与独立验收

- [x] 更新 `progress/status.md`、`plans/roadmap.md`、`AGENTS.md`、README 与视觉基线说明。
- [x] 新增 `docs/phase-18-gate.md`。
- [x] 记录 `experience/log.md` 与 dogfooding 问题台账。
- [x] 派全新独立验证者只读复跑相关命令并返回 JSON；`passed=true` 且 evidence 非空。

## 验收标准

1. 1280px 与 1600px 下，助手正文、Markdown、思考过程宽度等于对话内容列宽度，误差 ≤1px。
2. 输入区左右边缘与对话内容列对齐，误差 ≤1px。
3. 代码块、表格、工具组与工具卡占满内容列，不再出现 `72ch/820px/76ch` 二级窄列。
4. 用户气泡仍右对齐且不超过 `72%`；768px 与 1600px 均无横向溢出。
5. 明暗主题视觉基线更新后普通运行通过。
6. UI 单测、构建、smoke、UX、视觉与核心边界通过。
7. Phase 18 当时产品版本保持 `0.13.0`，ZCode 核心零修改；后续 `v0.14.0` 发布包含本修复。
