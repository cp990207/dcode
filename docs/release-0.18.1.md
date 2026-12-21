# dcode 0.18.1 发布说明

> 日期：2026-12-21
> 阶段：Phase 24.1 · 披露与浮层交互修复
> 分支：`phase/24-ui-modernization`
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
- 跨进程 smoke：`load=439ms nodes=21757 folds=50 fps=60`。
- 视觉基线：96 张通过；仅更新模型/模式菜单的 8 张预期变化图。
- UI Lint：0 error / 10 条既有 warning；脚本 Lint 0 warning / 0 error。
- 架构检查：0 violation；核心边界 19,356 个参考文件哈希一致。

## 桌面发布

- 正在重建 `0.18.1` ZIP、NSIS、portable 与 win-unpacked；旧 `0.18.0` 已校验并备份到 `artifacts/release-0.18.1/preflight-0.18.0/`。
- 桌面七项回归、打包成品交互与独立验收结果将在构建完成后补充。
