# Phase 24：UI 现代化与动效（2026-12-21）

> 分支：`phase/24-ui-modernization`（基于 `phase/23-tool-liveness` @ `7948c93`）。
> 调研：[docs/research/ui-modernization-2026-12-21.md](../docs/research/ui-modernization-2026-12-21.md)。
> Gate：[docs/phase-24-gate.md](../docs/phase-24-gate.md)。
> 目标：参考已认可的 Cheso 设计稿，让 dcode 更现代、精细，同时用克制的动效强化真实运行状态。

## 0. 范围与非目标

**范围内**

- 冷调石墨灰表面、发丝边框、薄荷绿/蓝紫强调色、圆角与字号细节。
- 应用/消息入场、输入聚焦、页签滑动、侧栏折叠、披露高度、工具成功、复制反馈与回到底部动效。
- `AnimatedDisclosure` 与工具成功转换脉冲。
- 明暗主题、桌面/窄屏、reduced motion、视觉基线与文档。

**非目标**

- 不改信息架构、核心、V4、Server API、桌面壳或 `references/`。
- 不加入生产演示按钮，不伪造工具进度。

## 1. 任务拆分

### P24-0 基线与规格

- [x] 读取进度、路线图、Phase 23 计划与经验日志。
- [x] 将已完成 Phase 23 作为独立检查点提交，创建本轮分支。
- [x] 记录 Cheso 设计要点、现状约束与验收标准。

### P24-1 视觉令牌与表面

- [x] 新增 `styles-modern.css`，覆盖明暗主题令牌与最终样式。
- [x] 顶栏标题、侧栏、工具卡、思考行、composer、状态栏细节统一。
- [x] 运行态使用蓝紫，成功使用薄荷绿，保留 warning/danger 语义。

### P24-2 动效与披露

- [x] 新增 `AnimatedDisclosure`，保持收起后卸载语义。
- [x] 工具卡与思考正文接入高度动画。
- [x] 工具活动 → 成功只高亮一次。
- [x] 页签滑动指示、侧栏平滑折叠、输入聚焦上浮、消息入场、复制与回到底部反馈。
- [x] reduced motion 完整降级。

### P24-3 测试与视觉

- [x] 新增披露组件 SSR 契约测试。
- [x] 更新 UX 聚焦断言为新的焦点环/上浮行为，并补披露退场隔离/焦点溢出恢复动态断言。
- [x] 运行 UI 单测、构建、smoke、UX、视觉并更新基线。
- [x] Lint 0 error，核心边界通过。

### P24-4 文档与发布

- [x] 更新 `AGENTS.md`、路线图、进度、经验日志与 UI 优化记录。
- [x] 升级产品版本并重建桌面端。
- [x] 桌面七项回归与打包成品检查。
- [x] 独立验收。

### P24-5 披露关闭回闪与浮层包含块修复（2026-12-21）

- [x] 复现并记录 WAAPI `fill:none` 导致关闭终态回退的根因。
- [x] 关闭动画保留终态到卸载，展开动画继续允许流式内容增长。
- [x] 逐帧覆盖思考手动/自动收起、工具卡、嵌套工具组、快速反切与 reduced motion。
- [x] 审查全部浮层/窗口退场路径，统一 portal 模型/模式菜单、确认框、侧栏右键菜单与工作区对话框。
- [x] 完成 UI 构建、smoke、UX、视觉、Lint、架构与核心边界验证。
- [x] 完成桌面七项回归与打包成品交互/浮层/披露验收。
- [x] 完成独立验收，`passed=true` 且 evidence 非空。

### P24-6 发布收尾与清理（2026-12-21）

- [x] 补齐 `0.18.1` 发布说明、状态报告、运行手册与路线图。
- [x] 清理约 8.3 GiB 可再生产物，保留正式分发包、回滚备份与验收证据。
- [x] 将发布分支推送到 `origin/phase/24-ui-modernization`，经用户 review 后以 `--no-ff` 合并 `main`。
- [x] 从 `main` 重建正式桌面包，创建并推送 annotated tag `phase-24-done` / `v0.18.1`。
- [x] 发布 [GitHub Release](https://github.com/cp990207/dcode/releases/tag/v0.18.1)，上传 ZIP、NSIS、portable 并核对远端 digest。
- [x] 修复发布回归中元数据隔离与 portable 启动探针的退出滞留处理，桌面七项复跑 7/7。

## 2. 验收标准

1. `pnpm --filter @dcode/ui test` 通过。
2. `pnpm --filter @dcode/ui build` 通过。
3. `bash scripts/e2e-smoke.sh`、`bash scripts/e2e-ux.sh`、`bash scripts/e2e-visual.sh` 通过。
4. UI Lint 0 error，`bash scripts/verify-core-boundary.sh` 通过。
5. `bash scripts/build-desktop.sh` 与 `bash scripts/test-desktop.sh` 通过，根目录 `release/` 含最新产物。
6. 独立验证者真实复跑关键命令并返回 `passed=true`，evidence 非空。

## 3. 回滚

- 删除 `styles-modern.css` 导入与 `AnimatedDisclosure` 接线即可恢复 Phase 23 视觉。
- 版本号随发布提交回退；无数据迁移。
