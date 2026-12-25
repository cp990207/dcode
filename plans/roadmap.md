# 路线图（Roadmap）

> 状态：v0.40（2026-12-24）— Phase 0/1/2/3 已通过 Gate；Phase 4 工程完成、待最终收口；Phase 5/6/7/8/9/10/11/12/13/14/15/16/17 已收口；Phase 18 对话内容宽度修复已收口；Phase 19 状态栏信息与运行态已发布 `0.15.0`；会话归档成员关系修复随 `0.15.1` 发布；Phase 20 会话面板、上下文洞察与任务摘要已发布 `0.16.0`；Phase 21 实时 Token 速率、Phase 21.1 阻塞交互、Phase 21.2 详情布局与 Phase 22 MiniMax 套餐新模型适配已合入 `0.17.0`；Phase 23 工具运行态、Phase 24 UI 视觉与交互现代化与 Phase 24.1 披露/浮层修复已发布 `0.18.1`；Phase 25 安全工具并发与 Phase 26 三栏 UI 改版已随 `0.19.0` 发布；Phase 27 对话与模型自主网页搜索已随 `0.20.0` 发布并合并 `main`（用户真实 Key 实测确认功能正常；未单独出具独立验收报告）
> 架构方向：**ZCode Agent 核心 + DSH 风格 UI**（[ADR-001](../docs/adr/ADR-001-integration-architecture.md)）
> 分步执行与验证：[主执行计划](master-execution-plan.md)
> Phase 2 详细计划：[phase-2-capabilities.md](phase-2-capabilities.md)
> Phase 3 详细计划：[phase-3-polish.md](phase-3-polish.md)
> Phase 4 详细计划：[phase-4-stability.md](phase-4-stability.md)
> Phase 5 详细计划：[phase-5-uiux.md](phase-5-uiux.md)
> Phase 6 详细计划：[phase-6-polish.md](phase-6-polish.md)
> Phase 7 详细计划：[phase-7-composer.md](phase-7-composer.md)
> Phase 8 详细计划：[phase-8-composer-modes.md](phase-8-composer-modes.md)
> Phase 9 详细计划：[phase-9-desktop.md](phase-9-desktop.md)
> Phase 10 详细计划：[phase-10-ergonomics.md](phase-10-ergonomics.md)
> Phase 11 详细计划：[phase-11-provider-config.md](phase-11-provider-config.md)
> Phase 12 详细计划：[phase-12-provider-ux.md](phase-12-provider-ux.md)
> Phase 13 详细计划：[desktop-startup-workspace-isolation.md](desktop-startup-workspace-isolation.md)；决策：[ADR-006](../docs/adr/ADR-006-desktop-startup-storage-isolation.md)
> Phase 14 详细计划：[phase-14-tool-timeline.md](phase-14-tool-timeline.md)；调研：[tool-timeline-ux-2026-12-07.md](../docs/research/tool-timeline-ux-2026-12-07.md)
> Phase 15 详细计划：[phase-15-reasoning-stream.md](phase-15-reasoning-stream.md)；调研：[reasoning-stream-ux-2026-12-07.md](../docs/research/reasoning-stream-ux-2026-12-07.md)
> Phase 16 详细计划：[phase-16-desktop-shell-scroll-splash.md](phase-16-desktop-shell-scroll-splash.md)；Phase 17 详细计划：[phase-17-startup-splash-single-surface.md](phase-17-startup-splash-single-surface.md)；Phase 18 详细计划：[phase-18-conversation-width.md](phase-18-conversation-width.md)；调研：[conversation-width-ux-2026-12-10.md](../docs/research/conversation-width-ux-2026-12-10.md)；Phase 19 详细计划：[phase-19-statusbar.md](phase-19-statusbar.md)；调研：[statusbar-observability-2026-12-10.md](../docs/research/statusbar-observability-2026-12-10.md)
> Phase 20 详细计划：[phase-20-session-insights.md](phase-20-session-insights.md)；调研：[session-insights-2026-12-14.md](../docs/research/session-insights-2026-12-14.md)
> Phase 21 详细计划：[phase-21-statusbar-token-rate.md](phase-21-statusbar-token-rate.md)；调研：[statusbar-live-token-rate-2026-12-16.md](../docs/research/statusbar-live-token-rate-2026-12-16.md)
> Phase 21.1 详细计划：[phase-21-1-blocking-interactions.md](phase-21-1-blocking-interactions.md)；调研：[blocking-interactions-2026-12-16.md](../docs/research/blocking-interactions-2026-12-16.md)
> Phase 22 详细计划：[phase-22-minimax-plan-models.md](phase-22-minimax-plan-models.md)；调研：[minimax-plan-model-catalog-2026-12-17.md](../docs/research/minimax-plan-model-catalog-2026-12-17.md)
> Phase 23 详细计划：[phase-23-tool-liveness.md](phase-23-tool-liveness.md)；调研：[tool-liveness-ux-2026-12-18.md](../docs/research/tool-liveness-ux-2026-12-18.md)
> Phase 24 详细计划：[phase-24-ui-modernization.md](phase-24-ui-modernization.md)；调研：[ui-modernization-2026-12-21.md](../docs/research/ui-modernization-2026-12-21.md)
> Phase 25 详细计划：[phase-25-safe-tool-concurrency.md](phase-25-safe-tool-concurrency.md)；调研：[tool-concurrency-2026-12-21.md](../docs/research/tool-concurrency-2026-12-21.md)；决策：[ADR-010](../docs/adr/ADR-010-safe-tool-concurrency.md)
> Phase 28 详细计划：[zcode-4.2.0-upgrade.md](zcode-4.2.0-upgrade.md)；决策：[ADR-015](../docs/adr/ADR-015-zcode-4.2.0-runtime-upgrade.md)、[ADR-016](../docs/adr/ADR-016-five-minute-package-verification.md)
> Phase 27 详细计划：[phase-27-chat.md](phase-27-chat.md)；调研：[chat-mode-web-search-2026-12-24.md](../docs/research/chat-mode-web-search-2026-12-24.md)；决策：[ADR-012](../docs/adr/ADR-012-workspace-free-chat.md)、[ADR-013](../docs/adr/ADR-013-standalone-search-credentials.md)、[ADR-014](../docs/adr/ADR-014-model-driven-web-search-tool.md)；发布说明：[release-0.20.0.md](../docs/release-0.20.0.md)
> 原则：阶段门控、每阶段可交付、范围可裁剪

> Phase 26.2（2026-12-23）：完成 UI 第二阶段精细化重构，统一视觉 token/字体/图标/交互状态，重构侧栏信息架构与输入框主操作，新增五尺寸三 DPR 与真实 Electron 缩放验证；随后按用户反馈收敛首页密度至 820px 内容列、30px 标题与 176px Composer。Gate [docs/phase-26-ui-refinement-gate.md](../docs/phase-26-ui-refinement-gate.md)。

> Phase 26.3（2026-12-23）：按用户紧凑密度要求将模式栏/侧栏/顶栏/底栏收敛为 60/240/42/24px，首页内容列为 780px，Composer 为 120px；建立 13/14px 字体、11/12px 辅助信息、4px 间距和精确暗色变量。覆盖 1366×768、1440×900、1920×1080、2560×1440 与 100/125/150% DPR，保留业务逻辑与既有用户缩放命令。

> 0.21.0（2026-12-25）：Phase 28 ZCode 4.2.0 内核升级与五分钟打包验证合并 `main` 并发布，tag `phase-28-done` / `v0.21.0`，发布说明 [release-0.21.0.md](../docs/release-0.21.0.md)。
> 0.19.0（2026-12-24）：Phase 25 安全工具并发与 Phase 26 三栏 UI 改版合并 `main`；快速开始三个按钮在同一行等宽铺满，390px 保持单列。发布说明 [docs/release-0.19.0.md](../docs/release-0.19.0.md)。

## 总览

| 阶段 | 主题 | 核心产出 | Gate |
| --- | --- | --- | --- |
| Phase 0 | 集成缝验证与决策 | 双系统基线、ZCode 协议/核心边界、DSH UI 盘点、Spike、ADR-002 | G0 |
| Phase 1 | 垂直切片 MVP | 新 UI 驱动 ZCode 核心，单会话端到端闭环 | G1 |
| Phase 2 | 能力暴露与对齐 | 把 ZCode 现有能力在新 UI 中完整暴露 | G2 |
| Phase 3 | UI/UX 打磨 | DSH 风格的信息展示与交互细节 | G3 |
| Phase 4 | 日常使用与稳定 | dogfooding、打包、升级机制 | G4 |
| Phase 5 | UI/UX 质感升级 | 工作区树、设置信息架构、视觉系统、交互细节 | G5 |
| Phase 6 | UI/UX 细节打磨 | 目录选择器、中性表面、焦点几何、细节巡检 | G6 |
| Phase 7 | 输入区与浮层细节 | 输入去高亮、上下文浮层、模型两级菜单、关于 0.7.0 | G7 |
| Phase 8 | 输入区模式与状态 | 四档模式选择器、计划折叠、DSH 四段式状态栏、关于 0.8.0 | G8 |
| Phase 9 | 桌面端 | Electron 壳、Server 生命周期、自包含资源、Windows 产物 | G9 |
| Phase 10 | 输入、模型与启动体验 | `/` 命令面板、Provider 常用模板、连接降噪、人体工学增量 | G10 |
| Phase 11 | Provider 自由配置与桌面主题 | 无 Provider 首次启动、自定义 Provider/模型/思考、Provider 编辑、原生菜单主题 | G11 |
| Phase 12 | 模型与 Provider 交互复刻 | 账户项下线、模板只填 Key、自定义模型折叠、Key 更换/清除、单展开编辑 | G12 |
| Phase 13 | 桌面启动、工作区与元数据隔离 | 双阶段启动提示、portable 解压提速、稳定 UI 存储、ZCode 会话/用量库隔离 | G13 |
| Phase 14 | 工具调用过程与折叠语义 | 全局工具折叠保留结论、多工具组独立、状态摘要、错误可见性与窄屏布局 | G14 |
| Phase 15 | 思考过程流式展示与排版 | 运行态展开、轻量缓冲、衬线区分、自动收起、内部滚动与 reduced motion | G15 |
| Phase 16 | 桌面外壳滚动与启动遮罩 | 锁定 document 滚动、对话区单一滚动所有者、 portable 单 splash、高优先级置顶 | G16 |
| Phase 17 | 启动界面单一视觉表面 | 透明 splash 窗口、透明页面外层、单卡片表面、计算样式与截图回归 | G17 |
| Phase 18 | 对话内容宽度与留白 | 1440px 响应式内容列、正文/代码/表格/工具/思考同列宽、几何与视觉回归 | G18 |
| Phase 19 | 状态栏信息与运行态 | DSH 风格读数、运行态/子 Agent、窗口范围、统一浮层与窄屏降级 | G19 |
| Phase 20 | 会话面板、上下文洞察与任务摘要 | 环境/组成/增量/子 Agent 浮层、顶部入口、Todo 摘要、上下文时间线 | G20 |
| Phase 21 | 状态栏 Token 速率与实时读数 | 3s 窗口 TPS、TTFT、停顿、usage 校准、空闲精确请求指标 | G21 |
| Phase 21.1 | 阻塞交互与授权选择 | userInput 面板、fullAccessOption、窄屏防遮挡、完整应答 | G21.1 |
| Phase 21.2 | 实时 Token 详情布局 | 长文本行通栏、标签单行、桌面/390px 几何回归 | G21.2 |
| Phase 22 | MiniMax 套餐新模型 | 套餐模型目录、个人 Provider 配置补齐、思考档位 | G22 |
| Phase 23 | 工具长时间运行可感知性 | 阶段拆分、真实耗时/输出、诚实超时边界、后台任务与停止 | G23 |
| Phase 24 | UI 视觉与交互现代化 | 石墨灰表面、语义色、滑动页签、披露与状态动效 | G24 |
| Phase 24.1 | 披露与浮层交互修复 | 关闭回闪、transform 包含块、portal 与动画锚点 | G24.1 |
| Phase 25 | 安全工具并发 | 只读 Bash 动态并发、hook/权限保守回退、版本化核心补丁 | G25 |
| Phase 26 | 三栏 UI 改版与紧凑密度 | 三模式栏、详情抽屉、@ 引用、快速开始等宽同行、60/240/42/24px 外壳 | G26 |
| Phase 27 | 对话与网页搜索 | 无工作区多轮聊天、独立搜索 Key、DeepSeek 默认检索、三档联网、逐条引用与来源快照 | G27 |
| Phase 28 | ZCode 4.2.0 内核升级与打包验证精简 | 运行内核与参考对齐 4.2.0（`82a618d4`）、补丁复核与 PREBUILT 保守分支、版本化 `workbench/lockfile`、五分钟日常 `package` 预算门禁 | 边界+doctor+核心并发+桌面 fast+`package` 实测 |

```mermaid
flowchart LR
  P0[Phase 0 集成缝] --> G0{G0 评审}
  G0 -->|通过| P1[Phase 1 MVP]
  P1 --> G1{G1 评审}
  G1 --> P2[Phase 2 能力暴露]
  P2 --> G2{G2 评审}
  G2 --> P3[Phase 3 UI/UX]
  P3 --> G3{G3 评审}
  G3 --> P4[Phase 4 稳定]
  P4 --> P5[Phase 5 UI/UX 质感]
  P5 --> P6[Phase 6 细节打磨]
  P6 --> P7[Phase 7 输入/浮层]
  P7 --> P8[Phase 8 模式/状态]
  P8 --> P9[Phase 9 桌面端]
  P9 --> P10[Phase 10 输入/模型/启动]
  P10 --> P11[Phase 11 Provider/主题]
  P11 --> P12[Phase 12 Provider 交互复刻]
  P12 --> P13[Phase 13 启动/工作区/隔离]
  P13 --> P14[Phase 14 工具过程/折叠语义]
  P14 --> P15[Phase 15 思考过程/流式排版]
  P15 --> P16[Phase 16 桌面外壳/启动遮罩]
  P16 --> P17[Phase 17 启动界面单一表面]
  P17 --> P18[Phase 18 对话内容宽度]
  P18 --> P19[Phase 19 状态栏信息与运行态]
   P19 --> P20[Phase 20 会话面板与上下文洞察]
    P20 --> P21[Phase 21 状态栏实时 Token 速率]
    P21 --> P21_1[Phase 21.1 阻塞交互与授权选择]
    P21_1 --> P21_2[Phase 21.2 实时 Token 详情布局]
     P21_2 --> P22[Phase 22 MiniMax 套餐新模型]
      P22 --> P23[Phase 23 工具长时间运行可感知性]
      P23 --> P24[Phase 24 UI 视觉与交互现代化]
      P24 --> P25[Phase 25 安全工具并发]
      P25 --> P26[Phase 26 三栏 UI 改版与紧凑密度]
      P26 --> P27[Phase 27 对话与网页搜索]
```

## Phase 0：集成缝验证与决策 ✅

**目标**：在写产品代码前，确定“如何在不改 ZCode Agent 核心的前提下，把 UI 换成 DSH 风格”。

- 0.1 工作区初始化 ✅
- 0.2 双系统体验基线 ✅（[执行清单](phase-0.2-ux-baseline.md)）
- 0.3 ZCode 协议/核心边界 + DSH UI 盘点 ✅
- 0.4 UI 集成方式 Spike ✅
- 0.5 ADR-002 决策 ✅

详细计划：[phase-0-research.md](phase-0-research.md)

**Gate G0**：✅ 已通过（tag `phase-0-done`）。

## Phase 1：垂直切片 MVP ✅

**目标**：用新 UI 驱动 ZCode Agent 核心，打通一条最短的端到端链路。

范围（Must）：

- 单工作区、单会话；
- 输入 → 流式回复 → 工具调用（读文件 / 改文件 / 执行命令）→ 权限审批 → diff 展示；
- 会话持久化与刷新恢复；
- 基础错误显示与重试。

明确不做：多会话管理、MCP、Skills、子 Agent、远程开发。

**Gate G1**：✅ 已通过（tag `phase-1-done`）：完整闭环、刷新恢复、核心未修改；真实模型验证顺延到 Phase 2（P2-0）。

## Phase 2：能力暴露与对齐 ✅

**目标**：ZCode 已有的能力，在新 UI 里“都能用、看得见”，而不是重新实现引擎能力。

详细计划与逐项状态：[phase-2-capabilities.md](phase-2-capabilities.md)

按“日常使用频率 × UI 工作量”排序，候选池：

| 能力 | 优先级建议 | 当前状态 | 说明 |
| --- | --- | --- | --- |
| 模型 / Provider 配置 | Must | ✅ | 多模型切换、设置页 Key/BaseURL、配置文件兜底 |
| 会话管理 | Must | ✅ | 列表、切换、重命名、归档、恢复、搜索 |
| 上下文压缩 | Must | ✅ | 用量明细、compact 标记 |
| 计划模式 | Should | ✅ 展示 | 先计划后执行 |
| MCP | Should | ✅ | 服务器状态 + 实际调用追溯 |
| Skills / Commands / Hooks | Should | ✅ Skills/Commands | Hooks 仍是核心能力，UI 未单列 |
| 检查点 / 回滚 | Should | ✅ | 预览 + 冲突 + 确认 |
| 子 Agent / 并行任务 | Could | ✅ 只读 | 卡片 + 状态栏；下钻未做 |
| 远程开发（SSH/WSL） | Could | ❌ | 视实际需要 |

**Gate G2**：✅ 已通过（tag `phase-2-done`）：日常场景可用；`scripts/e2e-smoke.sh` 跨进程冒烟通过；核心未改。

## Phase 3：UI/UX 打磨 ✅

**目标**：DSH 风格的信息密度与交互手感；基调“安静、克制、纸感、精细”。

详细拆分、验收与验证方式：[phase-3-polish.md](phase-3-polish.md)。17 个增量已全部完成：

- 设计 token、应用外壳、安全 Markdown、代码块/高亮；
- 轮次分组、工具卡密度、长会话性能（500 轮 60fps）；
- Diff 并排/大文件保护、审批风险与键盘流、计划/上下文面板；
- 命令面板、布局记忆、响应式抽屉、24 张视觉基线。

**Gate G3**：✅ 通过（tag `phase-3-done`）：165 单测、e2e EXIT 0、视觉基线 24 张零差异、核心零修改。

## Phase 4：日常使用与稳定 🟡（工程完成，dogfooding 进行中）

> 详细拆分、验收与逐项状态：[phase-4-stability.md](phase-4-stability.md)；已整合进 `main`（tag `phase-4-rc`）；G4 预验收：[phase-4-gate.md](../docs/phase-4-gate.md)。

目标：把 dcode 从“功能完整”推进到“每天敢用、坏了能恢复、上游能升级、数据能备份”。

- P4-0 基线、运行版本清单、核心边界校验、dogfooding 记录机制 ✅；
- P4-1 环境体检、运行健康检查、启动/状态/停止、日志落盘与轮转 ✅；
- P4-2 数据备份/恢复/自测/文档 ✅；
- P4-3 全局错误边界、重连策略、断线自动重连与会话恢复、诊断导出 ✅；
- P4-4 升级手册、无网络流水线演练、实网升级检查、差异报告 ✅；
- P4-5 日常运行手册/FAQ、Windows 一键启动 ✅；
- P4-6 两周 dogfooding（2026-12-03 → 2026-12-17）与 G4 收口 🟡。

**Gate G4**：连续两周日常使用无阻断；升级演练通过；备份/恢复演练通过；运行手册可照做；核心零修改。工程项已完成，时间条件最早 **2026-12-17** 满足。

## Phase 5：UI/UX 质感升级 ✅

> 详细拆分、验收与逐项状态：[phase-5-uiux.md](phase-5-uiux.md)；审计：[uiux-audit-2026-12.md](../docs/research/uiux-audit-2026-12.md)；分支 `phase/5-uiux`。

目标：把用户反馈的侧边栏/设置“简陋”拆成可验证的交互与视觉增量，保留现有配色。

- 侧边栏工作区树、工作区创建/切换、当前会话可归档、会话状态点；
- 设置独立页面 + 二级导航；Provider/关于/诊断分区；
- SVG 图标与统一控件/边框/层级；右键菜单、确认、toast、键盘可达性；
- 新增 UX E2E 与视觉基线更新。

工程验证：205 单测；`e2e-smoke.sh`、`e2e-ux.sh`、`e2e-resilience.sh` PASS；视觉基线 24 张零差异；`test-startup.sh` / `test-data-tools.sh` / 核心边界通过；doctor 19 OK / 1 WARN。证据 `artifacts/p5/`。

**Gate G5**：✅ 已通过；tag `p5-done`，已随 Phase 4–7 整合进 `main`（`phase-4-rc`）。

## Phase 6：UI/UX 细节打磨 ✅

> 详细拆分、验收与逐项状态：[phase-6-polish.md](phase-6-polish.md)；审计：[uiux-polish-2026-12.md](../docs/research/uiux-polish-2026-12.md)；分支 `phase/6-polish`。

目标：把第二轮试用反馈的“手写路径/绿色气泡/焦点偏移/模型选择廉价感”拆成可验证增量，继续保留暖纸/墨色/青绿品牌基调。

- 添加工作区目录选择器（面包屑/快捷位置/路径编辑/隐藏开关/键盘/错误态），复用现有 RPC；
- 用户气泡/输入聚焦/模型选择/主按钮中性化与圆角统一；
- 工作区“+”与 icon-only 焦点几何修复；侧栏/设置/顶栏/浮层细节巡检；
- UX E2E 覆盖目录选择与几何断言；视觉基线更新。

工程验证：223 单测；smoke/UX E2E/resilience PASS；视觉 24 张连续两次零差异；启动/数据/核心边界/doctor 全绿。

**Gate G6**：目录可选且回退手动输入；气泡/输入/主按钮中性；加号中心误差 ≤0.5px；全量回归绿；核心零修改。最终回归 10/10 PASS；tag `p6-done`，已随 Phase 4–7 整合进 `main`（`phase-4-rc`）。

## Phase 7：输入区与浮层细节 ✅

> 详细拆分、验收与逐项状态：[phase-7-composer.md](phase-7-composer.md)；审计：[uiux-composer-2026-12.md](../docs/research/uiux-composer-2026-12.md)；分支 `phase/7-polish`。

目标：落实第三轮试用反馈——输入框点击不高亮、上下文改为 DSH 式锚定浮层、模型选择改为两级菜单、关于页版本更新。

- 输入区去聚焦高亮：聚焦前后 border/shadow 完全一致；
- 上下文：环形触发器 + 264px 锚定浮层；头部读数、分段条、三行图例（系统提示词/工具定义/对话消息）；
- 模型：触发器“模型 + 档位 + chevron”；根面板（模型/推理等级）+ 下钻列表 + 勾选；修复 `switchModelConfig` 缺少 `baseRevision`；
- 关于：UI 0.7.0 + `Phase 7 · 输入与菜单细节`；
- UX E2E 覆盖输入焦点/上下文/模型/关于；视觉基线扩到 32 张，改用像素比较 + ±2 AA 容差。

工程验证：236 单测；smoke/UX E2E/resilience PASS；视觉 32 张通过；启动/数据/核心边界/doctor 全绿；最终回归 **10/10 PASS**。

**Gate G7**：✅ 已通过；tag `p7-done`，已随 Phase 4–7 整合进 `main`（`phase-4-rc`）。

## Phase 8：输入区模式与状态 ✅

> 详细拆分、验收与逐项状态：[phase-8-composer-modes.md](phase-8-composer-modes.md)；审计：[uiux-composer-modes-2026-12.md](../docs/research/uiux-composer-modes-2026-12.md)；分支 `phase/8-composer`。

目标：落实第四轮反馈——输入区四档模式、计划面板折叠、DSH 四段式状态栏。

- 模式：计划模式 / 变更前确认 / 自主模式 / 完全访问；完全访问二次确认；按工作区记忆并在新会话继承；
- 计划：头部保留、默认收起、进行中步骤摘要、键盘可达；
- 状态栏：轮步/速度、累计/缓存命中、最近一轮、上下文环；前两段可看明细；
- 关于：UI 0.8.0 + `Phase 8 · 模式与状态栏`；
- 单测、UX E2E、视觉基线、全量回归。

工程验证：258 单测；smoke/UX E2E/resilience PASS；视觉 48 张零差异；启动/数据/核心边界/doctor 全绿；最终回归 **10/10 PASS**。

**Gate G8**：✅ 已通过（tag `p8-done` / `phase-8-done`）：四档模式可切换且完全访问需勾选确认；计划默认收起且可展开；状态栏四段读数正确；全量回归绿；核心零修改。

## Phase 9：桌面端 ✅

> 详细拆分、验收与逐项状态：[phase-9-desktop.md](phase-9-desktop.md)；决策：[ADR-005](../docs/adr/ADR-005-electron-desktop-shell.md)；分支 `phase/9-desktop`。

目标：交付自包含、可分发、双击即用的 Windows 桌面端。

- Electron 壳：单实例、窗口状态、菜单/托盘、外链处理；
- Server 生命周期：空闲端口、健康检查、进程树清理、崩溃提示；
- 自包含资源：便携 Node、Server dist + 原生依赖、runtime host、UI dist；
- 原生目录选择；Windows `win-unpacked` + zip + NSIS + portable；
- 桌面烟测 `--smoke`、staging 独立启动、全量回归。

工程进展（2026-12-03）：

- Electron 壳、Server 生命周期、原生目录桥、窗口状态/菜单/托盘/外链拦截完成；
- 自包含 staging：便携 Node 24.23 + Server dist + 44 个外部依赖 + runtime host + UI + manifest；
- 产物：`win-unpacked/dcode.exe`、`dcode-0.9.0-win-x64.zip`（199MB）、`dcode-0.9.0-win-x64.exe`（NSIS 154MB）、`dcode-0.9.0-portable.exe`（138MB）；
- 已验证：staging 隔离启动、生命周期（启动/退出/无残留）、win-unpacked/portable `--smoke` 曾 PASS；
- 最终回归 **11/11 PASS**；桌面四项全 PASS；Gate [docs/phase-9-gate.md](../docs/phase-9-gate.md)；运行手册 [docs/desktop-runbook.md](../docs/desktop-runbook.md)；
- 2026-12-04 复核：单测 258、smoke/UX E2E/视觉 48 张/桌面四项等回归重新跑通；补打版本 tag `v0.9.0`。

**Gate G9**：✅ 已通过（tag `p9-done` / `phase-9-done` / `v0.9.0`）：双击即用且无外部 Node/ZCode 依赖；退出无残留进程；烟测通过；全量回归绿；核心零修改。

## Phase 10：输入、模型与启动体验 ✅

> 详细拆分、验收与逐项状态：[phase-10-ergonomics.md](phase-10-ergonomics.md)；审计：[uiux-ergonomics-2026-12.md](../docs/research/uiux-ergonomics-2026-12.md)；Gate：[docs/phase-10-gate.md](../docs/phase-10-gate.md)；分支 `phase/10-ergonomics`（tag `p10-start`）。

目标：落实第五轮反馈——输入 `/` 自动补全、Provider 常用模板（Kimi/MiniMax/GLM/DeepSeek，区分套餐与 API 直连）、启动连接状态降噪；并按 DSH 对照补齐 IME 安全 Enter、输入框自适应、会话跟随底部。

- `/` 命令面板：命令/技能/智能体三组，键盘与 IME 安全；数据来自 `workspace-config` + `readWorkspacePresentation` + capabilities；
- Provider 常用模板：10 张卡片 + 套餐/API 徽标 + 全部模板；修复套餐 access 类型被覆盖；
- 连接降噪：异常才显示；模型/命令目录后台加载，不阻塞 connected；
- 人体工学：IME Enter、1–8 行自适应、跟随底部 + 回到底部；
- 验证：300 单测；UX E2E/视觉 52/桌面 4/4/启动/数据/边界/韧性 PASS；版本 `0.10.0`。

**Gate G10**：✅ 已通过（tag `p10-done` / `phase-10-done` / `v0.10.0`）：`/` 面板与模板可用；启动无常驻连接文案；会话跟随底部；全量回归绿；核心零修改。

## Phase 11：Provider 自由配置与桌面主题 ✅

> 详细拆分、验收与逐项状态：[phase-11-provider-config.md](phase-11-provider-config.md)；Gate：[docs/phase-11-gate.md](../docs/phase-11-gate.md)；审计：[provider-config-2026-12.md](../docs/research/provider-config-2026-12.md)；已收口（tag `p11-start` / `p11-done` / `phase-11-done` / `v0.11.0`）。

目标：解决“没有 Provider 就永远连不上、连不上就配不了 Provider”的首次启动死锁；让任意 OpenAI/Anthropic 兼容端点都能自由配置 URL/Key/模型名/思考等级；桌面原生菜单栏跟随亮暗主题并在重启后保持。

- P11-1 连接与设置解耦：建会话失败不再触发永久重连；无 Provider 时有配置入口；
- P11-2 自定义 Provider：无模板创建、协议/URL/Key/模型列表；
- P11-3 模型与 Provider 编辑：思考开关/等级/映射、模型增删、测试连接、删除 Provider；
- P11-4 桌面主题：`nativeTheme` 同步、`userData/theme.json` 持久化、窗口背景；
- P11-5 单测/E2E/视觉/桌面回归与文档收口。

**Gate G11**：空 Provider 可进入应用并完成首次配置；任意协议端点可创建并发送；菜单栏/标题栏亮暗一致且重启保持；全量回归绿；核心零修改。

## Phase 12：模型与 Provider 设置交互复刻 ✅（已收口）

> 详细拆分、验收与逐项状态：[phase-12-provider-ux.md](phase-12-provider-ux.md)；审计：[provider-settings-ux-2026-12.md](../docs/research/provider-settings-ux-2026-12.md)；Gate：[docs/phase-12-gate.md](../docs/phase-12-gate.md)；分支 `phase/12-provider-ux`（tag `p12-start`）。

目标：按 DSH Models 设置重排交互——隐藏 ZCode 账户/内置 Provider；模板创建只问 API Key；自定义 Provider 才要求协议、端点与模型；已保存 Key 有更换/清除状态；模型行默认折叠；一次只展开一个 Provider。

- 列表收口：仅用户添加的模板/自定义 Provider；统计/搜索同步；单展开；
- 模板创建：分组下拉 + 模板摘要（协议/端点/模型/获取 Key）+ 仅 Key；名称/URL 进高级；
- 自定义创建：基础字段 + 折叠模型行；思考映射进行内高级；
- 编辑：Key 掩码 + 更换/清除；模板协议只读；模型行折叠/保存/取消；删除 Provider 危险区；
- 回归：单测/E2E/视觉/桌面；核心零修改；版本 `0.12.0`。

**Gate G12**：列表无账户/内置 Provider；模板创建只填 Key；自定义模型行折叠；编辑 Key 状态清晰；全量回归绿；核心零修改。✅ 已通过并收口（桌面 4/4）；tag `p12-done` / `phase-12-done` / `v0.12.0`。

## Phase 13：桌面启动、工作区与元数据隔离 ✅（已收口）

> 计划：[desktop-startup-workspace-isolation.md](desktop-startup-workspace-isolation.md)；调研：[desktop-startup-workspace-isolation-2026-12.md](../docs/research/desktop-startup-workspace-isolation-2026-12.md)；决策：[ADR-006](../docs/adr/ADR-006-desktop-startup-storage-isolation.md)；分支 `fix/desktop-startup-workspace-isolation`。

目标：解决双击长时间静默、workspace 重启丢失、dcode 与 ZCode 用量/元数据串库三个用户反馈。

- 启动：portable NSIS splash + ZIP 直接展开；Electron 独立 splash；Server/splash 并行；健康检查 100ms；传输就绪即 connected，会话后台引导。
- 持久化：主进程 `userData/ui-storage.json` 原子保存 workspace、会话/client ID、布局、模式、设置分区与诊断；浏览器回退 localStorage。
- 隔离：显式锚定 ZCode 数据根、CLI 存储/会话库/日志、Provider、凭据与遥测 home；桌面专属 HOME 仅保留 Git/SSH 等安全白名单，不链接真实 `.zcode`。
- 实测（独立验收最终复跑）：portable 解压 50.008s → 6.820s，双击到可用 59.4s → 10.344s；win-unpacked splash 269ms、UI connected 1397ms、总计 1423ms；portable 体积约 125.5 → 184.8 MiB。
- 回归：UI 49 文件/348 测试；桌面 7/7；smoke/provider/UX/resilience/视觉 52/启动 5/数据 5/类型检查/Lint/核心边界/doctor 通过；独立验收 `passed=true`。

**Gate G13**：splash 先于 Server 就绪且 UI 8 秒内 connected；workspace 双启动保留且不依赖 origin；dcode 会话/用量库位于 userData 且 ZCode 哨兵不变；最终提交产物通过独立验收。✅ 已通过并收口（tag `v0.13.0`）。

## Phase 14：工具调用过程与折叠语义 ✅（已收口）

> 计划：[phase-14-tool-timeline.md](phase-14-tool-timeline.md)；调研：[tool-timeline-ux-2026-12-07.md](../docs/research/tool-timeline-ux-2026-12-07.md)；Gate：[phase-14-gate.md](../docs/phase-14-gate.md)；分支：`fix/tool-timeline-collapse`。

目标：修复“收起全部”误收起最终结论，并提升工具调用过程的可扫读性与排障效率。

- 全局“展开全部工具 / 收起全部工具”只控制点击时已存在的工具组；单轮 divider 保留显式整轮折叠。
- 多工具组独立状态；运行轮首次挂载默认展开，历史轮默认收起；命令不跨会话或向新增组继承。
- 工具组补成功/失败/取消/等待、进度与当前目标；工具卡补类型图标、错误自动展开、准确空态与 IO 复制。
- 桌面一行摘要、窄屏换行；明暗主题与键盘/读屏可达。
- 验证：50 文件 / 364 单测、构建、smoke、UX、视觉 60 张、核心边界通过；500 轮 60fps。
- 非目标：不改 ZCode 核心、协议、Server API、桌面壳；不实现工具调用树或持久化折叠偏好。

**Gate G14**：收起工具后结论可见；展开工具恢复全部组；单轮折叠仍可用；运行/历史/错误/空态/窄屏覆盖；全量回归绿；核心零修改；独立验收通过。✅ 已通过并收口（独立验收 `passed=true`，已合并 `main`，tag `phase-14-done`）。

## Phase 15：思考过程流式展示与排版 ✅（已收口）

> 计划：[phase-15-reasoning-stream.md](phase-15-reasoning-stream.md)；调研：[reasoning-stream-ux-2026-12-07.md](../docs/research/reasoning-stream-ux-2026-12-07.md)；Gate：[phase-15-gate.md](../docs/phase-15-gate.md)；分支：`fix/reasoning-stream-ux`。

目标：让 thinking 随真实增量逐步出现，用次级衬线排版区分正文，并避免长时间挤压工具与结论。

- 运行态自动展开、限高内部滚动、贴底跟随；用户上滚后暂停跟随。
- UI-only rAF reveal 平滑真实到达帧，大积压加速；reduced motion 直接显示完整文本。
- 结算后 reveal 完成再自动收起；用户手动展开/收起优先。
- `streaming / complete / interrupted` 与空态分开处理；reasoning 正文使用衬线 token，头部保持无衬线。
- 验证：52 文件 / 378 单测、构建、smoke、UX、视觉 64 张、核心边界通过；500 轮 60fps。
- 非目标：不改 V4 flush/coalesce、ZCode 核心、Server API 或桌面壳；不引入 Markdown/动效库。

**Gate G15**：真实分段 reasoning 可见逐步增长；字体区分；自动展开/收起与手动控制正确；空态/中断/窄屏/滚动跟随覆盖；工具折叠与结论可见性不回归；核心零修改；独立验收通过。✅ 已通过并收口（独立验收 `passed=true`，已合并 `main`，tag `phase-15-done`）。

## 横向工程优化：桌面包体、构建一致性与测试可复现性 ✅（已合并 `main`）

> 计划：[desktop-engineering-optimization.md](desktop-engineering-optimization.md)；调研：[desktop-engineering-optimization-2026-12.md](../docs/research/desktop-engineering-optimization-2026-12.md)；分支 `chore/desktop-engineering-optimization`。

- 构建新鲜度：桌面入口重建 UI、Server、CLI 依赖闭包与 `build:desktop-agent`，不再复用旧 dist。
- 包体裁剪：staging 删除调试/中间文件与 sourcemap，Electron 只保留 `en-US` / `zh-CN`。
- 发行契约：manifest 记录 Agent 模式与运行树哈希，测试重算哈希并校验 native 文件。
- 测试可复现性：净化 Electron 环境、清理超时定时器、失败路径清理进程、portable 缺失直接失败。
- 结果：staging -38.3MB；Agent bundle -15.6MB；locale 55→2；zip/NSIS/portable 分别减少 9.2% / 8.5% / 8.6%；桌面四项常规与污染环境均 4/4 PASS。
- 非目标：不修改 ZCode 核心、不升级 Electron、不做签名/自动更新。

## Phase 16：桌面外壳滚动与启动遮罩（已收口）

> 计划：[phase-16-desktop-shell-scroll-splash.md](phase-16-desktop-shell-scroll-splash.md)；调研：[desktop-shell-scroll-splash-2026-12-07.md](../docs/research/desktop-shell-scroll-splash-2026-12-07.md)；分支 `fix/desktop-shell-scroll-splash`。

- 锁定 `html/body/#root` 与 `.app` 滚动，长会话只在 `.conversation/.trace` 内滚动；边界不传递滚轮。
- portable 移除 NSIS `BgImage` 解压提示，只保留 Electron 阶段 splash；`useZip:true` 保留解压提速。
- Electron splash 提升到 `screen-saver` always-on-top 层级，显示时重新置顶、聚焦；smoke 输出 `splashAlwaysOnTop`。
- 已通过：UI 52 文件 / 378 单测、契约 9/9、smoke 60fps、UX 滚动回归、视觉 64 张、核心边界、桌面七项与 portable 验收、独立验收 `passed=true`。
- 收口：已 `--no-ff` 合并 `main`，annotated tag `phase-16-done`，修复分支删除；最终桌面包在合并后重建并复跑烟测。

## Phase 18：对话内容宽度与留白（已验证）

> 计划：[phase-18-conversation-width.md](phase-18-conversation-width.md)；调研：[conversation-width-ux-2026-12-10.md](../docs/research/conversation-width-ux-2026-12-10.md)；Gate：[phase-18-gate.md](../docs/phase-18-gate.md)。

- 根因：Phase 6 后置 token 将内容列固定为 `880px`，助手正文/Markdown 再限制为 `72ch`，工具组/工具卡为 `820px`，思考过程为 `76ch`，多层限制叠加形成右侧留白。
- 修复：内容列统一为 `1440px`，AI 输出子组件使用 `100%` 同列宽；composer/statusbar 改用同一 token；保留用户气泡 72%、24px 最小边距与内部滚动。
- 验证：UI 55 文件 / 391 单测、构建、smoke 500 轮 60fps、UX 1280/1600/768 几何断言、视觉 64、类型检查、Lint、架构与核心边界通过；独立验收 `passed=true`。
- 非目标：不改 ZCode 核心/协议/桌面壳；不把短会话改为底对齐；Phase 18 当时保持 `0.13.0`，后续 `v0.14.0` 发布包含本修复。

## Phase 19：状态栏信息与运行态（已发布 `0.15.0`，桌面七项回归通过）

> 计划：[phase-19-statusbar.md](phase-19-statusbar.md)；调研：[statusbar-observability-2026-12-10.md](../docs/research/statusbar-observability-2026-12-10.md)；分支：`phase/19-statusbar`。

- 对齐 DSH Activity/Usage/Context 与截图插件式 Turn 读数；明确 Turn 是 dcode 产品扩展，不伪造 step 级实时数据。
- 新增运行态 pill（断线/待审批/API 重试/当前工具与活跃用时）和子 Agent pill。
- Activity 明细补充 Provider、模型、推理档、工具数、对话行与统计范围；窗口截断不冒充全量会话。
- 统一 portal 浮层、单一打开状态、Esc/外点/焦点返回和流式读数变化重定位；390px 运行时与子 Agent 退化为图标-only。
- 验证：UI 56 文件 / 405 单测、构建、smoke 60fps、UX、Provider、视觉 68、类型检查、Lint、架构与核心边界通过；桌面七项回归通过。
- 非目标：不改 ZCode 核心、V4 协议、Server API、桌面壳或 references；开发阶段不创建发布 tag，最终按用户要求发布 `0.15.0`，保留既有 `v0.14.0`。

## Phase 20：会话面板、上下文洞察与任务摘要（通过 Gate）

> 计划：[phase-20-session-insights.md](phase-20-session-insights.md)；调研：[session-insights-2026-12-14.md](../docs/research/session-insights-2026-12-14.md)；分支：`phase/20-session-insights`。

- 更新 DSH 参考至 `bb6cdc38265d`，确认截图由官方 Session Panel/Subagents/Todo 与社区插件 `dsh-context@0.92.0` 组合而成。
- 复刻环境、七段上下文组成、最近 20 步增量图、工具/命令/技能/子 Agent 统计、子 Agent 列表与顶部运行入口。
- 新增 composer 上方 Todo 摘要和“上下文”标签页；支持 Step/Turn、Total/Delta、请求详情与事件旗标。
- 通过现有 `readSession(existing-only)` 的 `step-finish` 持久 usage 还原真实请求序列，不修改 ZCode 核心、V4 schema 或 Server API。
- 验证：UI 63 文件 / 453 单测、类型检查、Lint 0 error、构建、UX、smoke 60fps、视觉 80 张、参考完整性与核心边界通过；独立验收 `passed=true`。Gate：[phase-20-gate.md](../docs/phase-20-gate.md)。

## Phase 21：状态栏 Token 速率与实时读数（独立验收通过）

> 计划：[phase-21-statusbar-token-rate.md](phase-21-statusbar-token-rate.md)；调研：[statusbar-live-token-rate-2026-12-16.md](../docs/research/statusbar-live-token-rate-2026-12-16.md)；分支：`phase/21-statusbar-token-rate`。

- 对齐 DSH `0.3.0-rc.2` 与 `dsh-live-token-stats@0.4.11` 的真实窗口、停顿、TTFT 与空闲结算语义。
- UI-only 观测 V4 行增量，3 秒窗口 density 估算；官方 `turnHeader.outputTokens` 校准；订阅现有 `model.request.metrics` 提供空闲精确 TPS。
- 新增实时 Token pill 与详情，390px 优先保留速率；不改核心、V4、Server API 或桌面壳。
- 验证：UI 65 文件 / 471 单测、构建、smoke 60fps、UX、视觉 80、Lint 0 error、核心边界通过；独立验收 `passed=true`。

## Phase 21.1：阻塞交互与授权选择修复（独立验收通过）

> 计划：[phase-21-1-blocking-interactions.md](phase-21-1-blocking-interactions.md)；调研：[blocking-interactions-2026-12-16.md](../docs/research/blocking-interactions-2026-12-16.md)；Gate：[phase-21-1-gate.md](../docs/phase-21-1-gate.md)。

- 主视图按原始队列渲染 `permission` / `userInput`，修复完全访问下 `ExitPlanMode` / `AskUserQuestion` 无入口。
- 新增计划审批与问答面板，贯通完整 `resolveInteraction` 应答，合并 `fullAccessOption`。
- 阻塞交互出现时收起移动侧边栏和上下文浮层，390px 按钮不被遮挡。
- UI 66 文件 / 480 单测、构建、smoke、UX、视觉 80、桌面七项与打包成品闭环通过；独立验收 `passed=true`。

## Phase 21.2：实时 Token 详情布局优化（独立验收通过）

> Gate：[phase-21-2-gate.md](../docs/phase-21-2-gate.md)。

- “请求模型”和“统计口径”使用通栏布局，标签单行、值占满 254px 内容宽度。
- 桌面与 390px 下长模型 ID 1 行、统计说明 2 行，无横向溢出。
- UI 67 文件 / 489 单测、构建、smoke、UX、视觉 80、桌面七项、打包成品与独立验收通过。

## Phase 22：MiniMax 套餐新模型（DeepSeek）适配

> 计划：[phase-22-minimax-plan-models.md](phase-22-minimax-plan-models.md)；调研：[minimax-plan-model-catalog-2026-12-17.md](../docs/research/minimax-plan-model-catalog-2026-12-17.md)；Gate：[phase-22-gate.md](../docs/phase-22-gate.md)。

- 内置 Provider 配置由上游 CDN 整份下发且核心哈希锁定，不能打补丁；改走核心已开放的 `addPersonalModel`，模型写进个人 Provider 配置。
- dcode UI 侧新增「套餐模型目录」：MiniMax M Plan 补齐 `DeepSeek-Flash`（1M 上下文 / 384K 输出 / effort low·medium·high·xhigh·max），按量端点另有 `MiniMax-M4-Highspeed`。
- 创建 Provider 时默认勾选补齐，编辑器提供「套餐新模型」区块逐个/全部添加；上游日后收进模板后条目自动消失。
- 验证：UI 67 文件 / 488 单测、构建、smoke 60fps、Provider E2E、UX E2E、视觉 80、Lint 0 error、核心边界通过；随 `0.17.0` 发布。
- 顺带修复 E2E 装置：剔除继承的 `ZCODE_SERVER_AUTH_TOKEN`；Edge 单实例转发时改用独立 profile 的 persistent context。

## Phase 23：工具长时间运行的可感知性（已收口，随 Phase 24.1 合并 `main`）

> 计划：[phase-23-tool-liveness.md](phase-23-tool-liveness.md)；调研：[tool-liveness-ux-2026-12-18.md](../docs/research/tool-liveness-ux-2026-12-18.md)；决策：[ADR-009](../docs/adr/ADR-009-tool-liveness.md)；Gate：[phase-23-gate.md](../docs/phase-23-gate.md)。

- 修正工具组把 `inputStreaming` 全部计为 running 的语义，区分输入中、等待开始、审批、正在启动、执行、等待结果与后台运行。
- 新增真实活跃计时、Bash 有界尾部、MCP 真实 progress、诚实超时边界、陈旧提醒与断线待确认。
- 保留 V4 `backgroundWorks`，按需读取后台输出并两按确认停止；不改核心、V4 schema 或 Server API。
- 验证：UI 69 文件 / 532 单测、类型检查、构建、smoke、UX 连续两次（含 390px）、视觉 88 张、真实长 Bash/超时转后台 E2E、Lint 0 error、核心边界通过；独立验收 `passed=true`，evidence 非空。

## Phase 24：UI 视觉与交互现代化（2026-12-21，已收口，独立验收 `passed=true`）

> 计划：[phase-24-ui-modernization.md](phase-24-ui-modernization.md)；调研：[ui-modernization-2026-12-21.md](../docs/research/ui-modernization-2026-12-21.md)；Gate：[phase-24-gate.md](../docs/phase-24-gate.md)。

- 参考用户认可的 Cheso 设计稿，保留现有信息架构、明暗主题与 Phase 23 工具真实状态。
- 新增冷调石墨灰表面、发丝边框、薄荷绿/蓝紫语义色、12px 卡片与统一数字排版。
- 加入应用/消息入场、滑动页签、输入焦点上浮、侧栏折叠、工具/思考高度披露、工具成功一次高亮、复制与回到底部反馈。
- `AnimatedDisclosure` 保持收起后卸载语义；reduced motion 下关闭循环和位移。
- 产品版本升级为 `0.18.0`，桌面壳背景色与新主题同步。
- 验证：UI 70 文件 / 535 单测、类型检查、构建、smoke 60fps、UX、视觉 96、Lint 0 error、架构、核心边界、桌面七项、打包成品交互与独立验收通过；证据 `artifacts/release-0.18.0/independent-verification.json`。

## Phase 24.1：披露与浮层交互修复（2026-12-21，已正式发布 `0.18.1`）

> 计划：[phase-24-ui-modernization.md](phase-24-ui-modernization.md)；调研：[ui-disclosure-close-flash-2026-12-21.md](../docs/research/ui-disclosure-close-flash-2026-12-21.md)；发布说明：[release-0.18.1.md](../docs/release-0.18.1.md)。

- 修复工具组、工具卡与思考关闭时 WAAPI 终态回退造成的整块回闪；关闭终态保持到 React 卸载，展开动画继续允许流式内容增长。
- 新增统一 `OverlayPortal` 与浮层动画锚点跟踪，修复模型/模式菜单、确认框、侧栏右键菜单和工作区对话框的 fixed 包含块偏移。
- UI 70 文件 / 536 单测、构建、smoke 60fps、UX 逐帧、视觉 96、Lint 0 error、架构与核心边界通过；桌面七项 7/7，打包成品交互与独立验收 `passed=true`。
- 发布分支 `phase/24-ui-modernization` 已以 `--no-ff` 合并 `main`，合并提交 `bc84c2b`；annotated tag `phase-24-done` / `v0.18.1` 指向该提交，正式桌面包由 `main` 重建并发布到 [GitHub Release](https://github.com/cp990207/dcode/releases/tag/v0.18.1)。
- 发布回归修复元数据隔离与 portable 启动探针的成功报告后退出滞留处理，所有断言不变；修复提交 `19dbcc8` 已推送 `main`。
- 发布收尾清理约 8.3 GiB 可再生产物，保留 `0.18.1` 正式分发包、`0.18.0` 回滚备份与验收证据。

## Phase 25：安全工具并发（2026-12-21，独立验收 `passed=true`）

> 分支：`phase/25-safe-tool-concurrency`；计划：[phase-25-safe-tool-concurrency.md](phase-25-safe-tool-concurrency.md)；调研：[tool-concurrency-2026-12-21.md](../docs/research/tool-concurrency-2026-12-21.md)；决策：[ADR-010](../docs/adr/ADR-010-safe-tool-concurrency.md)。

- 根因：UI 忠实投影核心调度；Bash 静态 `concurrentSafe:false` 导致多个只读命令也串行。
- 实现：Bash 动态只读能力返回 `concurrentSafe`；scheduler 复用实际 shell/cwd/mode 与项目规则，只在无匹配 `PreToolUse` hook 且权限有效判定 `allow` 时启用动态并发。
- 安全：写前台 Bash、有效 ask/deny、hook、目录变更、显式后台、规则读取失败与 `maxConcurrency=1` 保持串行；同组调用禁用自动转后台，结果顺序与取消链不变。
- 工程：核心修改以 `workbench/patches/zcode-safe-tool-concurrency.patch` 版本化应用；核心边界校验同时验证补丁后哈希；升级演练补齐 dcode Desktop 源码复制。
- 验证：核心类型检查、CLI 全量类型检查、核心 Lint 0 error、UI 70 文件 / 537 单测、UI 构建、smoke 60fps、视觉 96、根 Lint 0 error、架构检查、核心边界自测 9/9、实际边界、doctor deep 与无网络升级演练通过；独立验收 `passed=true`，见 [Gate](../docs/phase-25-gate.md)。

## Phase 26：桌面 UI 改版（2026-12-22，独立验收 `passed=true`）

> 分支：`phase/26-ui-redesign`；设计输入：用户提供的 `dcode-ui-design.md`、首页效果图与 Lavender d 图标。

- 新增最左侧 Code / 对话 / 工作模式栏、920px Code 首页、品牌 SVG/桌面图标、详情抽屉、@ 文件引用、快速开始与设置命令中心。
- 旧文件/编辑/视图/帮助菜单迁移到设置和命令面板；桌面移除常驻原生菜单，接自定义窗口控制与快捷键。
- 三模式草稿和侧栏状态独立持久化；对话/工作明确未接入，不调用 Code Agent。旧 layout 的详情页签迁移为聊天主画布 + 抽屉。
- 当前 UI 82 文件 / 597 单测、生产构建、完整类型检查、Lint 0 error、架构、核心边界、smoke 60fps、UX、视觉 96、Provider、韧性、长任务工具与桌面七项回归通过；win-unpacked/portable/NSIS/ZIP 已构建，独立验收 `passed=true`，未覆盖正式 release 目录。

## Phase 27 对话与网页搜索（已发布 `0.20.0`）

- 无需选择文件夹的独立多轮聊天，按需联网，回答保留逐条引用和检索时间。Code 与工作模式保持隔离。
- 默认使用 DeepSeek Search API（`$0.75/1,000` 次成功请求、账号 100 QPS），智谱为显式可选。搜索支持按服务独立保存 Key，以 Electron `safeStorage`/Windows DPAPI 密文存于 `<userData>/chat/search-credentials.json`；旧版同厂商 Provider 引用仅作兼容回退，独立 Key 优先。
- 设计参考 DSH `dsh-v0.4.0-alpha.1`（`e018ed8b99eca2bef24dcd5299146e4e9ab002c4`）的 provider 缝、结构化来源、取消与错误契约；不照搬自动计费回退、5 QPS 默认限速或通用网页抓取。
- 聊天侧栏普通/归档搜索统一复用 `session-search-wrap sidebar-search`，修复外壳几何与对齐。
- 按 [ADR-014](../docs/adr/ADR-014-model-driven-web-search-tool.md) 改为模型 `web_search(query)` 函数工具自主决策，去掉关键词正则与默认弹窗，支持 `confirmBeforeSearch` 可选确认。
- [交互设计与验收](phase-27-chat.md) · [现状调研](../docs/research/chat-mode-web-search-2026-12-24.md) · [ADR-012](../docs/adr/ADR-012-workspace-free-chat.md) · [ADR-013](../docs/adr/ADR-013-standalone-search-credentials.md) · [0.20.0 发布说明](../docs/release-0.20.0.md)
- 自动化测试、release 验证矩阵与桌面完整回归通过；用户以真实 DeepSeek Search Key 实测确认功能正常并批准发布，G27 按用户实测验收收口（未单独出具独立验收代理报告）。

## 横向工作流

| 工作流 | 内容 |
| --- | --- |
| 文档 | 章程、调研、ADR、阶段计划随做随更 |
| 经验库 | 每个坑当天记录，阶段结束复盘 |
| 质量 | 每阶段定义回归清单；关键路径有自动化测试；用 `verification-plan.mjs` / `verify.mjs` 按改动面/阶段选择并记录证据，同输入不重复跑；UX 支持场景选择，发布保留 full |
| 版本 | main 保护 + 阶段分支 + tag；Conventional Commits |

## 风险与应对

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| ZCode 前端与后端协议强耦合 | 无法自由替换 UI | Phase 0 优先验证协议与替换缝；保留“新壳接协议”备选 |
| DSH UI 组件与 Cordis 运行时耦合 | 组件无法独立复用 | S3 先验证；必要时只借鉴设计与数据模型，重写组件 |
| 上游快速迭代 / 破坏性变更 | 适配层反复返工 | 锁 commit；薄适配；每月固定同步窗口 |
| 误改 ZCode Agent 核心 | 行为不可预测 | 核心文件清单 + 变更需 ADR；Code Review 检查 |
| Windows 兼容（中文路径、长路径、原生依赖） | 构建/运行异常 | 已配置 longpaths；准备 ASCII junction 预案 |
| 依赖体积与构建时间 | 迭代慢 | 参考源码用快照；pnpm store；增量构建 |
| 范围膨胀 | 迟迟不可用 | Must/Should/Could 分级；Gate 裁剪 |
| 许可合规 | 无法发布/使用 | 记录来源；保留 NOTICE；复制前确认许可 |
| 密钥泄露 | 安全风险 | `.env` 忽略；本地密钥管理；提交前检查 |

## 版本与分支

- `main`：集成分支（trunk），始终可运行、文档与计划同步；Phase 4–27 已整合，当前正式版本为 `0.20.0`，版本 tag `v0.20.0`（阶段 tag `phase-27-done`）；Phase 27 对话与模型自主网页搜索已合并发布。
- `phase/N-*`：单阶段短分支；从 `main` 切出，Gate 通过后 `--no-ff` 合回并删除；验收状态由 annotated tag `phase-N-done` 表达。
- dogfooding/修复用短分支 `fix/*`，合回 `main` 后删除。
- 版本 tag：`vX.Y.Z` / `vX.Y.Z-rc.N` 与 `workbench/apps/dcode-ui/package.json` 对齐；Phase 9 已打 `v0.9.0`；Phase 10 已打 `v0.10.0`；Phase 11 已打 `v0.11.0`；Phase 12 已打 `v0.12.0`；Phase 13 已打 `v0.13.0`；Phase 18 后发布 `v0.14.0`；Phase 19 后发布 `v0.15.0`；Phase 20 后发布 `v0.16.0`；Phase 22 后发布 `v0.17.0`；Phase 24.1 后发布 `v0.18.1`；Phase 26 后发布 `v0.19.0`；Phase 27 后发布 `v0.20.0`；G4 通过后打 `phase-4-done`（版本 tag 以当时 `package.json` 为准）。
- 决策 tag：如 `adr-001-accepted`，标记关键架构结论。
- 提交信息：`type(scope): summary`（feat/fix/docs/chore/research/spike）。
- 大阶段开始前从 `main` 切分支；每个阶段结束即合回，不累积多个阶段。
