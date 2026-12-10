# AGENTS.md — dcode 工作区约定

面向在本仓库工作的 AI Agent（包括 ZCode 自身）。

## 当前阶段

**Phase 13 已收口（启动、工作区与元数据隔离，v0.13.0）**：portable 解压 splash + ZIP 直接展开、Electron 阶段启动页、Server/splash 并行、传输就绪即 connected；主进程 `ui-storage.json` 稳定保留 workspace/会话/布局；ZCode Provider、凭据、CLI 会话/用量库与桌面专属 HOME 全部隔离。分支 `fix/desktop-startup-workspace-isolation`，计划 [plans/desktop-startup-workspace-isolation.md](plans/desktop-startup-workspace-isolation.md)，决策 [ADR-006](docs/adr/ADR-006-desktop-startup-storage-isolation.md)，调研 [docs/research/desktop-startup-workspace-isolation-2026-12.md](docs/research/desktop-startup-workspace-isolation-2026-12.md)。portable 解压 50.0s → 6.82s，双击到可用 59.4s → 10.34s（同版本多次 6.82–13.65s）；portable 体积增至约 184.8 MiB。独立验收 `passed=true`，已合并 `main` 并打 `v0.13.0`。**Phase 12 已收口（模型与 Provider 设置交互复刻）**：按 DSH Models 设置隐藏 ZCode 账户/内置 Provider、模板创建只填 API Key、自定义 Provider 才要求协议/端点/模型、已保存 Key 更换/清除、模型行折叠、单 Provider 展开；分支 `phase/12-provider-ux` 已合并 `main`（tag `p12-start` / `p12-done` / `phase-12-done` / `v0.12.0`），产品版本 `0.12.0`；Gate [docs/phase-12-gate.md](docs/phase-12-gate.md)。计划 [plans/phase-12-provider-ux.md](plans/phase-12-provider-ux.md)，审计 [docs/research/provider-settings-ux-2026-12.md](docs/research/provider-settings-ux-2026-12.md)。桌面工程优化已通过独立验收并合并 `main`（包体、构建一致性与测试可复现性）。Phase 11 已收口（Provider 自由配置与桌面主题；tag `p11-start` / `p11-done` / `phase-11-done` / `v0.11.0`）。Phase 10 已收口（`/` 命令面板、Provider 常用模板、连接降噪、IME/输入框/滚动；tag `p10-start` / `p10-done` / `phase-10-done` / `v0.10.0`）。Phase 8、Phase 9 已收口并合并 `main`（tag `p8-done`/`phase-8-done`、`p9-done`/`phase-9-done`、产品 `v0.9.0`）；G4 时间门控（2026-12-17）继续。Phase 7（tag `p7-done`）、Phase 6（`p6-done`）、Phase 5（`p5-done`）、Phase 4（工程完成，dogfooding 至 2026-12-17）已收口；Phase 0/1/2/3 已通过 Gate（`phase-3-done`）。

**Phase 14 工具调用过程与折叠语义（2026-12-07，已收口）**：修复全局“收起全部”误收起最终结论；按钮改为“展开全部工具 / 收起全部工具”，只控制工具组，单轮 divider 保留整轮折叠；多工具组独立、运行/历史默认策略、状态摘要、当前目标、错误自动展开、IO 复制与窄屏布局已落地。分支 `fix/tool-timeline-collapse` 已合并 `main`，计划 [plans/phase-14-tool-timeline.md](plans/phase-14-tool-timeline.md)，调研 [docs/research/tool-timeline-ux-2026-12-07.md](docs/research/tool-timeline-ux-2026-12-07.md)，Gate [docs/phase-14-gate.md](docs/phase-14-gate.md)。50 文件 / 364 单测、smoke、UX、视觉 60、核心边界与独立验收通过；tag `phase-14-done`；产品版本仍为 v0.13.0。

**Phase 15 思考过程流式展示与排版（2026-12-07，已收口）**：调研 DSH/ZCode 后确认 reasoning 增量链路正常，问题在 150ms 传输帧合并与默认收起的 `<details><pre>` 展示。新增 UI-only rAF reveal、运行态自动展开、衬线排版、限高内部滚动、自动收起与 reduced motion；用户手动控制优先。分支 `fix/reasoning-stream-ux` 已合并 `main`，计划 [plans/phase-15-reasoning-stream.md](plans/phase-15-reasoning-stream.md)，调研 [docs/research/reasoning-stream-ux-2026-12-07.md](docs/research/reasoning-stream-ux-2026-12-07.md)，Gate [docs/phase-15-gate.md](docs/phase-15-gate.md)。52 文件 / 378 单测、smoke、UX、视觉 64、核心边界与独立验收通过；tag `phase-15-done`；产品版本仍为 v0.13.0。

**Phase 16 桌面外壳滚动与启动遮罩（2026-12-07，已收口）**：锁定 `html/body/#root` 与 `.app` 的 document 滚动，长会话只在对话区内部滚动；portable 移除非置顶的 NSIS `BgImage` 解压提示，只保留 Electron splash，并提升到 `screen-saver` always-on-top 层级，显示时重新置顶、聚焦。分支 `fix/desktop-shell-scroll-splash` 已合并 `main`，计划 [plans/phase-16-desktop-shell-scroll-splash.md](plans/phase-16-desktop-shell-scroll-splash.md)，调研 [docs/research/desktop-shell-scroll-splash-2026-12-07.md](docs/research/desktop-shell-scroll-splash-2026-12-07.md)，Gate [docs/phase-16-gate.md](docs/phase-16-gate.md)。UI 52 文件 / 378 单测、契约 9/9、smoke、UX、视觉 64、核心边界、桌面 7/7 与独立验收 `passed=true`；tag `phase-16-done`；产品版本仍为 v0.13.0。

**Phase 17 启动界面单一视觉表面（2026-12-07，已收口）**：确认“双框”不是两个窗口，而是不透明 splash 原生窗口与 HTML 卡片两层表面；splash 改为 `transparent:true` + 零alpha背景，HTML 根/body 透明，只保留一张不透明卡片。分支 `fix/startup-splash-single-surface` 已合并 `main`，计划 [plans/phase-17-startup-splash-single-surface.md](plans/phase-17-startup-splash-single-surface.md)，调研 [docs/research/startup-splash-single-surface-2026-12-07.md](docs/research/startup-splash-single-surface-2026-12-07.md)，Gate [docs/phase-17-gate.md](docs/phase-17-gate.md)。UI 52 文件 / 378 单测、契约 10/10、smoke 60fps、UX、视觉 64、核心边界、桌面 7/7 与 portable 烟测均通过；独立验收 `passed=true`；tag `phase-17-done`；产品版本仍为 v0.13.0。

**Phase 18 对话内容宽度与留白（2026-12-10，已收口）**：根因是 Phase 6 后置 `--content-max:880px` 与正文 `72ch`、工具 `820px`、思考 `76ch` 多层限制叠加。对话、输入区与状态栏统一为 `1440px` 响应式内容列，AI 输出子组件占满同列；保留用户气泡 72%、24px 最小边距与单一滚动所有者。计划 [plans/phase-18-conversation-width.md](plans/phase-18-conversation-width.md)，调研 [docs/research/conversation-width-ux-2026-12-10.md](docs/research/conversation-width-ux-2026-12-10.md)，Gate [docs/phase-18-gate.md](docs/phase-18-gate.md)。UI 55 文件 / 391 单测、构建、smoke 60fps、UX 1280/1600/768 几何断言、视觉 64、类型检查、Lint、架构与核心边界通过；独立验收 `passed=true`；产品版本现为 v0.14.0。

**Phase 19 状态栏信息与运行态（2026-12-10，已发布 `0.15.0`，桌面七项回归与独立验收通过）**：对齐 DSH Activity/Usage/Context 与插件式 Turn 读数，新增运行态、子 Agent、模型/推理/工具/窗口范围明细；统一 portal 浮层与单一打开状态，补齐 390px 降级。计划 [plans/phase-19-statusbar.md](plans/phase-19-statusbar.md)，调研 [docs/research/statusbar-observability-2026-12-10.md](docs/research/statusbar-observability-2026-12-10.md)。UI 56 文件 / 405 单测、构建、smoke 60fps、UX、视觉 68、类型检查、Lint、架构与核心边界通过；Phase 19 发布版本升级为 `0.15.0`。

- 产品实现只放在 `workbench/`；ZCode Agent 核心仍只读。
- 真实模型密钥只写入 gitignored 的 `provider_config.json`，不提交、不写入文档；UI 不回显 Key。
- 改动后至少跑：`pnpm --filter @dcode/ui test`（在工作副本 `workbench/.work/zcode`）与 `bash scripts/e2e-smoke.sh`；Provider/设置/连接改动追加 `bash scripts/e2e-provider.sh`；侧栏/设置/工作区改动追加 `bash scripts/e2e-ux.sh`；视觉改动追加 `bash scripts/e2e-visual.sh`（有意变更后 `--update`）；韧性改动追加 `bash scripts/e2e-resilience.sh`；数据/启动工具改动追加 `bash scripts/test-data-tools.sh` / `bash scripts/test-startup.sh`；桌面端改动追加 `bash scripts/build-desktop.sh` 与 `bash scripts/test-desktop.sh`；涉核心/升级时追加 `bash scripts/verify-core-boundary.sh`、`bash scripts/doctor.sh --deep`。

## 架构不变式

- ZCode Agent 核心默认只读：agent loop、工具、权限、会话、模型接入、上下文管理。
- 需要修改核心时，必须先写 ADR，说明原因、范围、回滚方案，并在提交信息中标注。
- UI 层可独立迭代；集成缝优先放在 ZCode 客户端/服务端协议边界。
- 复用 DSH 代码需保留 MIT 声明；ZCode 侧遵守 Apache-2.0。

## 每次开始工作前

1. 读 `progress/status.md`，确认当前阶段与下一步。
2. 读 `plans/roadmap.md` 与对应阶段计划。
3. 检索 `experience/log.md`，避免重复踩坑。
4. 涉及架构选择时，先看 `docs/adr/` 是否已有结论。

## 必须遵守

- `references/` 只读；升级参考版本只通过 `scripts/update-references.sh`。
- 不修改 ZCode Agent 核心；确需修改时先立 ADR。
- 新发现的问题/方案先记录到 `experience/log.md` 或 `docs/research/`，再改代码。
- 每个有意义的架构决策补一条 ADR，编号递增，状态明确（提议 / 接受 / 废弃）。
- 提交前更新 `progress/status.md` 的进度与下一步。
- 不提交密钥、`.env`、构建产物、参考源码。
- 文档默认中文；代码、提交信息、分支名用英文。

## 目录速查

| 目录 | 放什么 |
| --- | --- |
| `docs/` | 章程、调研、架构、ADR |
| `plans/` | 路线图、阶段计划 |
| `progress/` | 状态与下一步 |
| `experience/` | 踩坑与解决方案 |
| `references/` | 上游源码（只读，gitignore） |
| `workbench/` | 我们的实现代码 |
| `artifacts/` | 截图、原型、实验产物（gitignore） |
| `scripts/` | 辅助脚本 |
