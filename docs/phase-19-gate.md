# Phase 19 Gate：状态栏信息与运行态

> 日期：2026-12-10
> 计划：[phase-19-statusbar.md](../plans/phase-19-statusbar.md)
> 调研：[statusbar-observability-2026-12-10.md](../docs/research/statusbar-observability-2026-12-10.md)
> 状态：✅ 独立验收 `passed=true`（含 `0.15.0` 桌面包七项回归与发布反证检查）

## 目标

复刻用户截图中的 DSH 风格状态栏，并在不修改 ZCode 核心、V4 协议和 Server API 的前提下，补足运行态、子 Agent、模型/推理/工具与统计范围信息。

## 关键事实

- 运行中 DSH 为 `0.2.2-rc.5`；当前 profile 启用 `dsh-live-token-stats@0.4.9`。
- 截图 Activity/Usage/Context 为官方组件，Turn 读数来自用户插件。
- ZCode V4 没有全量 step、TTFT、decode 窗口或逐 delta token 时间戳；dcode 只展示可验证映射，不伪造插件口径。
- `usage.cumulative.inputTokens` 已包含缓存桶，累计总量继续按 `input + output` 计算。

## 实现摘要

- 四段式读数：Activity、Usage、最近一轮、Context；组间留白分组，最近一轮使用精确 `N token`。
- 运行态 pill：断线 → 待审批 → API 重试 → 主任务运行中；显示当前工具与活跃用时。
- 子 Agent pill：运行/结束数量与明细。
- Activity 明细：Provider、模型、推理档、工具调用、模型/工具用时、估算 TPS、速度样本 `X/Y 轮`、对话行与统计范围。
- `SessionView` 保留 `rows.totalCount/firstRowId`，新增行时同步计数；截断时明确标注当前加载窗口。
- 通用 `StatPopoverButton`：portal 到 body、单一打开状态、Esc/外点关闭、焦点返回；ResizeObserver 观察触发器与祖先尺寸，侧栏开合后重新定位。
- 390px 下运行时/子 Agent 图标化，缓存命中次级文本收起；完整可访问名称保留。

## 验收结果

| 检查 | 结果 |
| --- | --- |
| `pnpm --filter @dcode/ui test` | ✅ 56 文件 / 405 测试通过（含窗口计数修正回归） |
| `bash scripts/build-dcode-ui.sh` | ✅ 构建与 `version.json` 生成 |
| `bash scripts/e2e-smoke.sh` | ✅ 500 轮通过；`load=208ms nodes=21590 fps=60` |
| `bash scripts/e2e-ux.sh` | ✅ DSH 读数、运行态、子 Agent、单一 portal 浮层、390px 降级与侧栏几何通过 |
| `bash scripts/e2e-provider.sh` | ✅ Provider 首启、自定义端点、编辑与模板流程通过 |
| `bash scripts/e2e-visual.sh --update` | ✅ 68 张基线按有意 UI 变化更新；人工检查明暗与窄屏图 |
| `bash scripts/e2e-visual.sh` | ✅ 68 张通过（±2 AA 容差，≤0.1% 像素） |
| `pnpm typecheck` | ✅ 通过 |
| `pnpm lint` | ✅ 0 error / 549 个既有 warning；新增 dcode UI 未使用导入已清理 |
| `pnpm architecture:check --changed` | ✅ 0 violation |
| `bash scripts/verify-core-boundary.sh` | ✅ 工作副本核心源码与参考快照一致 |
| `git diff --check` | ✅ 通过 |
| 独立 UX 评审 | ✅ 无 P0/P1/P2 开放问题；响应式、口径、浮层定位与交互主流程通过 |
| 独立验收 | ✅ 冻结工作树复跑 12 项命令与反证检查，`passed=true`；diff 哈希前后均为 `9a44b5109596d62b0027b379fa02603aed777ad6` |

## 风险与边界

- 轮次、步骤（响应数）、工具数与当前工具来自尾部窗口；Activity 明细在截断时明确标注，不能当作 DSH 全量 `sessionStats`。
- 速度只使用 ZCode 轮级 `modelDurationMs`，只称“估算 TPS”；`activeMs` 仅用于运行态活跃用时，不参与 TPS 计算。
- 最近一轮是 dcode 产品扩展，不是 DSH 官方底部段，也不是截图插件的 step 级统计。
- 视觉基线依赖本机字体与浏览器，跨环境需按既有策略重新生成。
- 未修改 ZCode 核心、协议、Server API、桌面壳或 references。开发验收阶段产品版本保持 `0.14.0` 且未构建桌面包；最终发布按用户要求升级为 `0.15.0`，保留既有 `v0.14.0`。

## 独立发布审查与修正

- **P1 版本追溯**：最初计划保持 `0.14.0` 只打阶段标签，但同版本重建会覆盖根目录 `release/` 同名产物，与仍指向旧提交的 `v0.14.0` 混淆。处理：Phase 19 作为新功能发布升级到 `0.15.0`，既有 `v0.14.0` 保持指向 `e86589a`。
- **P2 窗口计数**：`rows.ts` 曾把未知 `row.upserted` 当新增，且未处理 `row.removed`。处理：按 V4 `applyConversationDelta` 语义修正，未知 upsert no-op；removed 删除 `rowId >= fromRowId` 的窗口行、按实际删除数递减计数，并在整分支裁剪时清空首行锚点；新增 3 项回归测试，UI 单测增至 405。
- **P2 文档口径**：发布后更新 `progress/status.md`、路线图、Gate 与运行手册，记录最终提交、tag、产物与回归结果。

## 收口条件

独立验证者亲自执行相关命令、主动反证，并返回 `passed=true` 且 evidence 非空的 JSON。首轮命令全部通过，但实现者在验收期间清理了未使用的 `upsertRows()`，触发工作树冻结规则而判 false；完成收尾并重建后，冻结复验的 12 项命令与反证检查全部通过，tracked diff 哈希前后一致。Phase 19 开发验收通过；随后按用户明确要求完成提交、合并、版本发布、桌面包重建与发布独立验收。

## v0.15.0 发布记录

- **提交**：`643531b` Phase 19 状态栏、`755a0dc` V4 窗口计数修正与版本升级；合并提交 `0b4f3a9`。
- **标签**：annotated `phase-19-done` 与 `v0.15.0` 均指向 `0b4f3a9`；既有 `v0.14.0` 仍指向 `e86589a`。
- **产物**：ZIP `207,127,424` bytes（SHA-256 `7406de03ee7ac101c40675708a9866a40cc98352c8c0af7f1e20d4a4ea4fc495`）、NSIS `163,071,270` bytes（`fb9b960784780f8dc94a87d2594a521097bfc5682c9e7417e07b493b370d77ed`）、portable `211,324,115` bytes（`b20a60868169db4e26cabde551f123e1ab880e0e25776c478fd23a7a5b4363b3`）、win-unpacked 与 `release/manifest.json`。
- **构建追溯**：`version.json` 为 `version=0.15.0`、`gitCommit=0b4f3a9fe0a30a73932f64d5416c57975ec944cb`、`gitDirty=false`；根目录 `release/` 仅保留本轮 `0.15.0` 产物，预检同版本包已移到 gitignored `artifacts/phase19-release/preflight-0.14.0-phase19/`。
- **回归**：UI 56 文件 / 405 单测、构建、smoke 500 轮 60fps、UX、Provider、视觉 68、类型检查、Lint（0 error / 549 既有 warning）、架构与核心边界通过；桌面 **7/7**，win-unpacked `total=1352ms`、portable `extraction=10381ms total=3471ms`，均 `connected=true`、`workspace-restart=persisted`。
- **发布独立验收**：全新验证者复跑 Git 标签/版本、SHA-256、UI 405 单测、桌面七项、核心边界与反证检查，全部退出 0，`passed=true`、evidence 非空、risks 为空；验收前后工作树干净。证据：`artifacts/phase19-release/independent-verification.json`。
