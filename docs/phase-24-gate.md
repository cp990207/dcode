# Phase 24 Gate：UI 视觉与交互现代化

> 日期：2026-12-21
> 计划：[plans/phase-24-ui-modernization.md](../plans/phase-24-ui-modernization.md)
> 调研：[docs/research/ui-modernization-2026-12-21.md](../docs/research/ui-modernization-2026-12-21.md)
> 设计稿：[Cheso 项目](https://cheso.ai/agent/project_01mab8j6ase28vprse0vhze7kk)

## 1. 交付范围

- 保留现有信息架构、明暗主题与 Phase 23 工具真实状态，新增最终样式层 `styles-modern.css`。
- 冷调石墨灰表面、1px 发丝边框、薄荷绿/蓝紫语义色、12px 卡片、16px 顶栏标题与等宽数字。
- 应用/最新轮消息入场、滑动页签、侧栏与移动遮罩过渡、输入焦点上浮、工具/思考 260ms 高度披露、工具成功一次高亮、复制与回到底部反馈。
- `AnimatedDisclosure` 保持 SSR 与收起卸载契约；退场期间 `inert`/`aria-hidden`，动画结束恢复 `overflow:visible`，快速反切从真实中断点继续。
- 桌面壳背景色与新主题同步；产品版本升级为 `0.18.0`。
- ZCode 核心、V4 schema、Server API、桌面生命周期与 `references/` 零修改。

## 2. 命令与结果

| 验收项 | 命令 | 结果 |
| --- | --- | --- |
| UI 单测 | 工作副本 `pnpm --filter @dcode/ui test` | ✅ 70 文件 / 535 测试通过 |
| 类型检查 | 工作副本 `pnpm --filter @dcode/ui exec tsc -p tsconfig.json --noEmit` | ✅ 0 error |
| 生产构建 | `bash scripts/build-dcode-ui.sh` | ✅ Vite build 通过，`version.json` 已生成 |
| 跨进程 smoke | `bash scripts/e2e-smoke.sh` | ✅ `load=270ms nodes=21757 folds=50 fps=60` |
| UX E2E | `bash scripts/e2e-ux.sh` | ✅ 全部通过，含披露动画、reduced motion、390px 工具停止与计划审批 |
| 视觉基线更新 | `bash scripts/e2e-visual.sh --update` | ✅ 96 张更新 |
| 视觉基线复跑 | `bash scripts/e2e-visual.sh` | ✅ 96 张通过（±2 AA 容差，≤0.1% 像素） |
| UI Lint | 工作副本 `pnpm exec oxlint apps/dcode-ui/src` | ✅ 0 error；10 条既有 warning |
| 脚本 Lint | 根目录 `oxlint scripts/e2e-ux.mjs scripts/e2e-visual.mjs` | ✅ 0 warning / 0 error |
| 架构检查 | 工作副本 `pnpm architecture:check --changed` | ✅ 0 violation |
| 核心边界 | `bash scripts/verify-core-boundary.sh` | ✅ 工作副本核心源码与参考快照一致 |

## 3. 关键证据

- 浅色主题文字与语义色对比度：正文 15.65:1、辅助文字 4.52:1、强调色 4.92:1、成功 4.78:1、警告 4.89:1、危险 4.85:1。
- UX E2E 验证输入聚焦确实改变边框/阴影并上浮 2px，reduced motion 下位移与过渡关闭。
- UX E2E 验证思考披露退场时 `inert`、`aria-hidden=true`、`overflow:hidden`，完成后 DOM 卸载；展开结束恢复 `overflow:visible`，不裁剪键盘焦点环。
- 视觉目标新增 `modern-shell` 与 `composer-focus`，覆盖完整外壳和输入焦点终态；人工抽查暗色桌面、工具运行、思考与浅色窄屏。
- 代码审查无 P0/P1 运行时问题；修复了入场动画层叠上下文、暗色运行态覆盖、禁用发送按钮、页签指示条死区/宽度漂移、复制定时器与披露焦点裁剪。

## 4. 已知限制

- 视觉基线依赖当前 Windows 字体与 Chromium 渲染；跨机器需重新生成。
- 未修改 ZCode 核心、V4、Server API 或桌面生命周期。
- 桌面构建、七项回归、打包成品与独立验收结果见下方发布记录。

## 5. 桌面发布

- 版本 `0.18.0`；分支 `phase/24-ui-modernization`；源码提交 `2da33293bf84c27f8e8655f114e21dbfe5c2e2bc`；未创建 tag。
- `bash scripts/build-desktop.sh`：ZIP 207,160,859 bytes、NSIS 163,098,782 bytes、portable 211,358,747 bytes、win-unpacked 与 manifest 全部生成；打包内 `version.json` 为 `gitDirty=false`。
- `bash scripts/test-desktop.sh`：七项回归 **7/7**；win-unpacked `total=3035ms`，portable `extraction=9479ms total=3378ms`，均 `connected=true`、`workspace-restart=persisted`，plugins=11、skills=9、commands=1、mcp=6。
- 打包成品：完全访问 + Plan → ExitPlanMode → 批准 → 继续闭环通过；桌面/390px 审批按钮均 `hit=true`；实时 Token 浮层在桌面/390px 下标签单行、长模型 ID 1 行、统计口径 2 行、无横向溢出。
- 产物位于根目录 `release/`；旧 `0.17.0` 已备份到 `artifacts/release-0.18.0/preflight-0.17.0/`。
- 独立验收：全新验证者复跑 9 条标准，`passed=true`，evidence 非空；证据 `artifacts/release-0.18.0/independent-verification.json`。

## 6. Phase 24.1 披露与浮层交互修复（2026-12-21）

- 根因：`AnimatedDisclosure` 关闭动画默认 `fill:none`，`finish` 后终态不再影响计算样式，React 卸载前恢复自然高度/透明度，导致整块正文回闪一帧。
- 修复：关闭动画保留 `forwards` 终态到卸载，展开继续 `none`；新增 `OverlayPortal` 与动画锚点跟踪，修复模型/模式菜单、确认框和侧栏窗口的 fixed 包含块偏移。
- UI 单测：70 文件 / 536 测试通过；类型检查与生产构建通过。
- UX E2E：思考手动/自动收起、工具卡、嵌套工具组、快速反切、reduced motion、浮层锚点与确认框遮罩全部通过。
- smoke：`load=374ms nodes=21757 folds=50 fps=60`；视觉基线 96 张通过，仅模型/模式菜单 8 张预期更新。
- Lint：0 error / 10 条既有 warning；架构 0 violation；核心边界 19,356 文件哈希一致。
- 桌面：`0.18.1` ZIP、NSIS、portable 与 win-unpacked 已生成，打包内 `gitDirty=false`；七项回归 **7/7**，win-unpacked `total=1588ms`、portable `extraction=10018ms total=3269ms`，均 connected 与 workspace 持久化通过。
- 打包成品：完全访问 + Plan → ExitPlanMode → 批准 → 继续闭环通过；桌面/390px 审批按钮 `hit=true`，模型/模式菜单锚点、确认框遮罩、工具卡/工具组关闭逐帧采样通过。
- 独立验收：全新验证者复跑 10 项标准，`passed=true`，evidence 非空；证据 `artifacts/release-0.18.1/independent-verification.json`。调研 [docs/research/ui-disclosure-close-flash-2026-12-21.md](research/ui-disclosure-close-flash-2026-12-21.md)，发布说明 [docs/release-0.18.1.md](release-0.18.1.md)。

## 7. 正式发布与仓库状态（2026-12-21）

- 发布分支 `phase/24-ui-modernization` 已以 `--no-ff` 合并 [main](https://github.com/cp990207/dcode/tree/main)，合并提交 `bc84c2b`；代码提交 `f60088d`，桌面验收 `0f96eed`，独立验收 `d639cad`。
- annotated tag `phase-24-done` / `v0.18.1` 指向合并提交 `bc84c2b`；正式桌面包由 `main` 重建，GitHub Release：[dcode 0.18.1](https://github.com/cp990207/dcode/releases/tag/v0.18.1)。
- 正式包 `version.json` 为 `version=0.18.1`、`gitCommit=bc84c2b`、`gitBranch=main`、`gitDirty=false`；桌面七项复跑 **7/7**，win-unpacked `total=2450ms`、portable `extraction=18325ms total=4412ms`。
- 发布复跑修复元数据隔离与 portable 启动探针的成功报告后退出滞留处理，10 秒宽限后清理进程树，所有业务断言不变；修复提交 `19dbcc8` 已推送 `main`。
- 清理 20 个可再生产物目标，共约 8.3 GiB：electron-builder 内部 release、UI/Server/CLI dist、过期工具 E2E 与桌面临时目录、Phase 21 预览包二进制/win-unpacked、根目录旧 `0.18.0` 安装包。
- 保留 `0.18.1` 三个分发包、win-unpacked、manifest、`0.18.0` 回滚备份及全部验收 JSON/截图/日志；下次构建会自动重建已清理的中间产物。
