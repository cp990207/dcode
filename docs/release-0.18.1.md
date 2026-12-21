# dcode 0.18.1 发布说明

> 日期：2026-12-21
> 阶段：Phase 24.1 · 披露与浮层交互修复
> 分支：`phase/24-ui-modernization`
> 源码提交：`f60088d`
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
- 跨进程 smoke：`load=374ms nodes=21757 folds=50 fps=60`。
- 视觉基线：96 张通过；仅更新模型/模式菜单的 8 张预期变化图。
- UI Lint：0 error / 10 条既有 warning；脚本 Lint 0 warning / 0 error。
- 架构检查：0 violation；核心边界 19,356 个参考文件哈希一致。

## 桌面发布

- `0.18.1` ZIP、NSIS、portable 与 win-unpacked 已生成；打包内 `version.json` 为 `gitCommit=f60088df8fc583c07aa8fbc9164dbd5e7c5c38fd`、`gitDirty=false`。
- ZIP：207,161,045 bytes，SHA-256 `7299e0ca6ce99bb448e5a216421cf5aa01aee9034c3e9d37fb14868eb7175f45`。
- NSIS：163,098,939 bytes，SHA-256 `68c465bea057d40e8565cd8f062e5b782b1bdebcb48d5ce4f4966278c836d04f`。
- Portable：211,358,944 bytes，SHA-256 `efe561163ff997382ac23d7cd17615ddb7b9e55f7f3ee77913b35a2b77a7a831`。
- 旧 `0.18.0` 已校验并备份到 `artifacts/release-0.18.1/preflight-0.18.0/`。
- 桌面七项回归 **7/7**；win-unpacked `total=1588ms`，portable `extraction=10018ms total=3269ms`，均 `connected=true`、`workspace-restart=persisted`，plugins=11、skills=9、commands=1、mcp=6。
- 打包成品：完全访问 + Plan → ExitPlanMode → 批准 → 继续闭环通过；桌面/390px 审批按钮均 `hit=true`。模型/模式菜单锚点、确认框全屏遮罩、工具卡/工具组关闭逐帧采样均通过。
- 独立验收：全新验证者复跑 10 项标准，`passed=true`，evidence 非空；证据 `artifacts/release-0.18.1/independent-verification.json`。

## 仓库发布与清理

- 发布分支：`phase/24-ui-modernization`；远端：[GitHub 发布分支](https://github.com/cp990207/dcode/tree/phase/24-ui-modernization)。
- 代码提交：`f60088d`；桌面验收记录：`0f96eed`；独立验收记录：`d639cad`。发布说明、进度与清理记录随本分支一起推送。
- 未合并 `main`，未创建 `v0.18.1` tag；当前正式版本 tag 仍为 `v0.17.0`。
- 保留：根目录 `release/` 下的 `0.18.1` ZIP、NSIS、portable、win-unpacked 与 manifest；`artifacts/release-0.18.1/` 的验收 JSON、截图和 `0.18.0` 回滚备份。
- 清理：移除 electron-builder 内部 release、UI/Server/CLI 编译输出、过期工具 E2E 与桌面临时目录、Phase 21 预览包二进制和 win-unpacked，以及根目录旧 `0.18.0` 安装包；共移除 20 个目标、约 8.3 GiB。对应预览验收 JSON、截图、日志与 README 均保留。
