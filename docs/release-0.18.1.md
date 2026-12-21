# dcode 0.18.1 发布说明

> 日期：2026-12-21
> 阶段：Phase 24.1 · 披露与浮层交互修复
> 分支：`phase/24-ui-modernization` → `main`
> 版本 tag：`phase-24-done` / `v0.18.1`（annotated，指向合并提交）
> 源码提交：`f60088d`；合并提交：`bc84c2b8b1ed4c69d7459420b9b08180a1c78a98`
> 范围：UI-only 交互修复；ZCode 核心、V4、Server API 与桌面生命周期零修改。

## 修复内容

- 工具组、工具卡与思考过程关闭时不再出现完整正文回闪。关闭动画的零高度/零透明度终态保持到 React 卸载，展开动画仍允许流式内容继续增长。
- 思考自动收起、手动收起、嵌套工具组和快速反切均纳入逐帧回归。
- 模型菜单、模式菜单、确认框、侧栏右键菜单与添加工作区对话框统一 portal 到页面根节点，避免 composer/sidebar 的 `transform` 破坏 fixed 定位。
- 浮层打开时重新计算位置，并短暂跟随动画中的锚点，避免应用入场或输入区上浮造成首帧偏移。

## 验证结果

- UI 单测：70 文件 / 536 测试通过。
- 类型检查与生产构建：通过。
- UX E2E：全部通过，包含披露 `finish` 同步采样、快速反切、reduced motion、浮层锚点和确认框遮罩几何。
- 跨进程 smoke：分支验收 `load=374ms nodes=21757 folds=50 fps=60`；`main` 正式发布复跑 PASS，`load=695ms nodes=21757 folds=50 fps=52.7`（当前环境）。
- 视觉基线：96 张通过；仅更新模型/模式菜单的 8 张预期变化图。
- UI Lint：0 error / 10 条既有 warning；脚本 Lint 0 warning / 0 error。
- 架构检查：0 violation；核心边界 19,356 个参考文件哈希一致。

## 桌面发布

- 正式 `0.18.1` ZIP、NSIS、portable 与 win-unpacked 由合并后的 `main` 重建；打包内 `version.json` 记录合并提交、`gitBranch=main`、`gitDirty=false`。
- ZIP：207,161,014 bytes，SHA-256 `754228e60d39b7d6ba7632b9061af63719f9d0330960ea017a33fc941a737cc0`。
- NSIS：163,098,775 bytes，SHA-256 `681336ce569c77e2feb80e0eb7d2e20db0a3dabd68988f35adde6ad5002ec674`。
- Portable：211,358,961 bytes，SHA-256 `bece80f2658b0e5004f5777711a5aabebb939bd15b93fc9f988c6c1ecc34780e`。
- 旧 `0.18.0` 已校验并备份到 `artifacts/release-0.18.1/preflight-0.18.0/`。
- 桌面七项回归 **7/7**；win-unpacked `total=2450ms`，portable `extraction=18325ms total=4412ms`，均 `connected=true`、`workspace-restart=persisted`，plugins=11、skills=9、commands=1、mcp=6。
- 打包成品：完全访问 + Plan → ExitPlanMode → 批准 → 继续闭环通过；桌面/390px 审批按钮均 `hit=true`。模型/模式菜单锚点、确认框全屏遮罩、工具卡/工具组关闭逐帧采样均通过。
- 独立验收：全新验证者复跑 10 项标准，`passed=true`，evidence 非空；证据 `artifacts/release-0.18.1/independent-verification.json`。

## 仓库发布与清理

- 发布分支：`phase/24-ui-modernization` → `main`；远端：[GitHub main](https://github.com/cp990207/dcode/tree/main)。
- 代码提交：`f60088d`；桌面验收记录：`0f96eed`；独立验收记录：`d639cad`；以 `--no-ff` 合并 `main`。
- annotated tag `phase-24-done` / `v0.18.1` 指向合并提交 `bc84c2b`；GitHub Release：[dcode 0.18.1](https://github.com/cp990207/dcode/releases/tag/v0.18.1)，三个分发包已上传且远端 digest 与本地 SHA-256 一致。
- 发布复跑发现元数据隔离与 portable 启动探针在成功报告后偶发等待进程退出，已按既有 packaged-smoke 契约增加 10 秒宽限与进程树清理，所有断言不变；修复提交 `19dbcc8` 已推送 `main`。
- 保留：根目录 `release/` 下的 `0.18.1` ZIP、NSIS、portable、win-unpacked 与 manifest；`artifacts/release-0.18.1/` 的验收 JSON、截图和 `0.18.0` 回滚备份。
- 清理：移除 electron-builder 内部 release、UI/Server/CLI 编译输出、过期工具 E2E 与桌面临时目录、Phase 21 预览包二进制和 win-unpacked，以及根目录旧 `0.18.0` 安装包；共移除 20 个目标、约 8.3 GiB。对应预览验收 JSON、截图、日志与 README 均保留。
