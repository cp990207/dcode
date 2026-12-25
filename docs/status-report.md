# dcode 状态报告（2026-12-25，v0.20.0 对话与模型自主网页搜索已发布）

> 这是阶段性交付说明，供验收。**不掩盖未完成项**；Gate 状态按主执行计划判定。

## 1. 结论

- **G0（Phase 0 调研/决策）**：✅ 通过，tag `phase-0-done`。
- **G1（Phase 1 MVP）**：✅ 通过，tag `phase-1-done`。
- **G2（Phase 2 能力对齐）**：✅ 通过，tag `phase-2-done`（真实模型、MCP、会话、Skills/Commands、检查点回滚、子 Agent、上下文、Provider 设置均可用；跨进程冒烟通过）。详细计划：[plans/phase-2-capabilities.md](../plans/phase-2-capabilities.md)。
- **G3（Phase 3 UI/UX）**：✅ 通过，tag `phase-3-done`（Markdown/代码块/高亮、轮次/工具组、长会话性能、Diff 并排/大 diff、审批快捷键、面板、命令面板、布局记忆、视觉基线均完成）。计划：[plans/phase-3-polish.md](../plans/phase-3-polish.md)。
- **G4（Phase 4 稳定）**：🟡 工程完成，时间门控（P4-0–P4-5 已完成：运维/备份恢复/韧性/升级演练/文档；连续两周 dogfooding 至 2026-12-17）。Phase 12 收口后产品版本为 0.12.0；G4 通过时打 `phase-4-done`（`v0.9.0` 已于 2026-12-04 补打）。预验收见 [docs/phase-4-gate.md](phase-4-gate.md)。
- **G5（Phase 5 UI/UX 质感）**：✅ 通过，tag `p5-done`（工作区树/当前会话归档/设置导航/视觉与交互；205 单测 + UX E2E；视觉 24 零差异）。计划见 [plans/phase-5-uiux.md](../plans/phase-5-uiux.md)。
- **G6（Phase 6 细节打磨）**：✅ 通过，tag `p6-done`（目录选择器/中性表面/焦点几何；223 单测；视觉 24 零差异；回归 10/10）。计划见 [plans/phase-6-polish.md](../plans/phase-6-polish.md)。
- **G7（Phase 7 输入与浮层）**：✅ 通过，tag `p7-done`（输入去高亮/上下文锚定浮层/模型两级菜单/关于 0.7.0；236 单测；视觉 32 张；回归 10/10）。计划见 [plans/phase-7-composer.md](../plans/phase-7-composer.md)，Gate 见 [docs/phase-7-gate.md](phase-7-gate.md)。
- **G8（Phase 8 模式与状态）**：✅ 通过，tag `p8-done` / `phase-8-done`（四档模式选择器/完全访问勾选确认/计划折叠/DSH 四段式状态栏/关于 0.8.0；258 单测；UX E2E；视觉 48 张；回归 10/10）。计划见 [plans/phase-8-composer-modes.md](../plans/phase-8-composer-modes.md)，Gate 见 [docs/phase-8-gate.md](phase-8-gate.md)。
- **G9（Phase 9 桌面端）**：✅ 通过，tag `p9-done` / `phase-9-done` / `v0.9.0`（Electron 壳/生命周期/原生目录桥/自包含 staging/zip+NSIS+portable；11/11 回归 PASS）。计划见 [plans/phase-9-desktop.md](../plans/phase-9-desktop.md)，运行手册 [docs/desktop-runbook.md](desktop-runbook.md)，Gate [docs/phase-9-gate.md](phase-9-gate.md)。
- **G10（Phase 10 输入/模型/启动）**：✅ 通过，tag `p10-done` / `phase-10-done` / `v0.10.0`（`/` 命令面板/Provider 常用模板/连接降噪/IME/输入框/滚动；300 单测；UX E2E/视觉 52/桌面 4/4；核心零修改）。计划见 [plans/phase-10-ergonomics.md](../plans/phase-10-ergonomics.md)，Gate [docs/phase-10-gate.md](phase-10-gate.md)。
- **G11（Phase 11 Provider/主题）**：✅ 通过，tag `p11-done` / `phase-11-done` / `v0.11.0`（无 Provider 首次启动、自定义协议/URL/Key/模型/思考、Provider 编辑/测试连接、桌面原生主题同步与持久化；331 单测；`e2e-provider` PASS；桌面 4/4；核心零修改）。计划见 [plans/phase-11-provider-config.md](../plans/phase-11-provider-config.md)，Gate [docs/phase-11-gate.md](phase-11-gate.md)。
- **G12（Phase 12 Provider 交互）**：✅ 通过并收口，tag `p12-done` / `phase-12-done` / `v0.12.0`（账户/内置 Provider 下线、模板只填 Key、自定义模型折叠、Key 更换/清除、单展开编辑；339 单测；Provider/UX/smoke×2/视觉 52/桌面 4/4；核心零修改）。计划见 [plans/phase-12-provider-ux.md](../plans/phase-12-provider-ux.md)，Gate [docs/phase-12-gate.md](phase-12-gate.md)。
- **G13（Phase 13 启动/工作区/元数据隔离）**：✅ 已通过并收口（portable 解压 50.0s → 6.82s；双击到可用 59.4s → 10.34s；workspace 双启动保留；ZCode 哨兵数据库/Provider/凭据不变；UI 348 测试、桌面 7/7、视觉 52 张、doctor 20/20 通过；独立验收 `passed=true`；tag `v0.13.0`）。计划见 [plans/desktop-startup-workspace-isolation.md](../plans/desktop-startup-workspace-isolation.md)，决策 [ADR-006](adr/ADR-006-desktop-startup-storage-isolation.md)。
- **G18（Phase 18 对话内容宽度）**：✅ 已通过并随 `v0.14.0` 发布（`1440px` 响应式内容列；正文/Markdown/代码/表格/工具/思考同列宽；1280/1600 几何断言与 768px 无横向溢出；UI 55 文件 / 391 单测、构建、smoke、UX、视觉 64、类型检查、Lint、核心边界通过；独立验收 `passed=true`）。计划见 [plans/phase-18-conversation-width.md](../plans/phase-18-conversation-width.md)，调研见 [conversation-width-ux-2026-12-10.md](research/conversation-width-ux-2026-12-10.md)。
- **G19（Phase 19 状态栏信息与运行态）**：✅ 已通过并发布 `0.15.0`（DSH 风格四段式 + 运行态/子 Agent + 统计范围 + portal 浮层 + 390px 降级；UI 56 文件 / 405 单测、构建、smoke 60fps、UX、Provider、视觉 68、类型检查、Lint、架构与核心边界通过；冻结复验 `passed=true`；tag `phase-19-done` / `v0.15.0`）。计划见 [plans/phase-19-statusbar.md](../plans/phase-19-statusbar.md)，调研见 [statusbar-observability-2026-12-10.md](research/statusbar-observability-2026-12-10.md)，Gate 见 [phase-19-gate.md](phase-19-gate.md)。
- **G19.1（会话归档成员关系修复）**：✅ 已通过并升级为 `0.15.1`（普通列表与已归档列表互斥，刷新/搜索/当前会话占位行/恢复/工作区切换均覆盖；UI 57 文件 / 411 单测、构建、UX、smoke、Provider、韧性、视觉 68、核心边界通过；桌面包七项回归与真实产物归档 E2E 通过）。调研见 [session-archive-membership-2026-12-10.md](research/session-archive-membership-2026-12-10.md)。
- **G20（Phase 20 会话面板、上下文洞察与任务摘要）**：✅ 已通过并发布 `0.16.0`（环境/七段组成/20 柱增量/统计/子 Agent 浮层、顶部运行入口、Todo 摘要、上下文时间线；UI 63 文件 / 453 单测、构建、UX、smoke 60fps、视觉 80、类型检查、Lint 0 error、参考完整性与核心边界通过；桌面七项与打包成品 E2E 通过；独立验收 `passed=true`）。计划见 [phase-20-session-insights.md](../plans/phase-20-session-insights.md)，调研见 [session-insights-2026-12-14.md](research/session-insights-2026-12-14.md)，Gate 见 [phase-20-gate.md](phase-20-gate.md)。
- **G21（Phase 21 状态栏实时 Token 速率）**：✅ 已通过并随 `0.17.0` 发布（3 秒窗口 TPS、TTFT、停顿、density 估算、官方 usage 校准与空闲精确请求指标；UI 65 文件 / 471 单测、构建、smoke 60fps、UX、视觉 80、Lint 0 error、核心边界通过；独立验收 `passed=true`）。计划见 [phase-21-statusbar-token-rate.md](../plans/phase-21-statusbar-token-rate.md)，Gate 见 [phase-21-gate.md](phase-21-gate.md)。
- **G21.1（Phase 21.1 阻塞交互与授权选择）**：✅ 已通过并随 `0.17.0` 发布（`userInput` 面板、`fullAccessOption`、完整应答、390px 防遮挡；UI 66 文件 / 480 单测、构建、smoke、UX、视觉 80、桌面七项、打包成品闭环与独立验收通过）。计划见 [phase-21-1-blocking-interactions.md](../plans/phase-21-1-blocking-interactions.md)，Gate 见 [phase-21-1-gate.md](phase-21-1-gate.md)。
- **G21.2（Phase 21.2 实时 Token 详情布局）**：✅ 已通过并随 `0.17.0` 发布（请求模型/统计口径通栏，标签单行、值占满内容宽度；桌面/390px 无横向溢出；UI 67 文件 / 489 单测、构建、smoke、UX、视觉 80、桌面七项、打包成品与独立验收通过）。Gate 见 [phase-21-2-gate.md](phase-21-2-gate.md)。
- **G22（Phase 22 MiniMax 套餐新模型）**：✅ 已通过并随 `0.17.0` 发布（套餐模型目录、个人 Provider 配置补齐、`DeepSeek-Flash` / `MiniMax-M4-Highspeed`、`xhigh` 档位；Phase 22 当时 67 文件 / 488 单测，`0.17.0` 合计 489 单测；构建、smoke、Provider/UX、视觉 80、Lint 0 error、核心边界通过）。计划见 [phase-22-minimax-plan-models.md](../plans/phase-22-minimax-plan-models.md)，调研见 [minimax-plan-model-catalog-2026-12-17.md](research/minimax-plan-model-catalog-2026-12-17.md)，Gate 见 [phase-22-gate.md](phase-22-gate.md)。
- **G23（Phase 23 工具长时间运行可感知性）**：✅ 独立验收通过，已提交 `7948c93` 并随 Phase 24.1 合并 `main`，未单独打 tag（阶段拆分、真实计时/输出、诚实超时、后台任务与停止；UI 69 文件 / 532 单测、构建、smoke、UX×2、视觉 88、真实 Bash、Lint 0 error、核心边界通过）。计划见 [phase-23-tool-liveness.md](../plans/phase-23-tool-liveness.md)，Gate 见 [phase-23-gate.md](phase-23-gate.md)。
- **G24（Phase 24 UI 视觉与交互现代化）**：✅ 已收口，独立验收 `passed=true`（石墨灰表面、薄荷绿/蓝紫语义色、滑动页签、输入焦点上浮、侧栏折叠、披露动画、工具成功脉冲与 reduced motion；UI 70 文件 / 535 单测、构建、smoke 60fps、UX、视觉 96、Lint 0 error、架构、核心边界、桌面七项、打包成品交互与独立验收通过）。计划见 [phase-24-ui-modernization.md](../plans/phase-24-ui-modernization.md)，调研见 [ui-modernization-2026-12-21.md](research/ui-modernization-2026-12-21.md)，Gate 见 [phase-24-gate.md](phase-24-gate.md)，发布说明见 [release-0.18.0.md](release-0.18.0.md)。
- **G24.1（Phase 24.1 披露与浮层交互修复）**：✅ 已正式发布 `0.18.1`，独立验收 `passed=true`（工具/思考关闭回闪修复，模型/模式菜单、确认框、侧栏右键菜单与工作区对话框统一 portal；UI 70 文件 / 536 单测、构建、smoke 60fps、UX 逐帧、视觉 96、Lint 0 error、架构、核心边界、桌面七项与打包成品验收通过）。已合并 `main`，annotated tag `phase-24-done` / `v0.18.1` 指向合并提交；发布说明见 [release-0.18.1.md](release-0.18.1.md)。
- **G25（Phase 25 安全工具并发）**：✅ 已随 `0.19.0` 发布（版本化核心补丁把 Bash 动态只读结论接入 scheduler；hook、权限、目录变更与写命令保守回退；UI 537 单测、CLI 类型检查、smoke、视觉 96、架构、核心边界与升级演练通过）。计划见 [phase-25-safe-tool-concurrency.md](../plans/phase-25-safe-tool-concurrency.md)，决策见 [ADR-010](adr/ADR-010-safe-tool-concurrency.md)。
- **G26（Phase 26 三栏 UI 改版与紧凑密度）**：✅ 已随 `0.19.0` 发布（Code/对话/工作三模式、三栏外壳、品牌图标、详情抽屉、`@` 引用、快速开始与命令中心；60/240/42/24px 外壳尺寸、780px 首页、快速开始等宽同行；UI 84 文件 / 623 单测、完整 UX、视觉 96、smoke 60fps、桌面七项与独立验收通过）。计划见 [phase-26-ui-refinement.md](../plans/phase-26-ui-refinement.md)，Gate 见 [phase-26-ui-refinement-gate.md](phase-26-ui-refinement-gate.md)。

- **G27（Phase 27 对话与模型自主网页搜索）**：✅ 已随 `0.20.0` 发布（独立无工作区聊天、独立 DPAPI 搜索 Key、`web_search(query)` 模型工具决策、三档联网与可选确认开关；UI 93 文件 / 690 单测与 release 验证矩阵通过，用户真实 DeepSeek Search Key 实测确认功能正常；未单独出具独立验收代理报告）。计划见 [phase-27-chat.md](../plans/phase-27-chat.md)，决策见 [ADR-014](adr/ADR-014-model-driven-web-search-tool.md)，发布说明见 [release-0.20.0.md](release-0.20.0.md)。

**可运行产物**：

- Web：`http://127.0.0.1:3030`（`bash scripts/start-dcode.sh`），ZCode Server 直接托管 dcode UI。
- 桌面：`bash scripts/build-desktop.sh` → 根目录 `release/win-unpacked/dcode.exe` / `release/dcode-0.20.0-win-x64.zip` / NSIS / portable；`release/manifest.json` 记录大小与 SHA-256。当前发布说明见 [release-0.20.0.md](release-0.20.0.md)，历史发布说明见 [release-0.19.0.md](release-0.19.0.md)、[release-0.18.1.md](release-0.18.1.md)。

## 2. 完成矩阵

| 项 | 状态 | 证据 |
| --- | --- | --- |
| ZCode 核心零修改 | ✅ | `scripts/verify-references.sh` 通过；工作副本为 `.work` |
| 新 UI 壳 + `@zcode/client` | ✅ | `workbench/apps/dcode-ui` |
| 连接/握手/项目/建会话/发消息 | ✅ | S1 日志；浏览器验证 |
| 流式回复与轮次状态 | ✅ | `dcode-ui-connected.png` |
| 工具卡（成功/错误/参数/结果） | ✅ | `dcode-ui-tool-card.png` |
| 审批（Allow once/Allow always/Deny） | ✅ | 真实 Edit 审批；`resolveInteraction` |
| diff 展示 | ✅ | 真实 Edit 后 `file_diff`；`dcode-ui-diff.png` |
| 单会话刷新恢复 | ✅ | 刷新后标题/历史恢复 |
| 会话管理（列表/切换/重命名/归档/搜索） | ✅ | sessions-index + `renameSession` + task archive/unarchive |
| 模型列表与切换 | ✅ | 两级菜单（模型/推理等级）+ `switchModelConfig`（含 CAS）；UX E2E 实测切换 |
| Provider 设置页 | ✅ | 仅用户模板/自定义 Provider；模板只填 Key；自定义端点/模型/思考；Key 更换/清除；模型折叠与测试连接 |
| MiniMax 套餐模型目录 | ✅ | `DeepSeek-Flash` / `MiniMax-M4-Highspeed` 按模板补齐，写入个人 Provider 配置；创建表单与编辑器均可添加 |
| 实时 Token 状态栏 | ✅ | 3s 窗口 TPS、TTFT、停顿、官方 usage 校准、空闲精确请求指标；桌面/390px 详情布局 |
| 阻塞交互 | ✅ | `permission` / `userInput` 队列、计划审批、问答、完整应答、完全访问选项与窄屏防遮挡 |
| token/上下文用量 | ✅ | 环形触发器 + 锚定浮层（分段条/三行图例/缓存/累计）；compact 标记 |
| 模式/计划/状态栏 | ✅ | 四档模式（完全访问勾选确认）、计划默认折叠、DSH 四段式状态栏 + 明细；UX E2E 覆盖 |
| 桌面端壳 | ✅ | Electron 壳 + Server 生命周期 + 原生目录桥 + 自包含 staging；zip/NSIS/portable；11/11 回归 |
| 计划面板 | ✅ | snapshot.plan 展示 |
| 轨迹视图与搜索 | ✅ | `轨迹` tab + 过滤 |
| 暗色/亮色主题 | ✅ | `dcode-ui-dark.png`；桌面 `theme.json`、Web localStorage 持久化 |
| 单进程静态托管 | ✅ | 3030 直接提供 UI |
| 启动脚本/运行手册 | ✅ | `scripts/start-dcode.sh`；脚本启动后发送“你好”收到 mock 回复 |
| MCP/工具可见性 | ✅ | 服务器状态/工具数/失败原因 + 实际调用工具名/次数/状态；真实 documents 调用验证 |
| Skills/Commands 管理 | ✅ | 15 Skills / 8 Commands 可见；命令可填入输入框；4 个归一化单测 |
| 检查点/回滚 UI | ✅ | 预览 safe/unsafe/ignored + 冲突禁用 + 显式确认；真实写入后回滚删除 |
| 子 Agent 可视化 | ✅ | `subagent` 只读卡片 + 状态栏统计；真实 Explore 子 Agent 验证 |
| 自动化 Playwright 套件 | ✅ | `scripts/e2e-smoke.sh`：连接/发送/工具审批/轮次分组/Diff/大 diff/命令面板/布局/性能；`e2e-provider.sh`、`e2e-ux.sh`、`e2e-resilience.sh`、`e2e-visual.sh`；49 文件 / 348 单测 |
| Markdown / 代码块 / 高亮 | ✅ | 安全 Markdown 渲染；代码块 banner/复制/折叠；零依赖 TS/JS/JSON/CSS/HTML/Bash/Python 高亮 |
| 轮次分组 / 工具卡 | ✅ | turn 分组、工具组折叠、历史轮默认折叠、当前轮展开；工具卡一行摘要/中文状态/耗时 |
| 长内容性能 | ✅ | 长消息折叠；`content-visibility:auto`；500 轮基准 275ms / 19,919 节点 / 60fps |
| Diff 统一/并排 + 大 diff | ✅ | 统一/并排切换；>1500 行/200KB 默认 600 行并可展开 |
| 审批体验 | ✅ | 风险说明、A/Shift+A/D、默认安全焦点、输入框不劫持；真实 Write 审批 |
| 计划/上下文面板 | ✅ | 进度条/状态点、上下文空态一行、明暗一致；flex 主布局修复 |
| 命令面板/快捷键 | ✅ | Ctrl+K 面板、过滤/执行、? 帮助、Esc 关闭、会话命令 |
| 布局记忆/响应式 | ✅ | 侧栏/视图持久化；≤900 抽屉；状态栏精简 |
| UI 视觉与交互现代化 | ✅ | Phase 24：`styles-modern.css`、`AnimatedDisclosure`、滑动页签、输入焦点、侧栏/工具/思考动效；70 文件 / 535 单测、构建、smoke、UX、Lint、核心边界、桌面七项、打包成品交互与独立验收通过 |
| 三栏 UI 改版与紧凑密度 | ✅ | Phase 26：Code/对话/工作模式栏、品牌图标、详情抽屉、@ 引用、快速开始等宽同行、60/240/42/24px 外壳；84 文件 / 623 单测、完整 UX、视觉 96、桌面七项与独立验收通过 |
| 安全工具并发 | ✅ | Phase 25：ADR-010 版本化补丁把 Bash 动态只读结论接入 scheduler；hook/权限/目录变更保守回退，核心边界与聚焦行为回归通过 |
| 视觉基线 | ✅ | `scripts/e2e-visual.sh`：96 张（24 目标 × 明暗 × 1280/768），Phase 24 更新后复跑通过 |
| 对话内容宽度 | ✅ | Phase 18：`1440px` 内容列，正文/Markdown/代码/表格/工具/思考占满同列；用户气泡保持 72% 右对齐；UX 几何断言覆盖 1280/1600/768 |
| 斜杠命令面板 | ✅ | `/` 触发命令/技能/智能体三组；键盘/IME；`workspace-config` + `readWorkspacePresentation`；UX E2E 覆盖 |
| Provider 常用模板 | ✅ | 10 张卡片（Kimi/MiniMax/GLM/DeepSeek，套餐 vs API）；access 类型继承；UX E2E 端点断言 |
| 桌面打包 | ✅ | `scripts/build-desktop.sh`：win-unpacked / zip / NSIS / portable；staging/生命周期/打包烟测与桌面七项回归 PASS |
| 桌面官方能力资产 | ✅ | ADR-007；复用上游官方插件/bundled-skills staging；win-unpacked 与 portable 烟测均实测 plugins=11、skills=9、commands=1、mcp=6 |
| 根目录 release | ✅ | ADR-008；最终产物发布到 `release/`，`manifest.json` 记录大小、SHA-256 与 win-unpacked treeHash；发布脚本单测通过 |
| 桌面工程优化 | ✅ | 重建 UI/Server/CLI desktop-agent；staging 调试文件/sourcemap 清零；Electron locale 55→2；桌面四项常规与污染环境均 4/4 PASS；包体减少 8.5–9.2% |
| 桌面启动反馈与提速 | ✅ | NSIS portable splash + ZIP 直接展开；Electron 五阶段 splash；Server/splash 并行；win-unpacked splash 269ms、UI connected 1397ms、总计 1423ms；portable 解压 6.82s、双击到可用 10.34s |
| workspace / UI 偏好持久化 | ✅ | 主进程 `ui-storage.json` 原子存储；workspace、会话/client ID、布局、模式、设置分区与诊断统一迁移；双启动恢复 activePath，不依赖 origin |
| ZCode 元数据隔离 | ✅ | Provider/凭据/CLI 会话与用量库/日志全部锚定 dcode userData；桌面专属 HOME 安全白名单；哨兵 DB/Provider/凭据哈希不变 |
| 连接/会话状态分离 | ✅ | 传输/项目/订阅就绪即 connected；会话恢复/创建后台去重；UI 显示“正在启动会话…”；E2E 等待 `data-session-state=ready` |
| 运行版本清单 | ✅ | 构建生成 `dist/version.json`（UI/阶段/核心 commit/Node）；设置页“关于”；e2e 断言 |
| 核心边界（工作副本） | ✅ | `scripts/verify-core-boundary.sh`：17,522 文件哈希；仅 workspace/lock 两处允许差异；自测 5 用例 |
| 环境体检 | ✅ | `scripts/doctor.sh`：18 项检查、`--json`/`--deep`、自测与负例 |
| 运行健康检查 | ✅ | `scripts/healthcheck.sh`：server-info/UI/version.json/核心版本/workspace；隔离启停自测 |
| 启动/日志/状态 | ✅ | 端口预检、`run/dcode.json`、`logs/dcode.log` 10MB×3、`status`/`stop`；`test-startup.sh` 5 组 |
| 数据备份/恢复 | ✅ | `backup-data.sh`/`restore-data.sh`：tar.gz+manifest、逐文件哈希、路径安全、pre-restore 备份；5 组自测 |
| 错误边界/自动重连 | ✅ | `?crash=1` 兜底页；指数退避 500ms→8s×8；杀 Server→重连→历史恢复；`e2e-resilience.sh` PASS |
| 诊断导出 | ✅ | 设置页环形缓冲 50 条；Key/token 脱敏；复制/下载 JSON |
| 升级演练 | ✅ | `rehearse-upgrade.sh` 最终演练：7 步全成功 / 191 单测 / e2e；`20261203T015427Z` manifest 可追溯 |
| 实网升级检查 | ✅ no-op | 上游 `main` HEAD = 锁定 `a4b4445`，无新版本；差异为空 |
| 运行手册/Windows 入口 | ✅ | `docs/runbook.md` 三问/备份恢复/升级/故障表；`scripts/start-dcode.cmd` 实测 |
| 真实 Provider 配置路径 | ✅ | 内置模板 + Key 加载模型；`docs/research/provider-config-verification.md` |
| 真实模型验证 | ✅ | DeepSeek `deepseek-v4-pro`：读取、写入+审批、UI 展示；`artifacts/real-model/` |
| 升级演练/备份工具 | ✅ | `rehearse-upgrade.sh` 7 步全成功；`test-data-tools.sh` 5 组 PASS |
| 两周 dogfooding | 🟡 | 进行中：2026-12-03 → 2026-12-17；台账 `progress/dogfooding.md` |

## 3. 已实现的关键流程

1. **启动**：`scripts/start-dcode.sh` → ZCode Server（3030）+ 静态 dcode UI。
2. **连接**：`connectViaWebSocket` → V4 hello/clientHello → 项目归属。
3. **会话**：sessions-index 列表；创建/切换/恢复；重命名；归档/恢复归档；标题搜索；localStorage 记住上次会话。
4. **对话**：sendText → snapshot/delta → 时间线；流式文本；轮次耗时。
5. **工具**：toolCall 行 → 工具卡；成功/错误/参数/结果。
6. **审批**：pendingInteractions → 审批面板 → resolveInteraction → 工具继续执行。
7. **diff**：`output.display.kind=file_diff` → diff 视图（+/- 行）。
8. **模型**：provider/model 下拉；`switchModelConfig`。
9. **轨迹**：按行类型展示；搜索过滤。
10. **真实模型**：DeepSeek `deepseek-v4-pro` 读取文件、写入文件（审批 `allowOnce`）、读回确认；UI 显示工具卡、结果与用量。
11. **MCP 状态**：顶部“能力”标签/左侧“插件”入口；6 个 server、连接状态、工具数、失败原因；刷新重新连接。
12. **能力页**：MCP / Skills / Commands 三个分区；Skills 15 个、Commands 8 个可见；命令“填入”到输入框。
13. **检查点回滚**：轮分隔条显示文件改动统计与“回滚文件”；先预览 safe/unsafe/ignored，冲突时禁止确认；确认后恢复/删除文件，轮状态变为“已回滚”。
14. **子 Agent**：`subagent` 行渲染为只读卡片（类型/状态/摘要/耗时/后台/子会话）；状态栏显示运行与结束数量。
15. **MCP 调用追溯**：能力页按 `mcp__server__tool` 聚合实际调用（次数/成功/失败/最后状态）；注明服务器清单不等于会话可用集合。
16. **上下文与压缩**：状态栏“上下文 N%”打开明细（缓存/组成占比/累计）；`/compact` 生成“已压缩（手动/自动）”标记，显示压缩前后 token 与释放量。
17. **Provider 设置**：设置页只列出用户添加的模板/自定义 Provider；模板创建只填 API Key，名称/URL 在高级区；自定义 Provider 配置协议/URL/Key/模型/思考；已保存 Key 支持更换/清除，模型行折叠，测试连接就地反馈。
18. **跨进程冒烟**：`scripts/e2e-smoke.sh` 启动 mock LLM + 隔离 dcode Server + 本机 Edge，覆盖连接、发送/流式回复、Write 审批、轮次/工具组、Diff 切换、大 diff、命令面板、布局恢复与 500 轮性能基准。
19. **消息呈现**：安全 Markdown（标题/列表/表格/引用/链接）；代码块 banner/复制/折叠；TS/JS/JSON/CSS/HTML/Bash/Python 轻量高亮；复制按钮真正可用。
20. **轮次/工具**：turn 分组与整体折叠；连续 toolCall 收纳为工具组；历史轮默认折叠、当前轮展开；工具卡一行摘要，点击展开参数/结果。
21. **长内容**：>12k 字符或 >200 行折叠为 40 行/4k 预览；轮次 `content-visibility:auto`；500 轮合成基准写入 `artifacts/perf/long-session.json`。
22. **Diff**：统一/并排切换；并排按变更段配对；>1500 行/200KB 默认只渲染 600 行，显式展开。
23. **审批**：风险等级/影响范围；A 允许一次、Shift+A 总是、D 拒绝；默认焦点落在安全项；modal/输入框不劫持。
24. **导航/布局**：Ctrl+K 命令面板（会话/视图/主题/搜索/帮助）；? 快捷键帮助；侧栏/视图/上下文面板 localStorage 恢复；≤900 侧栏抽屉。

## 4. 证据位置

- 截图：`artifacts/ux-baseline/`（gitignore）
  - `dcode-ui-shell.png`、`dcode-ui-connected.png`、`dcode-ui-tool-card.png`、`dcode-ui-diff.png`、`dcode-ui-standalone.png`、`dcode-ui-dark.png`
- 事件流：`artifacts/spikes/s1-connect.log`
- 真实模型：`artifacts/real-model/p2-0-deepseek.log`、`p2-0-deepseek-approval.log`、`ui-observation.txt`
- MCP 视图：`artifacts/real-model/p2-5-mcp-view.txt`
- 会话管理：`artifacts/real-model/p2-2-session-management.txt`
- 能力页：`artifacts/real-model/p2-6-capabilities.txt`
- 检查点回滚：`artifacts/real-model/p2-7-rewind.txt`
- 子 Agent：`artifacts/real-model/p2-8-subagent.txt`
- MCP 工具追溯：`artifacts/real-model/p2-5-mcp-tools.txt`
- 上下文与压缩：`artifacts/real-model/p2-3-context.txt`
- Provider 设置：`artifacts/real-model/p2-1-provider-ui.txt`
- 跨进程冒烟：`artifacts/e2e/phase2-smoke.txt`、`phase2-smoke.log`、`phase2-smoke.png`
- 桌面端：`artifacts/p9/`、`workbench/.work/zcode/apps/dcode-desktop/release/`（gitignored）
- 研究：`docs/research/`
- 计划：`plans/`
- 经验：`experience/log.md`

## 5. 已知限制

1. **模型**：DeepSeek 官方 API 已实机验证；其他 Provider、自定义端点、限流/错误分支未验证。
2. **Provider UI 边界**：内置模板可完全在 UI 配置；任意自建模型清单仍走 `provider_config.json`。
3. **测试**：84 个文件 / 623 个 Vitest 单元测试；`e2e-smoke.sh` 覆盖功能/审批/分组/Diff/命令面板/布局/500 轮性能；`e2e-ux.sh` 覆盖工作区树/当前会话归档/设置导航/右键菜单/窄屏/输入焦点/上下文浮层/模型与档位/模式/计划折叠/状态栏/关于/斜杠面板/IME/输入框高度/Provider 卡片/回到底部/对话内容列几何，以及披露关闭逐帧与浮层锚点；`e2e-provider.sh` 覆盖模板/自定义 Provider、模型编辑、Key 更换/清除与测试连接；`e2e-resilience.sh` 覆盖崩溃兜底/断线重连/会话恢复；`e2e-visual.sh` 覆盖 96 张视觉基线（像素比较 + ±2 AA 容差）；`test-desktop.sh` 覆盖工程契约/staging/生命周期/win-unpacked/portable/workspace 双启动/元数据隔离。
4. **MCP 清单**：核心未暴露完整工具清单，能力页只展示实际发生过的调用。
5. **多会话**：重命名/归档/搜索已有；无批量操作、置顶、导出/导入。
6. **数据**：会话恢复依赖 ZCode 数据目录；已有脚本级备份/恢复（含 Key，归档 gitignored），无 UI 导出/导入；空会话在 Server 重启后可能不可恢复（有历史消息的会话已验证）。
7. **Windows**：源码运行需绕过 cmake/VS；依赖安装包 runtime host。
8. **性能**：采用折叠 + `content-visibility`，未引入虚拟滚动；500 轮基准通过，但超大展开消息仍是显式高成本操作。
9. **视觉基线**：96 张（24 目标 × 明暗 × 1280/768）；manifest 存像素 SHA-256，比较允许 ±2 通道差 / ≤0.1% 像素；跨机器/字体环境需重新生成；不覆盖真实 Provider/MCP 动态页面。
10. **移动/快捷**：≤900 抽屉与 ≤640 顶栏收窄；无触控手势；`Shift+A`/`D` 仅单测，未在 smoke 中触发持久授权。
11. **重连**：指数退避 500ms→8s、最多 8 次；超过后需手工刷新。空会话不可恢复（EXP-0040）。
12. **升级**：无网络演练复用当前 lockfile；实网升级需联网重新解析 UI 依赖。2026-12-03 上游 HEAD 与锁定一致，实网升级为 no-op。
13. **输入/浮层**：模型列表无搜索；上下文分组 token 为按字符占比的近似值；DSH 的 Agent Team 开关无 ZCode 协议能力，未实现。
14. **桌面端**：仅 Windows x64 验证；未做代码签名，exe 图标/版本元数据未写入；无自动更新；0.18.1 portable 约 201.6 MiB，官方能力资产随包后体积增加；单实例、单 Server；默认工作区为 `%APPDATA%\dcode\workspace`。
15. **桌面 Electron 版本**：已统一固定 44.7.0；打包配置与 lifecycle 测试从桌面 app 的依赖解析，不再混用根目录 44.7.0 与 app 45.6.0。
16. **Phase 12 Provider 交互**：账户/内置 Provider 仅从设置页隐藏；模型拖拽排序仍未实现；模板 Provider 协议只读；Key 仍写入 gitignored `provider_config.json`。Phase 22 已增加 MiniMax 套餐模型目录，但其他厂商尚未扩展。
17. **Phase 13 升级兼容**：旧随机端口 origin 中的 workspace 无法自动发现，首次升级可能需重新添加一次；不迁移、不删除 ZCode 历史会话/用量。portable 为消除 7z 双写而改用 ZIP 展开，体积较 0.12.0 增加约 59.3 MiB。
18. **Phase 13 HOME 边界**：桌面使用专属 HOME 以隔离只认家目录的 MCP/skills/commands/plugin；仅 `.ssh`、`.gnupg`、`.aws`、`.kube`、`.docker`、`.gitconfig` 与 shell rc 等白名单被链接/复制。官方能力资产已随包提供，但未列入白名单的用户级工具配置仍不会自动可见。

## 6. 建议的下一步（按优先级）

1. **G4 时间门控**：连续 dogfooding 至 2026-12-17，随后 G4 收口（打 `phase-4-done`；`v0.9.0` 已补打）。
2. **持续回归**：每次改动后跑 UI 单测、`bash scripts/e2e-smoke.sh`、`bash scripts/e2e-visual.sh`；桌面改动追加 `bash scripts/test-desktop.sh`。
3. **可选打磨（未承诺）**：模型列表搜索、CSS 整合、上下文精确分组 token、移动端手势、真实其他 Provider 验证、桌面签名/自动更新。
4. **桌面工程优化收口**：`chore/desktop-engineering-optimization` 已实现、回归、独立验收并合并 `main`。
5. **Phase 13 收口**：已完成最终构建、独立验收、合并 `main` 与 `v0.13.0` tag；继续 G4 dogfooding。

## 7. 验收方式

```bash
bash scripts/start-dcode.sh
# 浏览器打开 http://127.0.0.1:3030
```

建议验收路径：

1. 左侧会话列表 → 切换历史会话。
2. 新建会话 → 输入消息 → 观察流式回复与用量。
3. 触发工具（需 mock/真实模型）→ 查看工具卡。
4. 触发审批 → Allow once → 查看 diff。
5. 刷新页面 → 会话恢复。
6. 切换暗色主题。

## 8. 可追溯性检查（Phase 2 收口，2026-12-02）

| 检查项 | 结果 |
| --- | --- |
| `main` 工作区 | 干净，无未提交改动 |
| 阶段 tag | `phase-0.1-init`、`adr-001-accepted`、`phase-0-done`、`phase-1-done`、`mvp-0.2`、`p2-start`（均为 annotated tag；本次验证后追加 `p2-real-model`） |
| 参考源码完整性 | `bash scripts/verify-references.sh` 通过 |
| 单元测试 | `pnpm --filter @dcode/ui test`：11 文件 / 51 测试通过 |
| 跨进程冒烟 | `bash scripts/e2e-smoke.sh`：EXIT 0 |
| 文档阶段一致性 | `AGENTS.md`、`plans/roadmap.md`、`progress/status.md` 已同步到 Phase 2 |
| Phase 2 计划 | `plans/phase-2-capabilities.md`（逐项状态 + 验证 + Gate 清单） |
| 真实 Provider 配置 | `docs/research/provider-config-verification.md`（配置层 + 实机证据） |
| 真实模型验证 | `artifacts/real-model/`（读取、写入+审批、UI 观察） |
| MCP 状态视图 | `artifacts/real-model/p2-5-mcp-view.txt` |
| 会话管理 | `artifacts/real-model/p2-2-session-management.txt` |
| 能力页 | `artifacts/real-model/p2-6-capabilities.txt` |
| 检查点回滚 | `artifacts/real-model/p2-7-rewind.txt` |
| 子 Agent | `artifacts/real-model/p2-8-subagent.txt` |
| MCP 工具追溯 | `artifacts/real-model/p2-5-mcp-tools.txt` |
| 上下文与压缩 | `artifacts/real-model/p2-3-context.txt` |
| Provider 设置 | `artifacts/real-model/p2-1-provider-ui.txt` |
| 跨进程冒烟 | `artifacts/e2e/phase2-smoke.txt` |

说明：`mvp-0.2` tag 打在能力增量合并点；其后的文档补充提交不改变功能基线。

## 9. Phase 3 收口验收（2026-12-02）

### 9.1 结论

- G3 ✅ 通过；分支 `phase/3-polish` 已合并 `main`；tag `phase-3-done`。
- 17 个增量全部完成：设计 token/外壳、Markdown/代码块/高亮、轮次/工具组、工具卡、长会话性能、Diff/大 diff、审批、面板、命令面板、布局记忆、视觉基线、Gate 收口。
- ZCode Agent 核心零修改；所有改动在 `workbench/` 与 `scripts/`。

### 9.2 回归结果

| 项 | 结果 |
| --- | --- |
| 单元/渲染测试 | `pnpm --filter @dcode/ui test`：**26 文件 / 165 测试通过** |
| 构建 | `bash scripts/build-dcode-ui.sh`：成功；JS gzip 201.6KB、CSS gzip 8.3KB |
| 功能 E2E | `bash scripts/e2e-smoke.sh`：**EXIT 0**；Write 审批、工具组、Diff、大 diff、命令面板、布局恢复、500 轮基准 |
| 长会话基准 | 500 轮：load 275ms、19,919 DOM 节点、滚动 60fps、50 条长消息折叠 |
| 视觉基线 | `bash scripts/e2e-visual.sh`：24 张零差异（连续两次） |
| 参考源码 | `bash scripts/verify-references.sh`：通过 |
| 工作区 | 干净；`main` 包含 Phase 3 全部提交 |

### 9.3 Gate G3 清单（对应 `plans/phase-3-polish.md`）

- [x] 助手消息 Markdown 正确渲染；代码块有语言标签与复制；未知语言可读。
- [x] 恶意 HTML/链接不执行、不可点击为危险协议（解析/渲染测试 + 代码内 HTML 转义）。
- [x] 长会话（500 轮基准）可滚动、可搜索、无明显卡顿（60fps）。
- [x] 每轮消息可折叠；工具噪音默认收纳；错误态默认可见。
- [x] Diff 统一/并排可切换；大 diff 有保护。
- [x] 审批可全键盘完成，风险说明清晰，输入框内不劫持按键。
- [x] 主题、侧栏、面板状态刷新后保留；≤900px 可用。
- [x] `Ctrl+K` 命令面板与 `?` 帮助可用。
- [x] 视觉基线连续两次零差异；light/dark 对比度检查通过。
- [x] 单测/构建/e2e 冒烟全绿；`scripts/verify-references.sh` 通过。
- [x] 文档、状态、经验更新；合并 `main`；tag `phase-3-done`。

### 9.4 Phase 3 证据索引

- 计划/逐项状态：`plans/phase-3-polish.md`
- 视觉基线说明：`docs/visual-baseline.md`；清单：`docs/visual-baseline.json`
- 分项证据（gitignored）：`artifacts/real-model/p3-*.txt`
- 功能/元素截图：`artifacts/e2e/`（approval、tool-group、diff、panels、palette、shortcuts、narrow-drawer）
- 性能：`artifacts/perf/long-session.json`、`long-session.png`、`long-session-fold.png`
- 视觉基线图：`artifacts/visual/baseline/`（24 张，gitignored）
- Git：`git log --oneline phase/3-polish`；tag `phase-3-done`。

## 10. Phase 5 交付（2026-12-03）

- **范围**：侧边栏工作区树（添加/切换/重命名/移除/持久化）、当前会话归档与自动切换、归档过滤/恢复、会话状态点；设置独立页面 + 二级导航（模型/关于/诊断）、Provider 搜索/展开/添加面板、诊断事件预览；SVG 图标、52px 顶栏、880px 输入区、统一边框/圆角/阴影；右键菜单、确认、toast、Ctrl+B/Ctrl+,、命令面板工作区命令。
- **回归**：205 单测；构建；`e2e-smoke.sh` PASS；新增 `e2e-ux.sh` PASS；`e2e-resilience.sh` PASS；视觉 24 张零差异；`test-startup.sh` 5 组、`test-data-tools.sh` 5 组、核心边界、`doctor --deep` 全通过（10/10）。
- **证据**：`artifacts/p5/`（审计/侧栏/设置/对话/右键/`ux-e2e/`）、`artifacts/p5/final-regression-2026-12-03.txt`、`docs/visual-baseline.json`。
- **限制**：同一时刻只保持一个活动工作区的会话订阅；空白新会话未落 task index 时不会出现在已归档列表；右键菜单无子菜单/多选；视觉基线仍与机器/字体相关。
- **不能宣称**：G4 时间门控未满足（dogfooding 至 2026-12-17）。
- **后续**：Phase 5 已打 `p5-done`，并随 Phase 4–7 整合进 `main`（`phase-4-rc`，2026-12-03）。

## 11. Phase 6 交付（2026-12-03）

- **范围**：添加工作区目录选择器（面包屑、路径编辑、主目录/当前工作区/最近工作区、隐藏开关、键盘、加载/错误/空态、500 显示上限）；用户气泡/输入聚焦/模型选择/发送与主按钮中性化；24px icon-only 与焦点几何；侧栏/设置/顶栏/菜单/toast 细节巡检；内容列统一 880px；移除 composer 死附件按钮。
- **架构**：复用现有 `projectService.readDirectory` + `systemService.info`，不新增 Server API、不改核心；手动输入保留；ADR-004。目录探测证据 `artifacts/p6/p6-0-dir-probe.txt`。
- **回归**：223 单测；构建；`e2e-smoke.sh` PASS；`e2e-ux.sh` PASS（含目录选择、气泡中性、焦点几何）；`e2e-resilience.sh` PASS；视觉 24 张更新后连续两次零差异；启动 5 组、数据 5 组、核心边界、`doctor --deep` 全通过（10/10）。
- **证据**：`artifacts/p6/`（审计/目录探测/选择器/表面/焦点/最终回归）、`docs/visual-baseline.json`、`docs/phase-6-gate.md`、`docs/uiux-optimization-log.md`。
- **限制**：无盘符枚举、新建文件夹、服务端截断/取消；大目录/网络盘仍可能慢；符号链接按逻辑路径保存；CSS 覆盖链仍有历史重复规则（UX-027）。
- **收口**：Phase 6 已打 `p6-done`，并随 Phase 4–7 整合进 `main`（`phase-4-rc`，2026-12-03）。
- **不能宣称**：G4 时间门控未满足（dogfooding 至 2026-12-17）。

## 12. Phase 7 交付（2026-12-03）

- **范围**：输入区去聚焦高亮（聚焦前后 border/shadow 一致）；上下文改为状态栏环形触发器 + 264px 锚定浮层（头部读数、4px 分段条、三行图例、缓存/累计、阈值提示）；模型改为“模型 + 档位 + chevron”触发器 + 两级菜单（模型/推理等级下钻、勾选、键盘/外部关闭、失败内联提示）；关于页 0.7.0 + 产品阶段；视觉基线扩到 32 张并改为像素比较 + AA 容差。
- **修复**：`switchModelConfig` 信封缺少 `baseRevision` 导致 `proto.invalidPayload`；模型切换传空 `thought` 由核心选目标默认档位，档位切换传显式值。
- **架构**：复用现有 v4 协议；不新增 Server API、不改核心；未实现 DSH 的 Agent Team 开关（协议无能力）。
- **回归**：236 单测；构建；`e2e-smoke.sh` PASS；`e2e-ux.sh` PASS（输入焦点/上下文/模型与档位/关于）；`e2e-resilience.sh` PASS；视觉 32 张通过；启动 5 组、数据 5 组、核心边界、`doctor --deep` 全通过（10/10）。
- **证据**：`artifacts/p7/final-regression-2026-12-03.txt`、`docs/phase-7-gate.md`、`docs/uiux-optimization-log.md`、`docs/visual-baseline.json`。
- **限制**：模型列表无搜索；上下文分组 token 为近似；旧 CSS 规则未清理；视觉容差与机器/字体相关。
- **收口**：Phase 7 已打 `p7-done`，并随 Phase 4–7 整合进 `main`（`phase-4-rc`，2026-12-03）。
- **不能宣称**：G4 时间门控未满足（dogfooding 至 2026-12-17）。

## 13. Phase 4–7 整合（2026-12-03）

- `main` 从 `phase-3-done`（`5fd5b5f`）快进至 `5632273`，包含 Phase 4–7 共 44 个提交。
- 新增 annotated tag `phase-4-rc`；`p7-start`/`p7-done` 改为 annotated；删除 8 个已合并阶段分支，仅保留 `main`。
- G4 时间门控不变：2026-12-17 全量回归通过后，在 `main` 上打 `phase-4-done`（`v0.9.0` 已于 2026-12-04 补打）。
- 远程：尚未配置；建议尽快添加私有 remote 并推送 `main` + tags。

## 14. Phase 8 交付（2026-12-03）

- **范围**：四档模式选择器（计划 / 变更前确认 / 自主 / 完全访问；完全访问需勾选风险确认；按工作区持久化并在新会话继承）；计划面板默认收起（摘要 + 展开）；DSH 四段式状态栏（轮步·速度、累计·缓存命中、最近一轮、上下文环，含明细浮层）；关于 0.8.0。
- **回归**：258 单测；smoke/UX E2E/resilience PASS；视觉 48 张零差异；启动/数据/核心边界/doctor 全绿；最终回归 **10/10 PASS**。
- **证据**：`artifacts/p8/`、`docs/phase-8-gate.md`、`docs/visual-baseline.json`。
- **限制**：模式是会话级 `switchCollaborationMode`，不是“只改下一次提交”的草稿模型；tok/s 只在核心提供 `modelDurationMs` 时显示，不是 decode 速度。
- **收口**：tag `p8-done` / `phase-8-done`。

## 15. Phase 9 交付（2026-12-03）

- **范围**：Electron 壳（单实例/窗口状态/菜单/托盘/外链拦截/崩溃提示/`--smoke`/`--auto-quit-ms`）；Server 生命周期（空闲端口/便携 Node 启动/Bearer 健康检查/`taskkill /T /F` 清理）；原生目录选择桥；自包含 staging（便携 Node 24.23 + Server dist + 44 个外部依赖 + runtime host + UI + manifest）；Windows `win-unpacked` / zip / NSIS / portable。
- **回归**：258 单测；smoke/UX E2E/resilience/视觉 48 张 PASS；桌面四项（staging 隔离/生命周期/win-unpacked/portable）PASS；启动/数据/核心边界/doctor 全绿；最终回归 **11/11 PASS**。
- **产物**：`win-unpacked/dcode.exe`、`dcode-0.9.0-win-x64.zip`（199MB）、`dcode-0.9.0-win-x64.exe`（NSIS 154MB）、`dcode-0.9.0-portable.exe`（138MB）。
- **证据**：`artifacts/p9/`、`docs/phase-9-gate.md`、`docs/desktop-runbook.md`、`workbench/apps/dcode-desktop`。
- **限制**：未签名、未写 exe 图标/版本元数据；无自动更新；仅 Windows x64；包体较大；单实例/单 Server；默认工作区 `userData/workspace`。
- **收口**：tag `p9-done` / `phase-9-done` / `v0.9.0`。

## 16. 2026-12-04 收口复核

- **代码状态**：`main` @ `572f7ed`，工作区仅有本次文档修订；ZCode 核心零修改。
- **现场回归**：38 文件 / **258 单测**；`e2e-smoke` PASS；`e2e-ux` PASS；视觉 **48 张** PASS；桌面四项 **4/4 PASS**；`test-startup` 5 组 PASS；`test-data-tools` 5 组 PASS；`e2e-resilience` PASS；核心边界 PASS；`doctor --deep` PASS（复核时 19 OK / 1 WARN / 0 FAIL，WARN=文档修订未提交；提交并重建 UI 后 **20 OK / 0 WARN / 0 FAIL**）。
- **产物确认**：`win-unpacked/dcode.exe`、`dcode-0.9.0-win-x64.zip`、`dcode-0.9.0-win-x64.exe`、`dcode-0.9.0-portable.exe` 均在；桌面烟测 `app=0.9.0 / ui=0.9.0 / connected=true`。
- **产物修复**：复核发现 zip 半成品（34MB，中央目录缺失）；已用 `build-desktop.sh zip` 重建为 199MB，`unzip -t` 通过，win-unpacked 烟测 PASS。
- **文档口径修订**：Gate 状态去“草稿”；测试/视觉计数统一为 258/48；G4 版本 tag 统一为 `v0.9.0`；工作台 README 重写；运行手册补桌面命令；计划中的 `v0.7.0` 残留清理；dogfooding 记录 DF-021；新增 EXP-0055。
- **版本追溯**：补打 annotated tag `v0.9.0`（指向 Phase 9 合并提交 `572f7ed`）。
- **仍待时间门控**：G4 最早 2026-12-17；不提前宣称通过。

## 17. Phase 10 交付（2026-12-04）

- **范围**：输入区 `/` 命令面板（命令/技能/智能体，键盘/IME/插入）；Provider 常用模板（Kimi/MiniMax/GLM/DeepSeek，套餐 vs API 直连，access 类型继承）；启动连接降噪（异常才显示、connected 后台加载）；人体工学（IME 安全 Enter、输入框 1–8 行、会话跟随底部 + 回到底部）。
- **回归**：**43 文件 / 300 单测**；`e2e-smoke` PASS；`e2e-ux` PASS（含斜杠面板/IME/输入框/Provider 卡片/回到底部）；`e2e-resilience` PASS；视觉 **52 张** PASS；桌面四项 **4/4 PASS**（0.10.0）；`test-startup` 5 组、`test-data-tools` 5 组、核心边界 PASS；`doctor --deep` 19 OK / 1 WARN（未提交）。
- **产物**：`dcode-0.10.0-win-x64.zip`（199MB）、`dcode-0.10.0-win-x64.exe`（NSIS 154MB）、`dcode-0.10.0-portable.exe`（138MB）。
- **证据**：`artifacts/p5/ux-e2e/`、`artifacts/visual/`、`docs/phase-10-gate.md`、`plans/phase-10-ergonomics.md`、`docs/research/uiux-ergonomics-2026-12.md`。
- **限制**：`@` 文件/会话补全未实现；命令目录不逐会话刷新；Provider 无连通性测试入口；斜杠面板与 Ctrl+K 命令面板仍是两套。
- **收口**：已合并 `main`；tag `p10-done` / `phase-10-done` / `v0.10.0`。

## 18. Phase 11 交付（2026-12-04）

- **范围**：无 Provider 首启解耦（`bootstrapSession` / `ensureSession` / 无会话 CTA）；自定义 Provider（协议、Base URL、可空 Key、模型列表、思考开关/等级/映射、上下文/输出）；Provider 编辑（名称/协议/URL/Key、模型增删启停、测试连接、删除）；桌面 `nativeTheme` 同步 + `theme.json` 持久化 + preload 首帧/重载注入。
- **回归**：**46 文件 / 331 单测**；`e2e-provider` PASS（空数据首连 1.4s、34 模板、自定义端点对话、测试连接成功/失败、模型编辑/增删）；`e2e-smoke`/`e2e-ux`（连续两次）/`e2e-resilience` PASS；视觉 **52 张** PASS；桌面四项 **4/4 PASS**（dark 持久化 + empty-profile connected）；`test-startup` 5 组、`test-data-tools` 5 组、核心边界 PASS；`doctor --deep` 20 OK / 0 WARN / 0 FAIL（合并后重建 UI 复核）。
- **产物**：`dcode-0.11.0-win-x64.zip`（199MB）、`dcode-0.11.0-win-x64.exe`（NSIS 154MB）、`dcode-0.11.0-portable.exe`（138MB）、`win-unpacked/dcode.exe`。
- **证据**：`artifacts/p11/provider-e2e/`、`artifacts/visual/`、`docs/phase-11-gate.md`、`docs/research/provider-config-2026-12.md`、`progress/handoff-phase-11.md`。
- **额外修复**：Provider 复选框被全局 input 规则拉伸；长会话 `content-visibility` 估算导致“回到底部”差约 420px；E2E 状态栏/滚动采样竞态。
- **限制**：空 Key 仅能保存草稿、Provider 不可执行；无模型自动发现/显示名/拖拽排序；特殊网关需自定义思考映射；未新增 `provider-custom` 视觉目标（由 `e2e-provider` 覆盖）。
- **收口**：已合并 `main`；tag `p11-done` / `phase-11-done` / `v0.11.0`。

## 19. Phase 18 交付（2026-12-10）

- **范围**：对话内容列从实际生效的 `880px` 扩大到 `1440px`；移除助手正文/Markdown 的 `72ch`、工具组/工具卡的 `820px`、思考过程的 `76ch` 二级上限；输入区与状态栏改为共用同一 token，保留用户气泡 72% 右对齐、24px 最小边距与单一滚动所有者。
- **根因证据**：旧实现 UX 断言实测 1280px 内容列 `880px`，助手正文仅 `543.375px`；视觉基线中代码块约 `542px`、工具组约 `820px`，右侧留白来自多层宽度限制叠加。
- **回归**：UI **55 文件 / 391 单测**；UI 构建与 `version.json`；smoke 500 轮 `load=235ms nodes=21590 fps=60`；UX 1280px 内容列 `956px`、1600px `1276px`，正文/Markdown/思考/输入区均占满并对齐，768px 无横向溢出；视觉 64 张更新后普通运行通过；类型检查、Lint（0 error / 549 既有 warning）、架构检查与核心边界通过；独立验收 `passed=true`。
- **证据**：[调研](research/conversation-width-ux-2026-12-10.md)、[计划](../plans/phase-18-conversation-width.md)、[Gate](phase-18-gate.md)、`artifacts/phase18/before/`、`artifacts/visual/baseline/`、`artifacts/p5/ux-e2e/e2e-ux.log`。
- **边界**：未修改 ZCode 核心、协议、桌面壳或 references；Phase 18 当时产品版本保持 `0.13.0`，后续 `v0.14.0` 发布包含本修复。短会话底部空白保持顶部对齐，不改为底对齐。

## 20. v0.14.0 发布（2026-12-10）

- **提交**：`2675281` 会话快照/MCP fallback、`e90a2fb` 桌面包能力资产与根目录发布、`daad331` Phase 18 对话宽度；合并提交 `cdbe254`。
- **版本**：UI 与桌面 package 均为 `0.14.0`，产品阶段为 `Phase 18 · 对话内容宽度与留白`。
- **产物**：根目录 `release/` 发布 ZIP（约 197.5 MiB）、NSIS（约 155.5 MiB）、portable（约 201.5 MiB）、win-unpacked 与 SHA-256 清单。
- **验证**：UI 55 文件 / 391 单测、构建、smoke 500 轮 60fps、UX、视觉 64、类型检查、Lint（0 error / 549 既有 warning）、架构、核心边界均通过；桌面 7/7，win-unpacked 与 portable 均为 `app=0.14.0 ui=0.14.0`、plugins=11、skills=9、commands=1、mcp=6。
- **启动**：win-unpacked `total=3047ms`；portable `extraction=10848ms total=3736ms`，均 `connected=true`。

## 21. v0.15.0 发布（2026-12-10）

- **提交**：`643531b` Phase 19 状态栏、`755a0dc` V4 窗口计数修正与版本升级；合并提交 `0b4f3a9`。
- **版本**：UI 与桌面 package 均为 `0.15.0`，产品阶段为 `Phase 19 · 状态栏信息与运行态`；annotated tag `phase-19-done` / `v0.15.0` 指向 `0b4f3a9`，既有 `v0.14.0` 保持指向 `e86589a`。
- **产物**：根目录 `release/` 发布 ZIP（207,127,424 bytes）、NSIS（163,071,270 bytes）、portable（211,324,115 bytes）、win-unpacked 与 SHA-256 清单。
- **构建追溯**：`version.json` 记录 `version=0.15.0`、`gitCommit=0b4f3a9`、`gitDirty=false`；从干净工作区完整重建。
- **验证**：UI 56 文件 / 405 单测、构建、smoke 500 轮 60fps、UX、Provider、视觉 68、类型检查、Lint（0 error / 549 既有 warning）、架构与核心边界通过；桌面 **7/7**，win-unpacked `total=1352ms`、portable `extraction=10381ms total=3471ms`，均 `connected=true`、`workspace-restart=persisted`；发布独立验收 `passed=true`。

## 22. v0.15.1 发布（2026-12-11）

- **版本**：UI 与桌面 package 均为 `0.15.1`，产品阶段为 `Phase 19.1 · 会话归档成员关系修复`；作为 `0.15.0` 的补丁发布，不覆盖既有 `v0.15.0` 标签与历史产物。
- **修复**：普通会话列表与已归档列表按 tasks-index 归档成员关系保持互斥；覆盖归档、刷新、搜索占位行、恢复、工作区切换与重连，并同步客户端私有会话缓存。
- **UI 验证**：57 文件 / 411 单测、production build、UX E2E、smoke（500 轮 `fps=60`）、Provider E2E、韧性 E2E、视觉 68 张、完整 typecheck、Lint（0 error / 549 既有 warning）与核心边界通过。
- **桌面产物**：根目录 `release/` 重建 ZIP（207,127,848 bytes）、NSIS（163,071,740 bytes）、portable（211,324,548 bytes）与 win-unpacked；`release/manifest.json` 记录版本、大小与 SHA-256，已逐项复算通过。旧 `0.15.0` 分发二进制预检备份到 gitignored `artifacts/release-0.15.1/preflight-0.15.0/`。
- **构建追溯**：打包内 `version.json` 为 `version=0.15.1`、`phase=Phase 19.1 · 会话归档成员关系修复`、`gitCommit=63d7e71`、`gitDirty=true`；本轮从包含归档修复与发布版本改动的当前工作区构建，未创建新的提交或 tag。
- **桌面验收**：七项回归 **7/7** 通过；win-unpacked `total=3188ms`、portable `extraction=10701ms total=3509ms`，均 `connected=true`、`workspace-restart=persisted`，能力资产 `plugins=11 skills=9 commands=1 mcp=6`。真实 `release/win-unpacked/dcode.exe` 内完成“发送消息 → 归档 → 刷新 → 恢复”，普通/归档列表始终互斥，关于页显示 `v0.15.1 / Phase 19.1`；证据与截图在 `artifacts/release-0.15.1/`。
- **独立验收**：全新验证者复跑版本、manifest SHA-256、ZIP/win-unpacked 版本、桌面七项、UI 411 单测、typecheck、Lint、核心边界与真实打包归档 E2E，10 条标准全部通过，`passed=true`；结果保存为 `artifacts/release-0.15.1/independent-verification.json`。

## 23. v0.16.0 发布（2026-12-14）

- **版本**：UI 与桌面 package 均为 `0.16.0`，产品阶段为 `Phase 20 · 会话面板、上下文洞察与任务摘要`。
- **提交**：源码、测试与发布准备提交 `e711fa3`；发布证据文档在后续 docs 提交中记录，annotated `phase-20-done` 与 `v0.16.0` 指向最终发布提交。
- **产物**：根目录 `release/` 发布 ZIP（207,143,049 bytes）、NSIS（163,084,335 bytes）、portable（211,340,315 bytes）与 win-unpacked；`release/manifest.json` 记录版本、大小与 SHA-256。
- **构建追溯**：打包内 `version.json` 为 `version=0.16.0`、`phase=Phase 20 · 会话面板、上下文洞察与任务摘要`、`gitCommit=e711fa3`、`gitDirty=false`，从干净源码工作区构建。
- **UI 验证**：63 文件 / 453 单测、production build、UX、smoke 500 轮 60fps、视觉 80 张、typecheck、Lint 0 error、参考完整性与核心边界通过。
- **桌面验证**：七项回归 **7/7**；win-unpacked `total=2900ms`，portable `extraction=9988ms total=3439ms`，均 `connected=true`、`workspace-restart=persisted`，能力资产 `plugins=11 skills=9 commands=1 mcp=6`。
- **打包成品 E2E**：直接运行 `release/win-unpacked/dcode.exe`，发送消息后打开洞察浮层、进入上下文时间线并固定请求详情；关于页显示 `v0.16.0 / Phase 20`。结果与截图在 `artifacts/release-0.16.0/`。
- **回归稳定性**：修复打包烟测在 `DCODE_SMOKE_OK` 后偶发退出滞留导致的 120 秒超时；保留全部结果断言，正常退出由 lifecycle 用例覆盖，最终版桌面七项回归通过。

## 24. v0.17.0 发布（2026-12-17）

- **版本**：UI 与桌面 package 均为 `0.17.0`，产品阶段为 `Phase 22 · MiniMax 套餐新模型适配`。
- **提交与 tag**：源码提交 `dedc340`，合并提交 `c97b561`；annotated `phase-22-done` / `v0.17.0` 均指向 `c97b561`。
- **范围**：Phase 21 实时 Token 速率、Phase 21.1 阻塞交互与授权选择、Phase 21.2 详情布局优化、Phase 22 MiniMax 套餐模型目录。
- **产物**：根目录 `release/` 发布 ZIP（207,150,470 bytes）、NSIS（163,090,304 bytes）、portable（211,348,029 bytes）、win-unpacked、README 与 SHA-256 清单；旧 `0.16.0` 已备份到 `artifacts/release-0.17.0/preflight-0.16.0/`。
- **构建追溯**：打包内 `version.json` 为 `version=0.17.0`、`gitCommit=c97b561`、`gitBranch=main`、`gitDirty=false`，从干净源码工作区构建。
- **UI 验证**：67 文件 / 489 单测、production build、typecheck、Lint 0 error、smoke 500 轮 60fps、Provider/UX E2E、视觉 80 张与核心边界 19,356 文件零意外差异通过。
- **桌面验证**：七项回归 **7/7**；win-unpacked `total=1630ms`、portable `extraction=10097ms total=3989ms`，均 `connected=true`、`workspace-restart=persisted`。
- **打包成品**：完全访问 + Plan → ExitPlanMode → 批准 → 继续闭环通过；桌面/390px 审批按钮 `hit=true`，实时 Token 浮层“请求模型”1 行、“统计口径”2 行，无横向溢出。
- **独立验收**：全新验证者复跑 12 项发布验收命令，`passed=true`；完整说明见 [release-0.17.0.md](release-0.17.0.md)，证据 `artifacts/release-0.17.0/independent-verification.json`。

## 25. v0.18.0 UI 视觉与交互现代化预览包（2026-12-21）

- **版本**：UI 与桌面 package 均为 `0.18.0`，产品阶段为 `Phase 24 · UI 视觉与交互现代化`；分支 `phase/24-ui-modernization`，源码提交 `2da3329`，未创建 tag。
- **范围**：冷调石墨灰表面、薄荷绿/蓝紫语义色、滑动页签、输入焦点上浮、侧栏/移动遮罩过渡、工具/思考披露动画、工具成功脉冲、复制与回到底部反馈、reduced motion。
- **源码验证**：70 文件 / 535 单测、类型检查、生产构建、smoke 60fps、UX、视觉 96、Lint 0 error、架构与核心边界通过。
- **桌面验证**：七项回归 7/7；win-unpacked `total=3035ms`、portable `extraction=9479ms total=3378ms`，均 connected 与 workspace 持久化通过；打包成品计划审批与实时 Token 浮层验收通过。
- **产物**：根目录 `release/` 发布 ZIP、NSIS、portable、win-unpacked 与 manifest；旧 `0.17.0` 已备份到 `artifacts/release-0.18.0/preflight-0.17.0/`。完整哈希与说明见 [release-0.18.0.md](release-0.18.0.md)。

## 26. v0.18.1 披露与浮层交互修复（2026-12-21，正式发布）

- **版本**：UI 与桌面 package 均为 `0.18.1`，产品阶段为 `Phase 24.1 · 披露与浮层交互修复`；分支 `phase/24-ui-modernization` → `main`，代码提交 `f60088d`，合并提交 `bc84c2b`，annotated tag `phase-24-done` / `v0.18.1` 指向合并提交。
- **范围**：修复工具组、工具卡与思考关闭时的整块回闪；统一模型/模式菜单、确认框、侧栏右键菜单和工作区对话框的 portal 定位，并补浮层动画锚点跟踪。
- **源码验证**：70 文件 / 536 单测、类型检查、生产构建、UX 逐帧、视觉 96、Lint 0 error、架构与核心边界通过；分支 smoke 60fps，main 正式发布复跑 PASS（`load=695ms fps=52.7`，当前环境）。
- **桌面验证**：七项回归 7/7；win-unpacked `total=2450ms`、portable `extraction=18325ms total=4412ms`，均 connected 与 workspace 持久化通过；打包成品计划审批、浮层几何与披露逐帧验收通过。
- **产物**：根目录 `release/` 的 `0.18.1` ZIP、NSIS、portable、win-unpacked 与 manifest 由合并后的 `main` 重建；旧 `0.18.0` 备份到 `artifacts/release-0.18.1/preflight-0.18.0/`。完整哈希与说明见 [release-0.18.1.md](release-0.18.1.md)。
- **仓库与清理**：发布分支已以 `--no-ff` 合并 [main](https://github.com/cp990207/dcode/tree/main)，annotated tag `phase-24-done` / `v0.18.1` 指向合并提交；[GitHub Release](https://github.com/cp990207/dcode/releases/tag/v0.18.1) 已上传三个分发包，远端 digest 与本地 SHA-256 一致。发布回归修复提交 `19dbcc8` 已推送 `main`；清理 20 个可再生产物目标、约 8.3 GiB，保留正式成品、回滚备份与验收证据。
