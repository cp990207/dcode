# Phase 8 Gate G8：输入区模式与状态（2026-12-03）

> 结论：**工程完成；最终回归 10/10 PASS；tag `p8-done` / `phase-8-done`；合并回 `main`**。
> 分支：`phase/8-composer`（基于 `main`，tag `p8-start`）。
> 计划：[plans/phase-8-composer-modes.md](../plans/phase-8-composer-modes.md)；审计：[docs/research/uiux-composer-modes-2026-12.md](research/uiux-composer-modes-2026-12.md)。
> 证据：`artifacts/p8/`（gitignored）。

## 1. 交付矩阵

| 编号 | 范围 | 状态 | 证据 |
| --- | --- | --- | --- |
| P8-0 | 用户反馈/协议/DSH 审计 + 计划 + 分支 | ✅ | UX-042…047；`uiux-composer-modes-2026-12.md`；tag `p8-start`；提交 `9d4214f` |
| P8-1.1 | `switchCollaborationMode` + CAS 收敛 | ✅ | `cas.ts` 3 单测；stale 重试；accepted/noop/duplicate 白名单 |
| P8-1.2 | 四档模式模型 + 工作区持久化 | ✅ | `accessModes.ts` 6 单测；键 `dcode-access-mode:v1:<workspace>` |
| P8-1.3 | 模式菜单 + 完全访问风险勾选 | ✅ | 四行图标/说明/勾选；确认按钮未勾选禁用；取消无副作用；UX E2E |
| P8-1.4 | 新会话继承 | ✅ | `newSession` 可等待；创建后自动套用工作区偏好；UX E2E |
| P8-2 | 计划面板折叠 | ✅ | 默认收起 ≤60px；摘要 `2/4 + 当前步骤`；展开 4 条；视觉 2 目标 |
| P8-3.1 | 统计纯函数 | ✅ | 10 单测；空态/多轮/速度/缓存/运行中/诚实百分比 |
| P8-3.2 | DSH 四段式状态栏 | ✅ | 轮步·tok/s；累计·缓存命中；最近一轮；右侧上下文环；明细浮层；UX E2E |
| P8-4.1 | 版本/阶段 | ✅ | `@dcode/ui` 0.8.0；`Phase 8 · 模式与状态栏`；关于页 E2E |
| P8-4.2 | 单测/E2E/视觉 | ✅ | **258 单测**；smoke PASS；UX E2E PASS；视觉 **48 张**零差异 |
| P8-4.3 | 全量回归 | ✅ | **10/10 PASS**；doctor 19 OK / 1 WARN / 0 FAIL |
| P8-4.4 | 文档/合并/tag | ✅ | 本文件；合并 `main`；tag `p8-done` / `phase-8-done` |

关键提交：

- `9d4214f` P8-0 审计与计划
- `bd195b3` 四档模式、计划折叠、DSH 状态栏
- `docs(p8-4): close phase 8 gate`（本文件与文档同步）

## 2. 回归结果（2026-12-03，HEAD `bd195b3`）

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 构建 | `bash scripts/build-dcode-ui.sh` | 成功 |
| 单元/渲染 | `pnpm --filter @dcode/ui test` | 38 文件 / **258 通过** |
| 功能冒烟 | `bash scripts/e2e-smoke.sh` | PASS |
| UX E2E | `bash scripts/e2e-ux.sh` | PASS（四档/持久化/完全访问取消+勾选确认/新会话继承/计划折叠/状态栏读数与明细/关于 0.8.0） |
| 韧性 | `bash scripts/e2e-resilience.sh` | PASS |
| 视觉 | `bash scripts/e2e-visual.sh` | **48 张通过**（±2 AA 容差，≤0.1% 像素） |
| 启动 | `bash scripts/test-startup.sh` | 5 组 PASS |
| 数据 | `bash scripts/test-data-tools.sh` | 5 组 PASS |
| 核心边界 | `bash scripts/verify-core-boundary.sh` | 通过；仅 workspace/lock 允许差异 |
| 体检 | `bash scripts/doctor.sh --deep` | 19 OK / 1 WARN / 0 FAIL（WARN=开发中未提交改动） |

证据日志：`artifacts/p8/regression.log`、`artifacts/e2e/phase2-smoke.log`、`artifacts/p5/ux-e2e/e2e-ux.log`、`artifacts/visual/current`。

## 3. 关键交互验收

- 模式触发器显示核心 `config.mode`；四档顺序：计划模式 / 变更前确认 / 自主模式 / 完全访问。
- 完全访问：必须勾选“我已了解风险，并对自己的数据安全负责”，确认按钮才可用；取消不发送命令、不改 UI。
- 刷新后模式来自核心快照；新会话沿用工作区最近一次成功选择的模式。
- 计划收起时仅保留头部（进度 + 当前步骤 + chevron），展开才渲染进度条与完整列表。
- 状态栏读数：`2 轮 2 步 · 102 tok/s`、`1.7M tok · 缓存命中 93%`、`104 tok/s · 310 tok`、`2%`；活动/用量可点开明细，Esc/外点关闭。
- 窄屏 ≤900px 隐藏“最近一轮”段，计数与上下文环保留。

## 4. 自评分

| 维度 | 评分 | 说明 |
| --- | --- | --- |
| 需求符合度 | 9.5/10 | 三项反馈全部落地；完全访问比参考更严格（勾选确认） |
| 可验证性 | 9.5/10 | 258 单测 + UX E2E 覆盖全部关键路径 + 48 张视觉基线 |
| 代码质量 | 9/10 | 模式/统计/ CAS 均为纯函数模块；样式独立分层；仍有 `App.tsx` 体积偏大历史问题 |
| 回归安全 | 10/10 | 10/10 PASS；核心边界零修改 |
| 文档追溯 | 9.5/10 | 审计/计划/Gate/经验库/状态同步；速度口径限制显式记录 |

## 5. 已知限制

- **速度口径**：`modelDurationMs` 只在 highspeed Provider 写入；普通轮次只显示 token，不显示 tok/s。没有用 wall time 冒充 decode 速度。
- 模式切换是会话级 `switchCollaborationMode`（不是 ZCode 最新桌面端的“只改下一次提交”草稿模型）；会影响当前会话后续审批，已有会话以核心快照为准。
- 计划折叠状态不跨刷新持久化；同一页面会话内保持。
- 行计数来自 V4 tail window；超长会话的“轮/步”可能少于全量历史；累计 token 来自全量 `usage.cumulative`。
- 缓存命中在 Provider 未上报缓存时隐藏；部分命中不会四舍五入到 100%。

## 6. 回滚

- 删除 `ModeMenu`/`accessModes`/CAS 方法，恢复静态 `工作区内修改`。
- 恢复 `PlanPanel` 始终展开。
- 恢复 Phase 7 状态栏（轮/行/tok/上下文环）。
- 视觉基线 `--update` 回到 Phase 7 的 32 张。
- 无核心、协议、数据迁移。
