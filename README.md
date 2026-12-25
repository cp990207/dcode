# dcode

个人用编码 harness（coding harness）开发项目。

目标：以 **ZCode 的 Agent 核心** 为底座，采用 **DSH（DeepSeek Harness）风格的 UI 交互与信息展示**，做一个自己日常使用、可持续演进的编码工作台。

> **当前状态：Phase 0/1/2/3 已通过 Gate（tag `phase-3-done`）；Phase 4 工程完成（dogfooding 至 2026-12-17）；Phase 5/6/7/8/9/10/11/12/13/14/15/16/17 已收口；Phase 18 对话内容宽度修复已收口；Phase 19 状态栏信息与运行态已发布 `0.15.0`；Phase 20 会话面板、上下文洞察与任务摘要已发布 `0.16.0`；Phase 21 实时 Token 速率、Phase 21.1 阻塞交互、Phase 21.2 详情布局与 Phase 22 MiniMax 套餐新模型适配已合入 `0.17.0`；Phase 23 工具运行态、Phase 24 UI 视觉与交互现代化与 Phase 24.1 披露/浮层修复已正式发布 `0.18.1`；Phase 25 安全工具并发与 Phase 26 三栏 UI 改版已随 `0.19.0` 发布；Phase 27 无工作区对话与模型自主网页搜索已随 `0.20.0` 发布；Phase 28 ZCode 4.2.0 内核升级与五分钟打包验证随 `0.21.0` 发布；Web 与桌面均可运行**
> 架构：ZCode Agent 核心 + DSH 风格 UI（[ADR-001](docs/adr/ADR-001-integration-architecture.md)、[ADR-002](docs/adr/ADR-002-ui-integration.md)、[ADR-005](docs/adr/ADR-005-electron-desktop-shell.md)、[ADR-006](docs/adr/ADR-006-desktop-startup-storage-isolation.md)）。
> Phase 4 计划：[plans/phase-4-stability.md](plans/phase-4-stability.md)；Phase 5：[plans/phase-5-uiux.md](plans/phase-5-uiux.md)；Phase 6：[plans/phase-6-polish.md](plans/phase-6-polish.md)；Phase 7：[plans/phase-7-composer.md](plans/phase-7-composer.md)；Phase 8：[plans/phase-8-composer-modes.md](plans/phase-8-composer-modes.md)；Phase 9：[plans/phase-9-desktop.md](plans/phase-9-desktop.md)；Phase 10：[plans/phase-10-ergonomics.md](plans/phase-10-ergonomics.md)；Phase 11：[plans/phase-11-provider-config.md](plans/phase-11-provider-config.md)；Phase 12：[plans/phase-12-provider-ux.md](plans/phase-12-provider-ux.md)；Phase 13：[plans/desktop-startup-workspace-isolation.md](plans/desktop-startup-workspace-isolation.md)；Phase 18：[plans/phase-18-conversation-width.md](plans/phase-18-conversation-width.md)；Phase 19：[plans/phase-19-statusbar.md](plans/phase-19-statusbar.md)；Phase 20：[plans/phase-20-session-insights.md](plans/phase-20-session-insights.md)；桌面运行：[docs/desktop-runbook.md](docs/desktop-runbook.md)；视觉基线：[docs/visual-baseline.md](docs/visual-baseline.md)；详细完成矩阵与限制见 [docs/status-report.md](docs/status-report.md)。
> Phase 21–22：[实时 Token 速率](plans/phase-21-statusbar-token-rate.md)、[阻塞交互修复](plans/phase-21-1-blocking-interactions.md)、[MiniMax 套餐模型目录](plans/phase-22-minimax-plan-models.md)、[0.17.0 发布说明](docs/release-0.17.0.md)。
> Phase 23–24：[工具长时间运行可感知性](plans/phase-23-tool-liveness.md)、[UI 视觉与交互现代化](plans/phase-24-ui-modernization.md)、[Cheso 设计调研](docs/research/ui-modernization-2026-12-21.md)、[0.18.1 发布说明](docs/release-0.18.1.md)。
> Phase 25–26：[安全工具并发](plans/phase-25-safe-tool-concurrency.md)、[UI 精细化与紧凑密度](plans/phase-26-ui-refinement.md)、[0.19.0 发布说明](docs/release-0.19.0.md)。
> Phase 27：[对话与网页搜索](plans/phase-27-chat.md)、[模型自主网页搜索 ADR-014](docs/adr/ADR-014-model-driven-web-search-tool.md)、[0.20.0 发布说明](docs/release-0.20.0.md)。
> Phase 28：[ZCode 4.2.0 内核升级与打包验证](plans/zcode-4.2.0-upgrade.md)、[ADR-015](docs/adr/ADR-015-zcode-4.2.0-runtime-upgrade.md)、[ADR-016](docs/adr/ADR-016-five-minute-package-verification.md)、[0.21.0 发布说明](docs/release-0.21.0.md)。

## 运行 dcode（Web）

```bash
bash scripts/build-dcode-ui.sh   # 同步并构建 UI
bash scripts/start-dcode.sh      # ZCode Server 直接托管 dcode UI
# 打开 http://127.0.0.1:3030
```

更多说明：[运行手册](docs/runbook.md)。

## 运行 dcode（桌面端）

```bash
bash scripts/build-desktop.sh    # UI → Server/CLI desktop-agent → 桌面壳 → staging → zip/nsis/portable
# 产物：release/
#   win-unpacked/dcode.exe / dcode-0.21.0-portable.exe / dcode-0.21.0-win-x64.exe / dcode-0.21.0-win-x64.zip
```

桌面端自包含（便携 Node + Server + runtime host + UI），不要求预装 Node/ZCode。0.21.0 延续 ZIP 直接展开与单个高优先级 Electron 启动提示；splash 原生窗口与页面外层透明，只显示一张初始化卡片。workspace 与 UI 偏好保存到 `%APPDATA%\dcode\ui-storage.json`；ZCode Provider、会话/用量库与桌面 HOME 全部隔离到 dcode 数据目录。详见 [桌面运行手册](docs/desktop-runbook.md)。

## 0.17.0 发布

- 状态栏新增实时输出 TPS、TTFT、停顿与空闲精确请求指标；长文本详情行在桌面和 390px 下保持紧凑。
- 修复完全访问下 `ExitPlanMode` / `AskUserQuestion` 无操作入口，以及窄屏侧边栏遮挡审批按钮。
- 新增 MiniMax「套餐模型目录」，可在创建 Provider 时或编辑器里补齐 `DeepSeek-Flash` / `MiniMax-M4-Highspeed`，模型写入个人 Provider 配置。
- 完整范围、产物哈希与验收证据见 [0.17.0 发布说明](docs/release-0.17.0.md)。

## 0.18.1 UI 视觉与交互现代化

- 参考 Cheso 设计稿引入冷调石墨灰表面、发丝边框、薄荷绿/蓝紫语义色与 12px 卡片。
- 新增滑动页签、输入焦点上浮、侧栏平滑折叠、工具/思考高度动画、工具成功一次高亮与复制/回到底部反馈。
- 修复工具组、工具卡与思考关闭时的整块回闪，并统一模型/模式菜单、确认框、侧栏右键菜单和工作区对话框的浮层定位。
- 保留 Phase 23 工具真实状态、现有信息架构和明暗主题；支持 reduced motion。
- 计划与设计说明见 [Phase 24 计划](plans/phase-24-ui-modernization.md) 和 [设计调研](docs/research/ui-modernization-2026-12-21.md)。
- 源码验收：UI 70 文件 / 536 单测、构建、smoke 60fps、UX 逐帧、视觉 96、Lint 0 error、架构与核心边界通过；详见 [Phase 24 Gate](docs/phase-24-gate.md)。
- 桌面验收：七项回归 7/7、打包成品计划审批、浮层几何与披露逐帧验收通过；产物见 [0.18.1 发布说明](docs/release-0.18.1.md)。
- 正式发布：已合并 `main` 并创建 `v0.18.1` / `phase-24-done` tag；[GitHub Release](https://github.com/cp990207/dcode/releases/tag/v0.18.1) 已上传 ZIP、NSIS 与 portable。

## 0.19.0 三栏 UI 改版与安全工具并发

- 新增 Code / 对话 / 工作三模式栏、品牌标识、详情抽屉、`@` 文件引用、快速开始与命令中心；旧菜单迁移到设置，桌面移除常驻菜单并接自定义窗口控制。
- Phase 26.3 收敛为 60px 模式栏、240px 可拖动侧栏、42px 顶栏、24px 状态栏与 780px 首页内容列；快速开始三个按钮在同一行等宽铺满，窄屏降级为单列。
- Phase 25 在 ADR 批准下把已有 Bash 动态只读结论接入核心 scheduler；满足权限与 hook 安全边界的前台只读调用同组并行，其他场景保守串行。
- 构建链新增运行时哈希复用、UX 场景选择、portable 解压缓存与验证证据账本，减少重复构建和验收成本。
- UI 84 文件 / 623 单测、完整 UX、96 张视觉基线、真实会话 smoke、桌面七项与打包成品验收通过；详见 [0.19.0 发布说明](docs/release-0.19.0.md)。
- 正式发布：已合并 `main` 并创建 `v0.19.0` / `phase-26-done` tag；[GitHub Release](https://github.com/cp990207/dcode/releases/tag/v0.19.0) 已上传 ZIP、NSIS 与 portable。

## 0.21.0 ZCode 4.2.0 内核升级与打包验证提速

- 运行内核与参考基线统一升级到 ZCode 4.2.0（`82a618d43999`），保留只读 Bash 安全并发（ADR-010）与插件构建复用（ADR-011，补 `PREBUILT` 保守分支）。
- 新增日常打包验证 `verify.mjs --profile package`（`desktop` 同义）：一次 `dir` 打包 + win-unpacked 快速桌面回归 + 预算内相关 E2E，默认预算 300s；修复 `merge` 白压三种安装包与重复单测问题，`release` 保留完整发布矩阵。
- 工作区依赖锁文件基线入库到 `workbench/lockfile/` 并按参考锁哈希对齐；新增冻结安装 stamp、宿主环境隔离（`scripts/clean-env.sh`）与本地 `dir` 证据产物哨兵校验。
- 计划与决策见 [ADR-015](docs/adr/ADR-015-zcode-4.2.0-runtime-upgrade.md) / [ADR-016](docs/adr/ADR-016-five-minute-package-verification.md)，产物与验收见 [0.21.0 发布说明](docs/release-0.21.0.md)。

## 0.20.0 对话与模型自主网页搜索

- 对话模式（`Ctrl+2`）正式接入独立无工作区聊天：独立会话存储、流式输出、历史/草稿持久化、引用编号与来源抽屉，不调用 Code Agent。
- 网页搜索按 [ADR-014](docs/adr/ADR-014-model-driven-web-search-tool.md) 改为当前对话模型的 `web_search(query)` 函数工具调用：「自动」由模型结合上下文自主决定是否检索与检索词，不再用本地关键词正则触发，也不再默认逐次弹窗确认。
- 搜索 Key 与 Code Provider 解耦，按服务以 `safeStorage`/DPAPI 密文保存；支持 DeepSeek（默认）与智谱，保留「自动 / 始终 / 关闭」三档、可选「每次搜索前让我确认检索词」开关和「不要联网」硬保护。
- 计划与决策见 [Phase 27 计划](plans/phase-27-chat.md) 和 [ADR-012](docs/adr/ADR-012-workspace-free-chat.md) / [ADR-013](docs/adr/ADR-013-standalone-search-credentials.md) / [ADR-014](docs/adr/ADR-014-model-driven-web-search-tool.md)；产物与验收见 [0.20.0 发布说明](docs/release-0.20.0.md)。

## 目录导航

| 目录 | 用途 | 入库策略 |
| --- | --- | --- |
| `docs/` | 项目章程、调研笔记、架构文档、ADR 决策记录 | 全部入库 |
| `plans/` | 路线图与各阶段执行计划 | 全部入库 |
| `progress/` | 当前进度、下一步、阻塞项 | 全部入库 |
| `experience/` | 问题与解决方案经验库（踩坑记录） | 全部入库 |
| `references/` | 上游参考源码（浅克隆） | 仅 `README.md` / `LOCK.md` 入库 |
| `workbench/` | 自研代码工作台 | 全部入库 |
| `artifacts/` | 产物：原型、截图、构建输出、实验数据 | 默认不入库 |
| `scripts/` | 环境检查、参考仓同步等辅助脚本 | 全部入库 |

## 快速开始

```bash
bash scripts/doctor.sh              # 环境体检（工作副本/构建/runtime host/数据/端口）
bash scripts/start-dcode.sh         # 启动；默认日志落盘 + 运行清单
bash scripts/status-dcode.sh        # 运行状态 + 健康检查
bash scripts/stop-dcode.sh          # 停止并释放端口
bash scripts/healthcheck.sh         # 服务启动后检查 API/UI/版本（默认 3030）
bash scripts/backup-data.sh         # 备份会话/配置（含 Key，归档在 gitignored 目录）
bash scripts/restore-data.sh <归档> # 校验并恢复（默认需要确认）
bash scripts/check-env.sh           # 检查本机工具链与参考仓状态
bash scripts/update-references.sh   # 拉取/更新参考源码，并重建 references/LOCK.md
bash scripts/rehearse-upgrade.sh    # 无网络升级流水线演练
bash scripts/e2e-smoke.sh           # 跨进程冒烟：mock LLM + 隔离 Server + 本机浏览器
bash scripts/e2e-ux.sh              # UX E2E：目录选择/归档/工作区/设置/输入/上下文/模型
bash scripts/e2e-provider.sh        # Provider E2E：空数据首启/自定义端点/思考/测试连接/编辑
bash scripts/e2e-visual.sh          # 视觉基线：96 张确定性截图（像素比较 + AA 容差）
bash scripts/test-desktop.sh       # 桌面专项：工程契约/staging/生命周期/win-unpacked/portable/workspace 持久化/元数据隔离
bash scripts/e2e-resilience.sh      # 崩溃兜底 + 断线重连 + 会话恢复
```

## 参考版本

四个上游仓库的 commit 固定记录在 [references/LOCK.md](references/LOCK.md)：

- [zai-org/ZCode](https://github.com/zai-org/ZCode) — Apache-2.0
- [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) — MIT
- [better-er/dsh-live-token-stats](https://github.com/better-er/dsh-live-token-stats) — MIT（实时 Token 窗口、停顿与 density 回退语义；未复制 BPE 词表或 Host 代码）
- [zai-org/zcode-plugins](https://github.com/zai-org/zcode-plugins) — Apache-2.0
- [cordiverse/cordis](https://github.com/cordiverse/cordis) — MIT

## 工作原则

1. **阶段门控**：每个 Phase 有明确退出标准，评审通过才进入下一阶段。
2. **决策留痕**：架构选择写入 `docs/adr/`，不用口头结论推进。
3. **参考源码只读**：`references/` 下的代码不修改；我们的实现只放在 `workbench/`。
4. **经验沉淀**：踩坑当天记录到 `experience/log.md`（现象 / 根因 / 解决 / 预防）。
5. **小步提交**：Conventional Commits；阶段结束打 tag。
6. **上游可跟进**：锁定 commit，适配层保持薄，定期同步窗口。

## 文档入口

- 项目章程：[docs/charter.md](docs/charter.md)
- 状态报告（完成矩阵/限制）：[docs/status-report.md](docs/status-report.md)
- 运行手册：[docs/runbook.md](docs/runbook.md)
- 升级手册：[docs/upgrade-runbook.md](docs/upgrade-runbook.md)
- 核心边界：[docs/core-boundary.md](docs/core-boundary.md)
- 视觉基线：[docs/visual-baseline.md](docs/visual-baseline.md)
- 主执行计划：[plans/master-execution-plan.md](plans/master-execution-plan.md)
- 架构决策：[ADR-001](docs/adr/ADR-001-integration-architecture.md)、[ADR-006 桌面启动/存储/隔离](docs/adr/ADR-006-desktop-startup-storage-isolation.md)
- Phase 13 计划：[plans/desktop-startup-workspace-isolation.md](plans/desktop-startup-workspace-isolation.md)
- 路线图：[plans/roadmap.md](plans/roadmap.md)
- Phase 0 计划：[plans/phase-0-research.md](plans/phase-0-research.md)
- Phase 1 计划：[plans/phase-1-mvp.md](plans/phase-1-mvp.md)
- Phase 2 计划：[plans/phase-2-capabilities.md](plans/phase-2-capabilities.md)
- Phase 3 计划：[plans/phase-3-polish.md](plans/phase-3-polish.md)
- Phase 4 计划：[plans/phase-4-stability.md](plans/phase-4-stability.md)
- Phase 4 G4 预验收：[docs/phase-4-gate.md](docs/phase-4-gate.md)
- Phase 5 UI/UX 计划：[plans/phase-5-uiux.md](plans/phase-5-uiux.md)
- Phase 5 G5：[docs/phase-5-gate.md](docs/phase-5-gate.md)
- Phase 6 G6：[docs/phase-6-gate.md](docs/phase-6-gate.md)
- Phase 7 G7：[docs/phase-7-gate.md](docs/phase-7-gate.md)
- Phase 8 G8：[docs/phase-8-gate.md](docs/phase-8-gate.md)
- Phase 9 计划：[plans/phase-9-desktop.md](plans/phase-9-desktop.md)
- Phase 9 G9：[docs/phase-9-gate.md](docs/phase-9-gate.md)
- Phase 10 计划：[plans/phase-10-ergonomics.md](plans/phase-10-ergonomics.md)
- Phase 10 G10：[docs/phase-10-gate.md](docs/phase-10-gate.md)
- 桌面运行手册：[docs/desktop-runbook.md](docs/desktop-runbook.md)
- 当前进度：[progress/status.md](progress/status.md)
- dogfooding 记录：[progress/dogfooding.md](progress/dogfooding.md)
- 0.17.0 发布说明：[docs/release-0.17.0.md](docs/release-0.17.0.md)
- Phase 22 Gate：[docs/phase-22-gate.md](docs/phase-22-gate.md)
- Phase 24 计划：[plans/phase-24-ui-modernization.md](plans/phase-24-ui-modernization.md)
- Phase 24 调研：[docs/research/ui-modernization-2026-12-21.md](docs/research/ui-modernization-2026-12-21.md)
