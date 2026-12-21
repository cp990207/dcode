# dcode 0.18.0 发布说明

- 日期：2026-12-21
- 产品阶段：`Phase 24 · UI 视觉与交互现代化`
- 分支：`phase/24-ui-modernization`
- 源码提交：`2da33293bf84c27f8e8655f114e21dbfe5c2e2bc`
- 设计稿：[Cheso 项目](https://cheso.ai/agent/project_01mab8j6ase28vprse0vhze7kk)
- 说明：本版为 UI 现代化桌面预览构建，未创建版本 tag；ZCode 核心、V4 schema、Server API 与桌面生命周期零修改。

## 1. 本版范围

- 参考已认可的 Cheso 设计稿，保留现有信息架构、明暗主题与 Phase 23 工具真实状态。
- 冷调石墨灰四档表面、1px 发丝边框、薄荷绿/蓝紫语义色、12px 卡片、16px 顶栏标题与等宽数字。
- 应用与最新轮消息入场、滑动页签、侧栏/移动遮罩过渡、输入焦点上浮、工具/思考 260ms 高度披露、工具成功一次高亮、复制与回到底部反馈。
- `AnimatedDisclosure` 保持收起后卸载语义；退场期间 `inert`/`aria-hidden`，动画结束恢复焦点环可见，快速反切从真实中断点继续。
- 桌面壳背景色与新主题同步；浅色文字与语义色对比度达到 WCAG AA。

## 2. 源码验收

- UI **70 文件 / 535 单测**、类型检查、生产构建通过。
- smoke：`load=270ms nodes=21757 folds=50 fps=60`。
- UX E2E：全部通过，含输入聚焦、reduced motion、披露退场隔离/焦点溢出恢复、390px 工具停止与计划审批。
- 视觉基线：**96 张**更新后复跑通过（±2 AA 容差，≤0.1% 像素）。
- UI Lint 0 error（10 条既有 warning）；脚本 Lint 0 warning / 0 error；架构检查 0 violation；核心边界通过。

## 3. 桌面验收

- `bash scripts/build-desktop.sh` 通过，打包内 `version.json` 为 `version=0.18.0`、`gitCommit=2da3329`、`gitBranch=phase/24-ui-modernization`、`gitDirty=false`。
- 桌面七项回归 **7/7**；win-unpacked `total=3035ms`，portable `extraction=9479ms total=3378ms`，均 `connected=true`、`workspace-restart=persisted`，plugins=11、skills=9、commands=1、mcp=6。
- 打包成品完成完全访问 + Plan → ExitPlanMode → 批准 → 继续闭环；桌面/390px 审批按钮均 `hit=true`。
- 实时 Token 浮层在桌面/390px 下标签单行、请求模型 1 行、统计口径 2 行、无横向溢出。
- 证据：`artifacts/release-0.18.0/packaged-interaction-verification.json` 与对应截图。
- 独立验收：全新验证者复跑单测、类型检查、Lint、核心边界、视觉 96、桌面七项、产物哈希/版本与打包交互证据，9 条标准全部通过，`passed=true`；证据 `artifacts/release-0.18.0/independent-verification.json`。

## 4. 产物

- 根目录 `release/`：win-unpacked、ZIP、NSIS、portable、README 与 `manifest.json`。
- portable：211,358,747 bytes；SHA-256 `67de52fa255ef562bc8fa6620146208c4397ea2f4babdcfe1a3c1266ce97b3d8`。
- NSIS：163,098,782 bytes；SHA-256 `388f34c23c77dde154dd61d1ac874af96c2d868f053775c5da9a667417a80f68`。
- ZIP：207,160,859 bytes；SHA-256 `84d587e3ce4bbc6748c5395e95f18408fe0d898fc779f52e35d00fcd60fd3987`。
- 旧 `0.17.0` 产物备份：`artifacts/release-0.18.0/preflight-0.17.0/`。

## 5. 已知限制

- 视觉基线依赖当前 Windows 字体与 Chromium 渲染；跨机器需重新生成。
- 未做代码签名，无自动更新。
- 隐藏 Electron 窗口的 CDP 指针点击不稳定，打包成品状态栏验收使用 DOM click 触发同一 React 处理器，并继续验证真实浮层几何与截图。
