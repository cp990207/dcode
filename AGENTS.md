# AGENTS.md — dcode 工作区约定

面向在本仓库工作的 AI Agent（包括 ZCode 自身）。

## 当前阶段

**Phase 28 ZCode 4.2.0 内核升级与五分钟打包验证（2026-12-25，随 `0.21.0` 发布，ADR-015/016）**：运行工作副本 `workbench/.work/zcode` 与 `references/zcode`、LOCK 统一升级至 ZCode 4.2.0（`82a618d43999`），`chore/reference-snapshots-4.2.0` 已合入；Phase 28 升级工程阶段保持 `0.20.0`；随后按用户批准升级产品版本至 `0.21.0` 并随完整 release 门禁发布正式安装包。ADR-010 并发补丁语义不变并按 4.2.0 重生成零偏移 diff 与精确哈希（补齐权限规则读取失败 fail-closed 测试命中），ADR-011 增加 `ZCODE_DESKTOP_AGENT_PREBUILT !== "1"` 保守分支。新增版本化 `workbench/lockfile/`（`scripts/core-lockfile.mjs` 绑定参考锁哈希，跨版本绝不复制旧工作副本 lockfile）与 `workspace-install.mjs` 安装 stamp（变更未命中时跳过重复 `pnpm install`）。新增日常打包验证 `verify.mjs --profile package`（`desktop` 同义，默认预算 300s、顺延显式记录），`merge` 改为 `dir` 构建 + 契约单测去重，`release` 保留完整矩阵；`scripts/clean-env.sh` 供 WorkBuddy 终端手动 bash 脚本前清理宿主环境。旧 4.0.0 工作副本保留在 gitignored 的 `workbench/.work/zcode.prev-*` 供回滚。计划 [plans/zcode-4.2.0-upgrade.md](plans/zcode-4.2.0-upgrade.md)，决策 [ADR-015](docs/adr/ADR-015-zcode-4.2.0-runtime-upgrade.md) / [ADR-016](docs/adr/ADR-016-five-minute-package-verification.md)。

**Phase 27 对话与模型自主网页搜索（2026-12-25，随 `0.20.0` 发布）**：对话模式接入独立无工作区聊天（ChatService/ChatStore、三协议流式、独立聊天历史与来源快照，不调用 Code Agent）；搜索 Key 按服务独立以 `safeStorage`/DPAPI 加密保存（ADR-013）。按 ADR-014 将自动联网改为当前对话模型的 `web_search(query)` 函数工具决策（支持 OpenAI Chat / Responses / Anthropic Messages 工具调用），移除本地关键词正则门禁与默认确认弹窗，新增 `confirmBeforeSearch`（默认 false），保留「自动 / 始终 / 关闭」与「不要联网」硬保护。用户以真实 DeepSeek Search Key 实测确认功能正常并批准合并发布。产品构建提交 `17a8960`，annotated tag `phase-27-done` / `v0.20.0`。计划 [plans/phase-27-chat.md](plans/phase-27-chat.md)，发布说明 [docs/release-0.20.0.md](docs/release-0.20.0.md)。注：Phase 27 发布时并行任务更新的 ZCode 4.2.0 参考快照已在 Phase 28 完成运行副本对齐（原参考封存分支已合入）。

**Phase 13 已收口（启动、工作区与元数据隔离，v0.13.0）**：portable 解压 splash + ZIP 直接展开、Electron 阶段启动页、Server/splash 并行、传输就绪即 connected；主进程 `ui-storage.json` 稳定保留 workspace/会话/布局；ZCode Provider、凭据、CLI 会话/用量库与桌面专属 HOME 全部隔离。分支 `fix/desktop-startup-workspace-isolation`，计划 [plans/desktop-startup-workspace-isolation.md](plans/desktop-startup-workspace-isolation.md)，决策 [ADR-006](docs/adr/ADR-006-desktop-startup-storage-isolation.md)，调研 [docs/research/desktop-startup-workspace-isolation-2026-12.md](docs/research/desktop-startup-workspace-isolation-2026-12.md)。portable 解压 50.0s → 6.82s，双击到可用 59.4s → 10.34s（同版本多次 6.82–13.65s）；portable 体积增至约 184.8 MiB。独立验收 `passed=true`，已合并 `main` 并打 `v0.13.0`。**Phase 12 已收口（模型与 Provider 设置交互复刻）**：按 DSH Models 设置隐藏 ZCode 账户/内置 Provider、模板创建只填 API Key、自定义 Provider 才要求协议/端点/模型、已保存 Key 更换/清除、模型行折叠、单 Provider 展开；分支 `phase/12-provider-ux` 已合并 `main`（tag `p12-start` / `p12-done` / `phase-12-done` / `v0.12.0`），产品版本 `0.12.0`；Gate [docs/phase-12-gate.md](docs/phase-12-gate.md)。计划 [plans/phase-12-provider-ux.md](plans/phase-12-provider-ux.md)，审计 [docs/research/provider-settings-ux-2026-12.md](docs/research/provider-settings-ux-2026-12.md)。桌面工程优化已通过独立验收并合并 `main`（包体、构建一致性与测试可复现性）。Phase 11 已收口（Provider 自由配置与桌面主题；tag `p11-start` / `p11-done` / `phase-11-done` / `v0.11.0`）。Phase 10 已收口（`/` 命令面板、Provider 常用模板、连接降噪、IME/输入框/滚动；tag `p10-start` / `p10-done` / `phase-10-done` / `v0.10.0`）。Phase 8、Phase 9 已收口并合并 `main`（tag `p8-done`/`phase-8-done`、`p9-done`/`phase-9-done`、产品 `v0.9.0`）；G4 时间门控（2026-12-17）继续。Phase 7（tag `p7-done`）、Phase 6（`p6-done`）、Phase 5（`p5-done`）、Phase 4（工程完成，dogfooding 至 2026-12-17）已收口；Phase 0/1/2/3 已通过 Gate（`phase-3-done`）。

**Phase 26 三栏 UI 改版与紧凑密度（2026-12-24，随 `0.19.0` 发布）**：新增 Code/对话/工作模式栏、品牌 SVG/桌面图标、详情抽屉、`@` 文件引用、快速开始与命令中心；旧菜单迁入设置，桌面接自定义窗口控制。Phase 26.3 将模式栏/侧栏/顶栏/底栏收敛为 60/240/42/24px，首页内容列 780px、Composer 120px；快速开始三个按钮在同一行等宽铺满，390px 单列。三模式草稿独立持久化，对话/工作明确未接入且不调用 Code。UI 84 文件 / 623 单测、完整 UX、6 尺寸 × 3 DPR、视觉 96、smoke 60fps、桌面七项与独立验收通过。计划 [plans/phase-26-ui-refinement.md](plans/phase-26-ui-refinement.md)，Gate [docs/phase-26-ui-refinement-gate.md](docs/phase-26-ui-refinement-gate.md)，发布说明 [docs/release-0.19.0.md](docs/release-0.19.0.md)。产品构建提交 `2435b96`，annotated tag `phase-26-done` / `v0.19.0`，正式桌面包已发布到 [GitHub Release](https://github.com/cp990207/dcode/releases/tag/v0.19.0)。发布收尾清理约 5.16 GiB 可再生产物，删除 18 个已合并本地分支与 2 个远端分支，仅保留 `main`。

**Phase 23 工具长时间运行的可感知性（2026-12-18，已收口，随 Phase 24.1 合并 `main`）**：修正工具组把 `inputStreaming` 全部计为运行中的语义，区分输入中、等待开始、审批、正在启动、执行、等待结果与后台运行；新增真实活跃计时、Bash 有界尾部、MCP 真实 progress、诚实超时边界、陈旧提醒、断线待确认、后台输出查询与两按停止。复用 V4 时钟校准、`backgroundWorks`、`backgroundBashOutputV4` 与 `cancelBackgroundWork`，核心零修改。计划 [plans/phase-23-tool-liveness.md](plans/phase-23-tool-liveness.md)，调研 [docs/research/tool-liveness-ux-2026-12-18.md](docs/research/tool-liveness-ux-2026-12-18.md)，Gate [docs/phase-23-gate.md](docs/phase-23-gate.md)。UI 69 文件 / 532 单测、构建、smoke、UX 连续两次（含 390px）、视觉 88 张、真实长 Bash E2E、Lint 0 error 与核心边界通过；独立验收 `passed=true`；已随 Phase 24.1 合并 `main`，未单独创建 Phase 23 tag。

**Phase 24 UI 视觉与交互现代化（2026-12-21，已收口，独立验收 `passed=true`）**：参考用户认可的 Cheso 设计稿，保留现有信息架构与 Phase 23 工具真实状态，新增冷调石墨灰表面、薄荷绿/蓝紫语义色、12px 卡片、滑动页签、输入焦点上浮、侧栏平滑折叠、工具/思考披露动画、工具成功一次高亮与 reduced motion 降级。新增最终样式层 `styles-modern.css` 与 `AnimatedDisclosure`，不修改核心、V4、Server API 或桌面生命周期。UI 70 文件 / 535 单测、构建、smoke 60fps、UX、视觉 96、Lint 0 error、架构、核心边界、桌面七项、打包成品交互与独立验收通过；已推送 `phase/23-tool-liveness` 与 `phase/24-ui-modernization`。计划 [plans/phase-24-ui-modernization.md](plans/phase-24-ui-modernization.md)，调研 [docs/research/ui-modernization-2026-12-21.md](docs/research/ui-modernization-2026-12-21.md)，Gate [docs/phase-24-gate.md](docs/phase-24-gate.md)，发布说明 [docs/release-0.18.0.md](docs/release-0.18.0.md)。Phase 24 产品版本为 `0.18.0`，随后由 Phase 24.1 升级为 `0.18.1`。

**Phase 24.1 披露与浮层交互修复（2026-12-21，已正式发布 `0.18.1`，独立验收 `passed=true`）**：修复工具组/工具卡/思考关闭时 WAAPI 终态回退造成的整块回闪，关闭动画保持零高度/透明度到卸载；新增 `OverlayPortal`，统一模型/模式菜单、确认框、侧栏右键菜单与工作区对话框的视口定位，并补浮层动画锚点跟踪。UI 70 文件 / 536 单测、构建、UX 逐帧、视觉 96、Lint 0 error、架构与核心边界通过；桌面七项 7/7，打包成品计划审批、浮层几何与披露逐帧验收通过。调研 [docs/research/ui-disclosure-close-flash-2026-12-21.md](docs/research/ui-disclosure-close-flash-2026-12-21.md)，发布说明 [docs/release-0.18.1.md](docs/release-0.18.1.md)。产品版本 `0.18.1` 已以 `--no-ff` 合并 `main`（合并提交 `bc84c2b`），annotated tag `phase-24-done` / `v0.18.1` 指向该提交；正式桌面包由 `main` 重建并发布到 [GitHub Release](https://github.com/cp990207/dcode/releases/tag/v0.18.1)。发布回归修复提交 `19dbcc8` 已推送 `main`；发布收尾已清理约 8.3 GiB 可再生产物，保留正式桌面包、回滚备份与验收证据。

**Phase 25 安全工具并发（2026-12-21，独立验收 `passed=true`）**：确认 UI 没有串行化工具，根因是 ZCode 将 Bash 静态标记为 `concurrentSafe:false`。按 [ADR-010](docs/adr/ADR-010-safe-tool-concurrency.md) 以版本化核心补丁把已有 Bash 动态只读结论接入 scheduler；无匹配 `PreToolUse` hook 且权限服务有效判定 `allow` 的前台只读 Bash 同组并行，写命令、有效 ask/deny、hook、目录变更、显式后台与规则读取失败保持串行；同组调用禁用自动转后台。UI 折叠摘要支持多执行中。核心补丁由 `workbench/scripts/apply-core-patches.sh` 幂等应用，核心边界只放行精确哈希文件。UI 537 单测、CLI 类型检查、smoke、视觉 96、Lint 0 error、核心边界与升级演练通过。计划 [plans/phase-25-safe-tool-concurrency.md](plans/phase-25-safe-tool-concurrency.md)，调研 [docs/research/tool-concurrency-2026-12-21.md](docs/research/tool-concurrency-2026-12-21.md)，Gate [docs/phase-25-gate.md](docs/phase-25-gate.md)。

**Phase 14 工具调用过程与折叠语义（2026-12-07，已收口）**：修复全局“收起全部”误收起最终结论；按钮改为“展开全部工具 / 收起全部工具”，只控制工具组，单轮 divider 保留整轮折叠；多工具组独立、运行/历史默认策略、状态摘要、当前目标、错误自动展开、IO 复制与窄屏布局已落地。分支 `fix/tool-timeline-collapse` 已合并 `main`，计划 [plans/phase-14-tool-timeline.md](plans/phase-14-tool-timeline.md)，调研 [docs/research/tool-timeline-ux-2026-12-07.md](docs/research/tool-timeline-ux-2026-12-07.md)，Gate [docs/phase-14-gate.md](docs/phase-14-gate.md)。50 文件 / 364 单测、smoke、UX、视觉 60、核心边界与独立验收通过；tag `phase-14-done`；产品版本仍为 v0.13.0。

**Phase 15 思考过程流式展示与排版（2026-12-07，已收口）**：调研 DSH/ZCode 后确认 reasoning 增量链路正常，问题在 150ms 传输帧合并与默认收起的 `<details><pre>` 展示。新增 UI-only rAF reveal、运行态自动展开、衬线排版、限高内部滚动、自动收起与 reduced motion；用户手动控制优先。分支 `fix/reasoning-stream-ux` 已合并 `main`，计划 [plans/phase-15-reasoning-stream.md](plans/phase-15-reasoning-stream.md)，调研 [docs/research/reasoning-stream-ux-2026-12-07.md](docs/research/reasoning-stream-ux-2026-12-07.md)，Gate [docs/phase-15-gate.md](docs/phase-15-gate.md)。52 文件 / 378 单测、smoke、UX、视觉 64、核心边界与独立验收通过；tag `phase-15-done`；产品版本仍为 v0.13.0。

**Phase 16 桌面外壳滚动与启动遮罩（2026-12-07，已收口）**：锁定 `html/body/#root` 与 `.app` 的 document 滚动，长会话只在对话区内部滚动；portable 移除非置顶的 NSIS `BgImage` 解压提示，只保留 Electron splash，并提升到 `screen-saver` always-on-top 层级，显示时重新置顶、聚焦。分支 `fix/desktop-shell-scroll-splash` 已合并 `main`，计划 [plans/phase-16-desktop-shell-scroll-splash.md](plans/phase-16-desktop-shell-scroll-splash.md)，调研 [docs/research/desktop-shell-scroll-splash-2026-12-07.md](docs/research/desktop-shell-scroll-splash-2026-12-07.md)，Gate [docs/phase-16-gate.md](docs/phase-16-gate.md)。UI 52 文件 / 378 单测、契约 9/9、smoke、UX、视觉 64、核心边界、桌面 7/7 与独立验收 `passed=true`；tag `phase-16-done`；产品版本仍为 v0.13.0。

**Phase 17 启动界面单一视觉表面（2026-12-07，已收口）**：确认“双框”不是两个窗口，而是不透明 splash 原生窗口与 HTML 卡片两层表面；splash 改为 `transparent:true` + 零alpha背景，HTML 根/body 透明，只保留一张不透明卡片。分支 `fix/startup-splash-single-surface` 已合并 `main`，计划 [plans/phase-17-startup-splash-single-surface.md](plans/phase-17-startup-splash-single-surface.md)，调研 [docs/research/startup-splash-single-surface-2026-12-07.md](docs/research/startup-splash-single-surface-2026-12-07.md)，Gate [docs/phase-17-gate.md](docs/phase-17-gate.md)。UI 52 文件 / 378 单测、契约 10/10、smoke 60fps、UX、视觉 64、核心边界、桌面 7/7 与 portable 烟测均通过；独立验收 `passed=true`；tag `phase-17-done`；产品版本仍为 v0.13.0。

**Phase 18 对话内容宽度与留白（2026-12-10，已收口）**：根因是 Phase 6 后置 `--content-max:880px` 与正文 `72ch`、工具 `820px`、思考 `76ch` 多层限制叠加。对话、输入区与状态栏统一为 `1440px` 响应式内容列，AI 输出子组件占满同列；保留用户气泡 72%、24px 最小边距与单一滚动所有者。计划 [plans/phase-18-conversation-width.md](plans/phase-18-conversation-width.md)，调研 [docs/research/conversation-width-ux-2026-12-10.md](docs/research/conversation-width-ux-2026-12-10.md)，Gate [docs/phase-18-gate.md](docs/phase-18-gate.md)。UI 55 文件 / 391 单测、构建、smoke 60fps、UX 1280/1600/768 几何断言、视觉 64、类型检查、Lint、架构与核心边界通过；独立验收 `passed=true`；产品版本现为 v0.14.0。

**Phase 19 状态栏信息与运行态（2026-12-10，已发布 `0.15.0`，桌面七项回归与独立验收通过）**：对齐 DSH Activity/Usage/Context 与插件式 Turn 读数，新增运行态、子 Agent、模型/推理/工具/窗口范围明细；统一 portal 浮层与单一打开状态，补齐 390px 降级。计划 [plans/phase-19-statusbar.md](plans/phase-19-statusbar.md)，调研 [docs/research/statusbar-observability-2026-12-10.md](docs/research/statusbar-observability-2026-12-10.md)。UI 56 文件 / 405 单测、构建、smoke 60fps、UX、视觉 68、类型检查、Lint、架构与核心边界通过；Phase 19 发布版本升级为 `0.15.0`。

**Phase 21 状态栏 Token 速率与实时读数（2026-12-16，独立验收 `passed=true`）**：核实 DSH `0.3.0-rc.2` 与 `dsh-live-token-stats@0.4.11`，UI-only 实现 3 秒窗口接收速率估算、TTFT、停顿、官方 usage 校准与空闲精确请求指标；不改 ZCode 核心/V4/Server API。计划 [plans/phase-21-statusbar-token-rate.md](plans/phase-21-statusbar-token-rate.md)，调研 [docs/research/statusbar-live-token-rate-2026-12-16.md](docs/research/statusbar-live-token-rate-2026-12-16.md)，Gate [docs/phase-21-gate.md](docs/phase-21-gate.md)。UI 65 文件 / 471 单测、构建、smoke 60fps、UX、视觉 80、Lint 0 error、核心边界通过。

**Phase 21.1 阻塞交互与授权选择修复（2026-12-17，独立验收 `passed=true`）**：修复 dcode 忽略 V4 `userInput` 导致 `ExitPlanMode` / `AskUserQuestion` 无入口，以及 390px 移动侧边栏盖住审批按钮；合并 `fullAccessOption`，贯通完整 `resolveInteraction` 应答，状态栏补“待回答”。计划 [plans/phase-21-1-blocking-interactions.md](plans/phase-21-1-blocking-interactions.md)，调研 [docs/research/blocking-interactions-2026-12-16.md](docs/research/blocking-interactions-2026-12-16.md)，Gate [docs/phase-21-1-gate.md](docs/phase-21-1-gate.md)。UI 66 文件 / 480 单测、构建、类型检查、Lint 0 error、smoke 60fps、UX（真实 ExitPlanMode + 390px 可点性）、视觉 80、核心边界、桌面 7/7、打包成品闭环与独立验收全部通过。

**Phase 21.2 实时 Token 详情布局优化（2026-12-17，独立验收 `passed=true`）**：针对“请求模型”和“统计口径”换行过多，新增通栏长文本行；标签保持单行、值使用完整 254px 内容宽度。桌面与 390px 下长模型 ID 1 行、统计说明 2 行，无横向溢出。Gate [docs/phase-21-2-gate.md](docs/phase-21-2-gate.md)。UI 67 文件 / 489 单测、构建、smoke、UX、视觉 80、桌面 7/7、打包成品与独立验收通过。

**Phase 22 MiniMax 套餐新模型适配（2026-12-17，已随 `0.17.0` 发布）**：MiniMax M Plan 已开放 `DeepSeek-Flash`（按量端点另有 `MiniMax-M4-Highspeed`），但内置 Provider 配置由上游 CDN 整份下发且核心哈希锁定，不能打补丁；改走核心已开放的 `addPersonalModel`，dcode UI 侧新增「套餐模型目录」按厂商声明的上下文/输出/思考档位写入个人 Provider 配置。创建 Provider 时默认勾选补齐，编辑器提供「套餐新模型」区块逐个/全部添加；上游日后收进模板后条目自动消失。计划 [plans/phase-22-minimax-plan-models.md](plans/phase-22-minimax-plan-models.md)，调研 [docs/research/minimax-plan-model-catalog-2026-12-17.md](docs/research/minimax-plan-model-catalog-2026-12-17.md)，Gate [docs/phase-22-gate.md](docs/phase-22-gate.md)，发布说明 [docs/release-0.17.0.md](docs/release-0.17.0.md)。Phase 22 当时 67 文件 / 488 单测，`0.17.0` 合计 489 单测；构建、类型检查、Lint 0 error、smoke 60fps、Provider/UX E2E、视觉 80、核心边界、桌面七项与打包成品验证通过；零核心改动。顺带修复 E2E 装置：剔除继承的 `ZCODE_SERVER_AUTH_TOKEN`、Edge 单实例转发时改用独立 profile 的 persistent context。

- 产品实现只放在 `workbench/`；ZCode Agent 核心默认只读，经 ADR 批准的补丁放在 `workbench/patches/`。
- 真实模型密钥只写入 gitignored 的 `provider_config.json`，不提交、不写入文档；UI 不回显 Key。
- 验证按阶段和改动面执行，不重复跑同一输入的全量矩阵。先用 `node scripts/verification-plan.mjs --profile <docs|quick|package|desktop|merge|release> --base main` 生成计划；需要自动执行与证据账本时使用 `node scripts/verify.mjs --profile <profile> --base main`，独立验收加 `--owner independent`，强制重跑加 `--fresh`。日常改完代码后的**打包验证**用 `--profile package`（`desktop` 为同义别名）：只做一次 `dir` 打包（不压 zip/nsis/portable、不发布根目录 release）+ win-unpacked 快速桌面回归，默认预算 300s（`--budget-seconds N` 调整、`0` 关闭预算裁剪），放不下的受影响套件会显式列入 `deferred`（顺延≠通过）；`merge` 不做预算顺延、按改动面覆盖；只有正式发布用 `release` 完整矩阵（含三种安装包压缩与 full 桌面/视觉/UX）。决策见 ADR-016。
- UX E2E 默认执行 full；开发中可用 `bash scripts/e2e-ux.sh --scenario <redesign|workspace|composer-model|panels-statusbar|responsive-perf|refinement|chat>`，多个场景用逗号分隔，`--list-scenarios` 查看清单。计划器在 `quick`/`merge`/`package` 中按改动文件选聚焦场景；`release` 仍以 full 为准。
- UI 改动至少跑 `pnpm --filter @dcode/ui test`（在工作副本 `workbench/.work/zcode`）与 `bash scripts/e2e-smoke.sh`；Provider/设置/连接改动追加 `bash scripts/e2e-provider.sh`；侧栏/设置/工作区改动追加对应 UX 场景；视觉改动追加 `bash scripts/e2e-visual.sh`（有意变更后 `--update`）；韧性改动追加 `bash scripts/e2e-resilience.sh`；数据/启动工具改动追加 `bash scripts/test-data-tools.sh` / `bash scripts/test-startup.sh`；涉核心/升级时追加 `bash scripts/verify-core-boundary.sh`、`bash scripts/doctor.sh --deep`。只改 `*.test.ts(x)` / `scripts/*.test.mjs` 时不触发整套打包 E2E（由计划器自动识别）。
- 桌面端手动快速验证使用 `bash scripts/build-desktop.sh dir`（非正式发布设 `DCODE_SKIP_PUBLISH=1`，`dir` 只产 `win-unpacked`、不压缩安装包）+ `bash scripts/test-desktop.sh --fast`；在 `verify.mjs` 计划中契约单测统一由 `pipeline-tests` 跑一次，桌面回归以 `--skip-unit` 去重。发布前才跑 `bash scripts/build-desktop.sh`（默认 zip/nsis/portable）和 `bash scripts/test-desktop.sh` full。UI-only 构建默认按运行时依赖闭包哈希复用 Server/CLI 运行时，冻结安装按 lockfile/manifest 指纹跳过重复 install；需要强制重建时设 `DCODE_FORCE_RUNTIME_BUILD=1`。非正式发布可设 `DCODE_SKIP_PUBLISH=1`，避免复制根目录 `release/`。
- 每个修复只重跑失败用例和受影响面；源码、lockfile、补丁或产物哈希变化时才使旧证据失效。纯文档改动只跑 `git diff --check` 与文档校验，不重跑产品 E2E。
- 独立验收以审 diff、AC→测试映射、断言未削弱和证据哈希为主，只亲跑 3–6 个高风险命令；不得把开发自测已覆盖的同输入命令默认全部重跑。阶段账本必须记录提交/树哈希、命令、退出码、耗时、证据路径和复用来源。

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
- 在 WorkBuddy / CodeBuddy 终端里**手动跑 bash 脚本**（尤其是含 `rm` 清理、核心边界反证、`xargs` 或 mktemp 的脚本）前，先 `source scripts/clean-env.sh` 去除宿主 safe-bin/函数钩子与超大 `CODEBUDDY_MCP_CONFIG`；`node scripts/verify.mjs` 已内置同等子进程环境清理，直接运行即可（见 EXP-0130/0132）。
- 分支卫生：长期只保留 `main` 和正在进行中的任务分支；分支合入 `main` 后用 `git branch -d` 安全删除已合并本地分支（先确认无 worktree 挂载），禁止用 `git branch -D` 强删未合并分支（参考快照封存分支须先真正合并或明确废弃并征得用户同意），删除远端分支前须先征得用户明确确认。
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
