# 当前进度

> 更新时间：2026-12-25（Phase 28 ZCode 4.2.0 内核升级、五分钟打包验证门禁与分支收口完成；Phase 27 已随 `0.20.0` 发布）
> `0.20.0` 发布（2026-12-25）：Phase 27 无工作区对话、独立加密搜索 Key 与 ADR-014 模型自主 `web_search` 工具决策合并 `main` 并发布，产品构建提交 `17a89609aea0ab96706cf359b2c013ef8c267fff`，annotated tag `phase-27-done` / `v0.20.0` 已推送，正式 ZIP/NSIS/portable 已发布到 [GitHub Release](https://github.com/cp990207/dcode/releases/tag/v0.20.0) 与根目录 `release/`。新增 `confirmBeforeSearch`（默认 false）、三协议工具调用、DeepSeek `summary` 证据摘要、「不要联网」硬保护与 `ChatStore` 原子重命名 Windows 锁重试。release 19 项步骤均有 PASS 证据（汇总 `artifacts/release-0.20.0/verification-final.json`），桌面完整回归 8/8 通过；包内 `version.json` 为 `gitBranch=main`、`gitDirty=false`。真实检索由用户实测确认功能正常；未单独出具独立验收代理报告。
> Phase 28 ZCode 4.2.0 内核升级与五分钟打包验证（2026-12-25，[ADR-015](../docs/adr/ADR-015-zcode-4.2.0-runtime-upgrade.md)、[ADR-016](../docs/adr/ADR-016-five-minute-package-verification.md)，[计划](../plans/zcode-4.2.0-upgrade.md)，[审计](../docs/research/zcode-4.2.0-upgrade-and-verification-2026-12-25.md)）：运行副本 `workbench/.work/zcode` 由 4.0.0（`a4b44451`）升级至与参考和 LOCK 一致的 ZCode 4.2.0（`82a618d43999`），`chore/reference-snapshots-4.2.0` 已合入；旧 4.0.0 副本保留在 `workbench/.work/zcode.prev-20261225T031243Z` 供回滚（gitignored，不提交）。产品版本仍为 `0.20.0`，未覆盖根目录正式 `release/`（`dir` 构建均 `DCODE_SKIP_PUBLISH=1`）。核心补丁：ADR-010 语义逐行不变并按 4.2.0 重生成零偏移补丁与精确哈希，补正筛选正则使权限规则读取失败 fail-closed 用例必跑（13/13 新增并发用例实测命中）；ADR-011 增加 `ZCODE_DESKTOP_AGENT_PREBUILT !== "1"` 保护并新增 PREBUILT 反证与 9 插件清单相等契约测试。新增版本化 `workbench/lockfile/`（绑定参考锁与 dcode manifest 哈希，跨版本以新参考锁为底重算，绝不复制旧工作副本 lockfile）与 `workspace-install.mjs` 安装 stamp（命中时 ~0.13s 跳过 install）。验证精简：新增 `package` profile（`desktop` 同义，默认 300s 预算、顺延显式入报告 `deferredSteps`）；修复 `merge` 漏传 `dir` 白压 zip+nsis+portable（324s）的问题、`ui-typecheck` 与 build 内 `tsc --noEmit` 重复以及契约单测双跑；计划器纯函数化、步间指纹改为共享 stat-token 复用内容哈希（步间开销约 0.5s/步）；本地 `dir`/`--fast` 证据复用加产物哨兵校验，压缩安装包与发布仍默认 fresh；内置 WorkBuddy 子进程环境清理并提供 `scripts/clean-env.sh`。实测（ZCode 4.2.0 主工作副本）：典型 UI 改动 `package --fresh`（8 步全执行、0 复用）**291.3s（4 分 51 秒）全 PASS**；本分支 `merge`（12 步全执行）**398.8s（6 分 39 秒）全 PASS**（上次 Phase 27 merge 账本为 784.1s，降约 49%）。核心边界及反证自测、`doctor --deep`（19 OK/0 FAIL）、UI tsc 与 690 单测、桌面构建契约 29、`pipeline-tests` 并集（30.7s 内全 PASS）、视觉 **108**（未改基线）、Provider、韧性、真实长 Bash liveness、`chat+redesign` UX、`verify-references.sh` 全部通过；定向 oxlint 0 warning/0 error。证据目录 `artifacts/upgrade/20261225T024323Z/`。
> 当前状态：**Phase 0/1/2/3 已通过 Gate；Phase 4 工程项完成（G4 时间条件已满足，待最终收口）；Phase 5/6/7/8/9/10/11/12/13/14/15/16/17 已收口并整合进 `main`；Phase 18 对话内容宽度修复已验证；Phase 19 状态栏信息与运行态已发布 `0.15.0`；归档重复显示修复已升级为 `0.15.1`；Phase 20 已发布 `0.16.0`；Phase 21 实时 Token 速率、Phase 21.1 阻塞交互、Phase 21.2 详情布局与 Phase 22 MiniMax 套餐新模型适配已随 `0.17.0` 发布；Phase 23 工具长时间运行可感知性已随 Phase 24.1 合并 `main`；Phase 24 UI 视觉与交互现代化已收口；Phase 24.1 披露回闪与浮层包含块修复已正式发布 `0.18.1`，独立验收 `passed=true`；Phase 25 安全工具并发独立验收 `passed=true`；Phase 26 三栏 UI 改版与 Phase 26.3 紧凑密度独立验收 `passed=true`，随 `0.19.0` 发布；Phase 27 对话与网页搜索实现完成并支持独立搜索 Key，分支 `phase/27-chat`，真实模型最小请求通过；真实搜索待用户配置 DeepSeek/智谱 Key 后验证**
> Phase 26（2026-12-22，独立验收 `passed=true`）：按用户设计文档新增最左侧 Code/对话/工作模式栏、920px Code 首页、品牌 SVG/桌面图标、详情抽屉、@ 文件引用、快速开始与命令中心；旧文件/编辑/视图/帮助菜单迁移到设置，桌面移除常驻菜单并接自定义窗口控制。三模式草稿与侧栏状态独立持久化；对话/工作明确未接入，不调用 Code。UI 82 文件 / 597 单测、生产构建、完整类型检查、Lint 0 error、架构、核心边界、smoke 60fps、UX、视觉 96、Provider、韧性、长任务工具与桌面七项回归通过；win-unpacked/portable/NSIS/ZIP 已构建，未覆盖正式 release 目录。
> 新会话首页复现修复（2026-12-23，独立验收 `passed=true`）：按用户第二张图修正首页 Composer/上下文/快速开始同宽同左边缘，恢复 196px Composer 与 40/12/56/24px 区块间距；首页输入框和侧栏搜索改为中性焦点，保留会话输入框聚焦反馈及设计稿已有的模式/工作区弱选中。UI 82 文件 / 597 单测、生产构建、redesign + composer-model UX、smoke 60fps、视觉 96、A08 边界回归通过；证据 `artifacts/phase26-home-fix/`。
> Phase 26.2 UI 精细化重构（2026-12-23）：统一冷黑紫 token、Inter/Segoe UI 字体、12–36px 字号与 1.75px 图标；模式栏 80px，侧栏 304px 可拖动 240–380px，搜索上移、归档下沉、操作悬停显示；Composer 17/16px、42px 工具栏与 42×42px 发送/停止按钮，补齐 Enter 发送守卫和空白会话防重复创建。UI 84 文件 / 622 单测、生产构建、完整六场景 UX、smoke 60fps、视觉 96、A08、Lint 0 error、架构 0 violation、桌面 fast 与真实 Electron 三档 DPI 通过；证据 `artifacts/phase26-ui-refinement/`，Gate `docs/phase-26-ui-refinement-gate.md`。
> 首页 Composer 微调（2026-12-23，独立验收 `passed=true`）：按用户反馈将底部工具栏下缘留白由 22px 收紧为 12px，工具栏在 196px 总高内下移约 10px；生产构建、622 单测、redesign/refinement UX、15 组尺寸×DPR 与视觉 96 张通过，证据 `artifacts/phase26-ui-refinement/composer-toolbar-spacing/`。
> 桌面便携预览包（2026-12-23，独立验收 `passed=true`）：按当前源码重建 `dcode-0.18.1-portable.exe`（211,376,634 bytes，SHA-256 `9c4ad55974e98ab75f313976b1015ebe37ddb244a818dc362dc87d59f698c470`）；53 项桌面契约、staging、win-unpacked/portable 启动与成品烟测通过，未覆盖根目录正式 release，交付目录 `artifacts/phase26-ui-refinement/desktop-preview/`。
> 首页密度收敛与便携预览包（2026-12-23，独立验收 `passed=true`）：按用户反馈将 Code 首页内容列收敛为 820px，标题/Logo/Composer 调整为 30/64/176px，正文与占位 15/14px，工具栏与发送按钮 38px，快速开始卡 50px，区块间距 28/8/32px；UI 84 文件 / 622 单测、完整 UX、UX 场景保全 11/11、5 尺寸 × 3 DPR、视觉 96、smoke 60fps、类型检查、Lint 0 error、架构 0 violation、桌面 53 项契约与真实 Electron 三档 DPI 通过。新便携包 211,376,662 bytes，SHA-256 `aa83c3dead3068345284ad4d5194501e958e6d125c59d258178072758b8537cf`，交付目录 `artifacts/phase26-home-density/desktop-preview/`，未覆盖正式 release。
> Phase 26.3 紧凑密度 UI 重构（2026-12-23）：按用户新一轮要求重建尺寸体系，根字号 13px、正文 14px、模式栏 60px、侧栏默认 240px（200–360px 可拖动）、顶栏 42px、底栏 24px、首页内容列 780px、Logo/标题/Composer 40/24/120px、工具栏 28px、发送 32px、快速开始 32px；启用精确暗色 token 与 4px 间距体系，保留三栏、三模式和全部业务能力。UI 84 文件 / 623 单测、生产构建、完整 UX、6 尺寸 × 3 DPR 浏览器矩阵、视觉 96、smoke 60fps、Lint 0 error、架构 0 violation、桌面 53 项契约与 win-unpacked 启动/包烟测、真实 Electron 1366×768 三档 DPI 均通过；证据 `artifacts/phase26-ui-refinement/compact-density/`。
> 快速开始等宽同行（2026-12-24）：三个按钮改为三等分网格，桌面端同一行等宽铺满 780px 内容列、间距 8px，390px 单列间距 10px；UI 84 文件 / 623 单测、6 尺寸 × 3 DPR、390px 几何与视觉 96 张通过，证据 `artifacts/phase26-quick-start-distribution/`。
> `0.19.0` 发布（2026-12-24）：Phase 25 安全工具并发与 Phase 26 三栏 UI 改版合并 `main`，产品构建提交 `2435b96`，annotated tag `phase-26-done` / `v0.19.0`。UI 84 文件 / 623 单测、83 项 pipeline 契约、19 项 release 矩阵、桌面七项、打包成品交互与独立验收通过；正式 ZIP/NSIS/portable 已发布到 [GitHub Release](https://github.com/cp990207/dcode/releases/tag/v0.19.0)。证据 `artifacts/release-0.19.0/verification-final.json`；发布收尾清理约 5.16 GiB 中间产物，并删除 18 个已合并本地分支与 2 个远端分支，仅保留 `main`。
> Phase 27 文档收口（2026-12-24）：[ADR-012](../docs/adr/ADR-012-workspace-free-chat.md) 已接受；核对 DSH `dsh-v0.4.0-alpha.1` @ `e018ed8b99eca2bef24dcd5299146e4e9ab002c4`，确定默认 DeepSeek Search API、显式厂商绑定凭据引用与智谱可选边界。分支 `phase/27-chat`；下一步按 27.0–27.3 完成真实接入、产品验收与 G27，本轮文档不代表产品已交付。
> Phase 27 实现与回归（2026-12-24）：独立 ChatService/ChatStore、三种模型流式协议、DeepSeek/智谱搜索适配器、IPC/启动隔离、无项目 Provider 设置、聊天 UI/历史/草稿/引用/来源抽屉均已落地。UI **91 文件 / 667 单测**（聊天 44）、类型检查、Lint 0 error、架构、核心边界、84 项 pipeline、smoke、Provider、full UX、视觉 **108**、韧性、桌面 fast 与打包聊天 E2E 通过；merge 验证账本 **15/15**，报告 `artifacts/verification/latest.json`。真实模型使用本机 `MiniMax M Plan / DeepSeek-Flash / anthropic-messages` 返回 `DCODE_CHAT_OK`（1560ms）；本机没有合格的 DeepSeek/智谱独立搜索凭据，真实检索保持待验，未用其他厂商 Key 代替。证据 `artifacts/phase27-chat/`。
> Phase 27 独立搜索 Key 与侧栏修复（2026-12-24）：搜索 Key 与 Code Provider 解耦，按服务以 `safeStorage`/DPAPI 密文保存；侧栏普通/归档搜索复用共享 wrapper。UI **93 文件 / 676 单测**、聚焦 chat UX、Provider、smoke 60fps、视觉 **108**、韧性、架构、核心边界、pipeline **85**、桌面 fast、portable 启动与 portable 聊天/凭据重启持久化通过。新 portable `231,430,079` bytes，SHA-256 `6297fc1025b0d08c23b175e7b77469ed9402e59b0cd93d09338e9ebc7dd6c4b3`；真实搜索/AC12 与独立验收仍待完成。证据 `artifacts/phase27-chat/search-ux-fix/verification.json`、`artifacts/phase27-chat/desktop/desktop-chat.json`。
> Phase 27 网页搜索模型自主决策优化（2026-12-24/25，[ADR-014](../docs/adr/ADR-014-model-driven-web-search-tool.md)）：按用户实测反馈去掉 `auto` 的本地关键词正则门禁与默认强制授权弹窗，改为向当前对话模型提供 `web_search(query)` 函数工具（`completeModel` 支持 OpenAI Chat / Responses / Anthropic Messages 非流式工具决策），由模型结合上下文自主决定是否调用并生成查询；`always` 固定检索但优先用模型查询，`off` 不提供工具，用户明确“不要联网”硬保护优先。新增 `confirmBeforeSearch`（默认 false）可选确认开关；DeepSeek `summary` 作为模型证据 `evidence`。UI **93 文件 / 690 单测**、UI/桌面 tsc、oxlint 0 warning/error、视觉 **108**、smoke、聚焦 chat UX、核心边界、架构、脚本单测 25、桌面 `dir` 构建与 fast（58 契约 + 打包聊天/凭据持久化）全部通过。可运行最新成品 `workbench/.work/zcode/apps/dcode-desktop/release/win-unpacked/dcode.exe`（未覆盖根目录 `release/`）。真实 Search API 按次计费与真实账号检索仍需用户在已保存 Key 的应用内实测。
> 验证流水线审计（2026-12-22）：确认主要慢点是桌面运行时全量重建、打包压缩和多层验收重复，而非 597 项单测。新增按改动面/阶段选择的 `verification-plan.mjs`、Server/CLI 哈希复用、单次 server staging、tree hash 复用、桌面 `--fast` 回归和跳过根目录发布选项；同输入 `dir` 构建从 203s 降至 55s（约 -73%），缓存命中后 portable 构建 142s。调研与执行纪律见 [docs/research/validation-pipeline-audit-2026-12-22.md](../docs/research/validation-pipeline-audit-2026-12-22.md)。
> 验证流水线第二轮优化（2026-12-22）：ADR-011 补丁消除 9 个官方插件 runtime 双构建与同平台 Agent 重复 staging，冷 `dir` 构建 203s → 184s；portable package 复用真实解压树，full 解压 4 次 → 2 次；UX 拆为五个可选场景并保留 full/legacy 断言哈希；新增 `verify.mjs` 证据账本与同输入复用。80 项新增集成契约测试通过。
> Phase 23（2026-12-18，已收口）：工具长时间运行反馈已区分输入中/等待开始/审批/执行/等待结果/后台运行，新增真实耗时、Bash 尾部预览、诚实超时边界、后台输出与两按停止；UI 69 文件 / 532 单测、构建、smoke、UX 连续两次（含 390px）、视觉 88 张、真实长 Bash E2E、Lint 0 error 与核心边界通过，独立验收 `passed=true`；已随 Phase 24.1 合并 `main`，未单独创建 Phase 23 tag。
> Phase 24（2026-12-21，已收口，独立验收 `passed=true`）：参考 Cheso 设计稿引入冷调石墨灰表面、薄荷绿/蓝紫语义色、滑动页签、输入焦点上浮、侧栏平滑折叠、工具/思考披露动画与工具成功一次高亮；保留 Phase 23 真实状态，支持 reduced motion。UI 70 文件 / 535 单测、构建、smoke、UX、视觉 96、Lint、核心边界、桌面七项、打包成品交互与独立验收通过，版本升级为 `0.18.0`。
> Phase 24.1（2026-12-21，已正式发布 `0.18.1`，独立验收 `passed=true`）：修复工具组/工具卡/思考关闭终态回退造成的整块回闪，统一 portal 模型/模式菜单、确认框、侧栏右键菜单与工作区对话框，并补浮层动画锚点跟踪。UI 70 文件 / 536 单测、构建、UX 逐帧、视觉 96、Lint 0 error、架构与核心边界通过；桌面七项 7/7，打包成品计划审批、浮层几何与披露逐帧验收通过。发布分支已以 `--no-ff` 合并 `main`，合并提交 `bc84c2b`，annotated tag `phase-24-done` / `v0.18.1` 指向该提交；正式桌面包由 `main` 重建并发布到 [GitHub Release](https://github.com/cp990207/dcode/releases/tag/v0.18.1)。清理约 8.3 GiB 可再生产物，保留正式成品、回滚备份与验收证据。调研 [docs/research/ui-disclosure-close-flash-2026-12-21.md](../docs/research/ui-disclosure-close-flash-2026-12-21.md)，发布说明 [docs/release-0.18.1.md](../docs/release-0.18.1.md)。
> Phase 25（2026-12-21，独立验收 `passed=true`）：前台只读 Bash 动态接入核心 scheduler；写命令、hook、有效 ask/deny、目录变更、显式后台与权限规则读取失败保持串行，同组调用禁用自动转后台。核心补丁幂等应用并校验精确哈希；UI 70 文件 / 537 单测、UI 构建、smoke 60fps、视觉 96、CLI 全量类型检查、核心/根 Lint 0 error、架构、核心边界与无网络升级演练通过。计划 [plans/phase-25-safe-tool-concurrency.md](../plans/phase-25-safe-tool-concurrency.md)，调研 [docs/research/tool-concurrency-2026-12-21.md](../docs/research/tool-concurrency-2026-12-21.md)，决策 [ADR-010](../docs/adr/ADR-010-safe-tool-concurrency.md)，Gate [docs/phase-25-gate.md](../docs/phase-25-gate.md)。
> Phase 27 计划：[plans/phase-27-chat.md](../plans/phase-27-chat.md)；调研：[docs/research/chat-mode-web-search-2026-12-24.md](../docs/research/chat-mode-web-search-2026-12-24.md)；决策：[ADR-012](../docs/adr/ADR-012-workspace-free-chat.md)
> Phase 22：dcode 侧新增「套餐模型目录」，MiniMax M Plan 可补齐 `DeepSeek-Flash`（上下文 1M / 输出 384K / effort low·medium·high·xhigh·max），按量端点另有 `MiniMax-M4-Highspeed`；模型写进个人 Provider 配置，不改核心与内置配置；UI 67 文件 / 488 单测、构建、smoke 60fps、Provider E2E、UX E2E、视觉 80 张、类型检查、Lint 0 error 与核心边界通过。
> Phase 18：对话/输入区/状态栏统一为 `1440px` 响应式内容列，正文/Markdown/代码/表格/工具/思考占满同列；UI 55 文件 / 391 单测、构建、smoke 60fps、UX 1280/1600/768、视觉 64、类型检查、Lint、架构与核心边界通过。
> Phase 19：对齐 DSH 状态栏并新增运行态、子 Agent、模型/推理/工具/窗口范围明细；UI 56 文件 / 405 单测、构建、smoke 60fps、UX（含 390px）、Provider、视觉 68、类型检查、Lint、架构与核心边界通过；Phase 19 发布版本升级为 `0.15.0`。
> 2026-12-10 修复：会话归档成员关系已修正，普通列表按 tasks-index 归档 ID 过滤；UI 57 文件 / 411 单测、构建、UX、smoke 60fps、Lint 与核心边界通过，独立验收 `passed=true`。
> 2026-12-07 修复：新会话模式恢复快照竞态已提交并随 `v0.14.0` 合并 `main`；UI 389 单测、标准构建、smoke / UX / Provider E2E 通过。
> 2026-12-09 修复：桌面包补入官方插件与 bundled-skills，能力页不再全空；MCP 目录 fallback 已补齐；最终产物发布到根目录 `release/`。UI 55 文件 / 391 单测、桌面七项、smoke、UX、核心边界均通过。
> Phase 18 计划：[plans/phase-18-conversation-width.md](../plans/phase-18-conversation-width.md)；调研：[docs/research/conversation-width-ux-2026-12-10.md](../docs/research/conversation-width-ux-2026-12-10.md)；Gate：[docs/phase-18-gate.md](../docs/phase-18-gate.md)
> Phase 19 计划：[plans/phase-19-statusbar.md](../plans/phase-19-statusbar.md)；调研：[docs/research/statusbar-observability-2026-12-10.md](../docs/research/statusbar-observability-2026-12-10.md)；Gate：[docs/phase-19-gate.md](../docs/phase-19-gate.md)
> Phase 20 计划：[plans/phase-20-session-insights.md](../plans/phase-20-session-insights.md)；调研：[docs/research/session-insights-2026-12-14.md](../docs/research/session-insights-2026-12-14.md)
> Phase 20 Gate：[docs/phase-20-gate.md](../docs/phase-20-gate.md)
> Phase 21 计划：[plans/phase-21-statusbar-token-rate.md](../plans/phase-21-statusbar-token-rate.md)；调研：[docs/research/statusbar-live-token-rate-2026-12-16.md](../docs/research/statusbar-live-token-rate-2026-12-16.md)；Gate：[docs/phase-21-gate.md](../docs/phase-21-gate.md)
> Phase 22 计划：[plans/phase-22-minimax-plan-models.md](../plans/phase-22-minimax-plan-models.md)；调研：[docs/research/minimax-plan-model-catalog-2026-12-17.md](../docs/research/minimax-plan-model-catalog-2026-12-17.md)；Gate：[docs/phase-22-gate.md](../docs/phase-22-gate.md)
> Phase 23 计划：[plans/phase-23-tool-liveness.md](../plans/phase-23-tool-liveness.md)；调研：[docs/research/tool-liveness-ux-2026-12-18.md](../docs/research/tool-liveness-ux-2026-12-18.md)；Gate：[docs/phase-23-gate.md](../docs/phase-23-gate.md)
> Phase 21.1 计划：[plans/phase-21-1-blocking-interactions.md](../plans/phase-21-1-blocking-interactions.md)；调研：[docs/research/blocking-interactions-2026-12-16.md](../docs/research/blocking-interactions-2026-12-16.md)
> Phase 17 计划：[plans/phase-17-startup-splash-single-surface.md](../plans/phase-17-startup-splash-single-surface.md)；调研：[docs/research/startup-splash-single-surface-2026-12-07.md](../docs/research/startup-splash-single-surface-2026-12-07.md)
> Phase 16 计划：[plans/phase-16-desktop-shell-scroll-splash.md](../plans/phase-16-desktop-shell-scroll-splash.md)；调研：[docs/research/desktop-shell-scroll-splash-2026-12-07.md](../docs/research/desktop-shell-scroll-splash-2026-12-07.md)；Gate：[docs/phase-16-gate.md](../docs/phase-16-gate.md)
> Phase 15 计划：[plans/phase-15-reasoning-stream.md](../plans/phase-15-reasoning-stream.md)；调研：[docs/research/reasoning-stream-ux-2026-12-07.md](../docs/research/reasoning-stream-ux-2026-12-07.md)；Gate：[docs/phase-15-gate.md](../docs/phase-15-gate.md)
> Phase 14 计划：[plans/phase-14-tool-timeline.md](../plans/phase-14-tool-timeline.md)；调研：[docs/research/tool-timeline-ux-2026-12-07.md](../docs/research/tool-timeline-ux-2026-12-07.md)；Gate：[docs/phase-14-gate.md](../docs/phase-14-gate.md)
> Phase 12 计划：[plans/phase-12-provider-ux.md](../plans/phase-12-provider-ux.md)；审计：[docs/research/provider-settings-ux-2026-12.md](../docs/research/provider-settings-ux-2026-12.md)；Gate：[docs/phase-12-gate.md](../docs/phase-12-gate.md)
> Phase 13 计划：[plans/desktop-startup-workspace-isolation.md](../plans/desktop-startup-workspace-isolation.md)；调研：[docs/research/desktop-startup-workspace-isolation-2026-12.md](../docs/research/desktop-startup-workspace-isolation-2026-12.md)；决策：[ADR-006](../docs/adr/ADR-006-desktop-startup-storage-isolation.md)
> Phase 11 计划：[plans/phase-11-provider-config.md](../plans/phase-11-provider-config.md)；审计：[docs/research/provider-config-2026-12.md](../docs/research/provider-config-2026-12.md)
> Phase 10 计划：[plans/phase-10-ergonomics.md](../plans/phase-10-ergonomics.md)；审计：[docs/research/uiux-ergonomics-2026-12.md](../docs/research/uiux-ergonomics-2026-12.md)
> G4 预验收：[docs/phase-4-gate.md](../docs/phase-4-gate.md)
> 架构：ZCode Agent 核心 + DSH 风格 UI（ADR-001 至 ADR-016）
> 可运行：`bash scripts/start-dcode.sh` → http://127.0.0.1:3030
> 桌面端：`bash scripts/build-desktop.sh` → 根目录 `release/`（含 `manifest.json`）；运行手册 [docs/desktop-runbook.md](../docs/desktop-runbook.md)
> Phase 4 计划：[plans/phase-4-stability.md](../plans/phase-4-stability.md)
> Phase 5 计划：[plans/phase-5-uiux.md](../plans/phase-5-uiux.md)；G5：[docs/phase-5-gate.md](../docs/phase-5-gate.md)
> Phase 6 计划：[plans/phase-6-polish.md](../plans/phase-6-polish.md)；审计：[docs/research/uiux-polish-2026-12.md](../docs/research/uiux-polish-2026-12.md)；G6：[docs/phase-6-gate.md](../docs/phase-6-gate.md)
> Phase 7 计划：[plans/phase-7-composer.md](../plans/phase-7-composer.md)；审计：[docs/research/uiux-composer-2026-12.md](../docs/research/uiux-composer-2026-12.md)；G7：[docs/phase-7-gate.md](../docs/phase-7-gate.md)
> Phase 8 计划：[plans/phase-8-composer-modes.md](../plans/phase-8-composer-modes.md)；审计：[docs/research/uiux-composer-modes-2026-12.md](../docs/research/uiux-composer-modes-2026-12.md)；G8：[docs/phase-8-gate.md](../docs/phase-8-gate.md)
> Phase 9 计划：[plans/phase-9-desktop.md](../plans/phase-9-desktop.md)；决策：[ADR-005](../docs/adr/ADR-005-electron-desktop-shell.md)；Gate：[docs/phase-9-gate.md](../docs/phase-9-gate.md)
> dogfooding：[progress/dogfooding.md](dogfooding.md)

## 2026-12-10 v0.14.0 发布

- 提交：`2675281` 会话快照/MCP fallback、`e90a2fb` 桌面包能力资产与根目录发布、`daad331` Phase 18 对话宽度；合并提交 `cdbe254`。
- 版本：UI 与桌面 package 均为 `0.14.0`，产品阶段为 `Phase 18 · 对话内容宽度与留白`。
- 产物：根目录 `release/` 发布 ZIP（约 197.5 MiB）、NSIS（约 155.5 MiB）、portable（约 201.5 MiB）、win-unpacked 与 SHA-256 清单。
- 验证：UI **55 文件 / 391 单测**；构建、smoke 500 轮 60fps、UX、视觉 64、类型检查、Lint（0 error / 549 既有 warning）、架构、核心边界均通过；桌面 **7/7**，win-unpacked 与 portable 均为 `app=0.14.0 ui=0.14.0`、plugins=11、skills=9、commands=1、mcp=6。
- 启动：win-unpacked `total=3047ms`；portable `extraction=10848ms total=3736ms`，均 `connected=true`。

## 2026-12-09 桌面能力与产物布局修复

- 根因：旧桌面包只复制 `zcode.cjs`，漏掉上游 `glm/packages` 官方插件与 bundled-skills；叠加 ADR-006 私有 HOME 后，Agent 日志中插件、Skill、Command、MCP 全为 0。
- 修复：复用上游 `prepare-agent-node-bundle.mjs`，staging 与 `afterPack` 完整携带 `server/packages`；能力页显式下发用户目录 MCP 配置，兼容 `.agents/mcp.json`。
- 产物：根目录 `release/` 发布 portable、NSIS、ZIP、win-unpacked 与 SHA-256 清单；portable 约 201.5 MiB。
- 验证：UI **55 文件 / 391 单测**；桌面 **7/7**（win-unpacked 与 portable 均 plugins=11、skills=9、commands=1、mcp=6）；smoke 500 轮 60fps；UX、核心边界、发布哈希均通过。
- 文档：[调研](../docs/research/desktop-capabilities-and-release-layout-2026-12-09.md)、[ADR-007](../docs/adr/ADR-007-desktop-bundled-capability-assets.md)、[ADR-008](../docs/adr/ADR-008-root-release-publication.md)。

## 2026-12-10 对话内容宽度修复（Phase 18）

- 用户反馈：AI 对话输出没有占满可用宽度，右侧留下明显空白。
- 根因：Phase 6 后置 `--content-max:880px` 固定内容列；助手正文/Markdown 再限制为 `72ch`，工具组/工具卡为 `820px`，思考过程为 `76ch`，形成多层窄列。
- 修复：内容列统一为 `1440px`，AI 输出子组件使用 `100%` 同列宽；composer/statusbar 改用同一 token；保留用户气泡 72%、24px 最小边距与单一滚动所有者。
- 验证：UI **55 文件 / 391 单测**；构建与 `version.json`；smoke 500 轮 `load=235ms nodes=21590 fps=60`；UX 1280px 内容列 `956px`、1600px `1276px`，正文/Markdown/思考/输入区均占满并对齐，768px 无横向溢出；视觉 **64 张**更新后通过；类型检查、Lint（0 error / 549 既有 warning）、架构与核心边界通过；独立验收 `passed=true`。
- 文档：[计划](../plans/phase-18-conversation-width.md)、[调研](../docs/research/conversation-width-ux-2026-12-10.md)、[Gate](../docs/phase-18-gate.md)、EXP-0086。

## 阶段状态

| 阶段 | 状态 | 备注 |
| --- | --- | --- |
| Phase 0 调研/决策 | ✅ 完成 | G0 通过；tag `phase-0-done` |
| Phase 1 MVP | ✅ 完成 | G1 通过；tag `phase-1-done` |
| Phase 2 能力对齐 | ✅ 完成 | G2 通过；tag `phase-2-done`；跨进程冒烟 `EXIT 0` |
| Phase 3 UI/UX | ✅ 完成 | G3 通过；tag `phase-3-done`；17/17 增量；165 单测 + e2e 冒烟 + 24 张视觉基线 |
| Phase 4 稳定 | 🟡 工程完成，dogfooding | P4-0–P4-5 完成；**最终回归 11/11**；191 单测；doctor 20 OK；e2e smoke + resilience PASS；视觉 24 零差异；最终升级演练 191 单测 + e2e PASS；上游 HEAD 未变化（no-op）；已整合进 `main`（`phase-4-rc`）；G4 时间条件已满足，待最终回归与升级演练 |
| Phase 5 UI/UX 质感 | ✅ 工程完成 | 已整合进 `main`（`phase-4-rc`），tag `p5-done`；工作区树/当前会话归档/设置导航/视觉与交互；205 单测；UX E2E PASS；视觉 24 零差异 |
| Phase 6 细节打磨 | ✅ 工程完成 | 已整合进 `main`（`phase-4-rc`），tag `p6-done`；目录选择器/中性表面/焦点几何/细节巡检；223 单测；**最终回归 10/10**；视觉 24 零差异；doctor 20 OK |
| Phase 7 输入/浮层 | ✅ 工程完成 | 已整合进 `main`（`phase-4-rc`），tag `p7-done`；输入去高亮/上下文浮层/模型两级菜单/关于 0.7.0；236 单测；**最终回归 10/10**；视觉 32 张；doctor 20 OK |
| Phase 8 模式/状态 | ✅ 工程完成 | tag `p8-done` / `phase-8-done`；四档模式/计划折叠/DSH 状态栏/关于 0.8.0；**258 单测**；UX E2E PASS；视觉 48 张；最终回归 10/10 |
| Phase 9 桌面端 | ✅ 工程完成 | tag `p9-done` / `phase-9-done` / `v0.9.0`；Electron 44.7 + 便携 Node 24.23 + 自包含 staging；`zip`/`nsis`/`portable`；11/11 回归 PASS；桌面四项全 PASS |
| Phase 10 输入/模型/启动 | ✅ 已收口 | tag `p10-done` / `phase-10-done` / `v0.10.0`；`/` 命令面板、Provider 常用模板、连接降噪、IME/输入框/滚动；300 单测；UX E2E/视觉 52/桌面 4/4 PASS |
| Phase 11 Provider/主题 | ✅ 已收口 | tag `p11-done` / `phase-11-done` / `v0.11.0`；空 Provider 首启、模板/自定义 Provider、协议/URL/Key/模型/思考、Provider 编辑与测试连接、桌面 `nativeTheme` 主题持久化；331 单测；桌面 4/4 |
| Phase 12 Provider 交互 | ✅ 已收口 | 分支 `phase/12-provider-ux` 已合并 `main`；tag `p12-start` / `p12-done` / `phase-12-done` / `v0.12.0`；账户项下线、模板只填 Key、自定义模型折叠、Key 更换/清除、单展开编辑；339 单测；Provider/UX/smoke×2/视觉 52/韧性/启动/数据/边界/doctor/桌面 4/4 PASS |
| Phase 13 启动/工作区/隔离 | ✅ 已收口 | 分支 `fix/desktop-startup-workspace-isolation` 已合并 `main`；双阶段启动 splash、portable ZIP 展开、稳定 UI 存储、ZCode 元数据隔离；348 单测、桌面 7/7、视觉 52/启动 5/数据 5/类型检查/Lint/doctor PASS；独立验收 `passed=true`；tag `v0.13.0` |
| Phase 14 工具过程/折叠语义 | ✅ 已收口 | 分支 `fix/tool-timeline-collapse` 已合并 `main`；全局工具折叠不再隐藏结论；多工具组独立、状态摘要、错误自动展开、IO 复制与窄屏布局；50 文件 / 364 单测、smoke、UX、视觉 60、核心边界、独立验收 PASS；tag `phase-14-done` |
| Phase 15 思考过程/流式排版 | ✅ 已收口 | 分支 `fix/reasoning-stream-ux` 已合并 `main`；运行态自动展开、rAF 平滑、衬线排版、自动收起与内部滚动；52 文件 / 378 单测、smoke、UX、视觉 64、核心边界、独立验收 PASS；tag `phase-15-done` |
| Phase 16 桌面外壳/启动遮罩 | ✅ 已收口 | 分支 `fix/desktop-shell-scroll-splash` 已合并 `main`；锁定 document 滚动、对话区单一滚动所有者、portable 单 Electron splash、高优先级置顶；UI/契约/smoke/UX/视觉/核心边界/桌面 7×7/独立验收均通过；tag `phase-16-done` |
| Phase 17 启动界面单一表面 | ✅ 已收口 | 分支 `fix/startup-splash-single-surface` 已合并 `main`；透明窗口/透明页面外层/单卡片已实现，UI/契约/smoke/UX/视觉/核心边界/桌面 7×7/独立验收均通过；tag `phase-17-done` |
| Phase 18 对话内容宽度 | ✅ 已收口 | `1440px` 响应式内容列；正文/Markdown/代码/表格/工具/思考同列宽；55 文件 / 391 单测、构建、smoke、UX、视觉 64、类型/Lint/架构/核心边界通过；Phase 18 当时保持 `0.13.0`，`v0.14.0` 发布包含本修复 |
| Phase 19 状态栏信息与运行态 | ✅ 已发布 `0.15.0` | DSH 风格四段式 + 运行态/子 Agent + 窗口范围 + portal 浮层 + 390px 降级；56 文件 / 405 单测、构建、smoke 60fps、UX、视觉 68、类型/Lint/架构/核心边界通过；tag `phase-19-done` / `v0.15.0` |
| Phase 21 状态栏实时 Token 速率 | ✅ 独立验收通过 | 3s 窗口接收速率估算 + TTFT/停顿 + 官方 usage 校准 + 空闲精确请求指标；65 文件 / 471 单测、构建、smoke 60fps、UX、视觉 80、Lint 0 error、核心边界通过 |
| Phase 21.1 阻塞交互与授权选择 | ✅ 独立验收通过 | userInput 面板、fullAccessOption、完整应答、390px 防遮挡；66 文件 / 480 单测、构建、smoke 60fps、UX、视觉 80、Lint 0 error、核心边界、桌面 7/7、打包成品闭环通过 |
| Phase 21.2 实时 Token 详情布局 | ✅ 独立验收通过 | 请求模型/统计口径通栏；67 文件 / 489 单测、构建、smoke、UX、视觉 80、桌面 7/7、打包成品与独立验收通过 |
| Phase 22 MiniMax 套餐新模型 | ✅ 随 `0.17.0` 发布 | 套餐模型目录、个人 Provider 配置补齐、xhigh 档位；67 文件 / 488 单测、构建、smoke、Provider/UX、视觉 80、Lint 0 error、核心边界通过 |
| Phase 23 工具长时间运行可感知性 | ✅ 随 Phase 24.1 合并 `main` | 阶段拆分、真实耗时/输出、诚实超时边界、后台任务与两按停止；69 文件 / 532 单测、构建、smoke、UX×2、视觉 88、真实 Bash、Lint 0 error、核心边界通过；未单独打 tag |
| Phase 24 UI 视觉与交互现代化 | ✅ 已收口 | 石墨灰表面、语义色、滑动页签、输入上浮、侧栏折叠、披露与状态动效；70 文件 / 535 单测、构建、smoke、UX、视觉 96、桌面七项与独立验收通过 |
| Phase 24.1 披露与浮层交互修复 | ✅ 已正式发布 `0.18.1` | 关闭回闪与 fixed 包含块修复；70 文件 / 536 单测、逐帧 UX、视觉 96、桌面 7/7、打包成品与独立验收通过；已合并 `main`，tag `phase-24-done` / `v0.18.1` |
| Phase 25 安全工具并发 | ✅ 随 `0.19.0` 发布 | 只读 Bash 动态并发、hook/权限保守回退、版本化核心补丁；UI 537 单测、CLI 类型检查、smoke、视觉 96、架构、核心边界与升级演练通过 |
| Phase 26 三栏 UI 改版与紧凑密度 | ✅ 随 `0.19.0` 发布 | Code/对话/工作三模式、60/240/42/24px 外壳、780px 首页、快速开始等宽同行；UI 84 文件 / 623 单测、完整 UX、视觉 96、桌面七项与独立验收通过 |
| Phase 28 ZCode 4.2.0 内核升级与打包验证精简 | ✅ 工程验证通过 | 运行内核与 LOCK/参考对齐 4.2.0 `82a618d4`；ADR-010/011 补丁 4.2.0 复核；`workbench/lockfile` 入库；`package` 300s 预算实测 fresh 291.3s 通过；merge 398.8s 全绿；视觉 108、Provider、韧性、liveness 通过 |
| Phase 27 对话与网页搜索 | ✅ 已发布 `0.20.0` | 分支 `phase/27-chat`；ADR-012/013 接受；独立聊天服务、双搜索适配器、独立加密搜索 Key、UI/桌面 IPC 与持久化完成；676 单测、聚焦 chat UX、视觉 108、桌面 fast 与 portable 成品回归通过；真实模型通过，真实搜索待用户配置 Key |

## Phase 19 状态栏信息与运行态（2026-12-10，独立验收 `passed=true`）

> 分支：`phase/19-statusbar`；计划：[plans/phase-19-statusbar.md](../plans/phase-19-statusbar.md)；调研：[docs/research/statusbar-observability-2026-12-10.md](../docs/research/statusbar-observability-2026-12-10.md)。

- 用户反馈：相对 DSH 截图，底部状态栏信息密度不足。
- 调研结论：截图包含官方 Activity/Usage/Context 与 `dsh-live-token-stats` 插件式 Turn；ZCode V4 无法提供全量 step、TTFT 或实时 decode 窗口，UI 只做可验证映射。
- 实现：四段式读数对齐；新增断线/待审批/API 重试/当前工具与活跃用时 pill；子 Agent 统一 pill；Activity 明细补 Provider、模型、推理档、工具数、对话行和统计范围。
- 交互：统一 portal 浮层、单一打开状态、Esc/外点/焦点返回、流式读数变化重定位；390px 运行时/子 Agent 图标化，缓存命中次级文本收起。
- 验证：UI **56 文件 / 405 单测**；构建、smoke 500 轮 **60fps**、UX、Provider、视觉 **68 张**、类型检查、Lint（0 error）、架构与核心边界通过。
- 边界：ZCode 核心、V4 协议、Server API、桌面壳与 references 零修改。按用户明确要求进入发布收尾：独立审查后升级产品版本为 `0.15.0`，避免覆盖既有 `v0.14.0` 产物；最终打 annotated `phase-19-done` 与 `v0.15.0`。

### 2026-12-10 v0.15.0 发布收尾

- 提交：`643531b` Phase 19 状态栏、`755a0dc` 窗口计数修正与版本升级；合并提交 `0b4f3a9`。
- 标签：annotated `phase-19-done` 与 `v0.15.0` 均指向 `0b4f3a9`；既有 `v0.14.0` 仍指向 `e86589a`。
- 产物：根目录 `release/` 发布 ZIP（207,127,424 bytes）、NSIS（163,071,270 bytes）、portable（211,324,115 bytes）、win-unpacked 与 SHA-256 清单。
- 构建追溯：`version.json` 为 `version=0.15.0`、`gitCommit=0b4f3a9`、`gitDirty=false`；本轮从干净工作区完整重建。
- 验证：UI 56 文件 / 405 单测、构建、smoke 500 轮 60fps、UX、Provider、视觉 68、类型检查、Lint（0 error / 549 既有 warning）、架构与核心边界通过；桌面 **7/7**，win-unpacked `total=1352ms`、portable `extraction=10381ms total=3471ms`，均 `connected=true`、`workspace-restart=persisted`；发布独立验收 `passed=true`。

## Phase 20 会话面板、上下文洞察与任务摘要（2026-12-14，通过 Gate）

> 分支：`phase/20-session-insights`；计划：[plans/phase-20-session-insights.md](../plans/phase-20-session-insights.md)；调研：[docs/research/session-insights-2026-12-14.md](../docs/research/session-insights-2026-12-14.md)。

- 参考：DSH 更新至 `bb6cdc38265d`；确认截图是官方 Session Panel/Subagents/Todo 与 `dsh-context@0.92.0` 的组合。
- 数据：新增 `readSession(existing-only)` 洞察读取，解析持久 `step-finish` usage、工具/命令/技能、todos 与事件；接入 `getContextComposition` 和完整子 Agent 目录。
- UI：新增 360px 会话浮层（环境、七段组成、20 柱增量、统计、子 Agent）、顶部运行入口、composer 上方任务摘要和上下文时间线标签页。
- 兼容：修复 PlanPanel 的 `inProgress` 状态映射；底部子 Agent pill 让位顶部入口；ZCode 核心、V4 schema、Server API 零修改。
- 已验证：UI **63 文件 / 453 单测**、类型检查、Lint 0 error、生产构建、UX、smoke 60fps、视觉 80 张、参考完整性与核心边界通过；独立验收 `passed=true`。

### 2026-12-14 v0.16.0 发布

- 提交：`e711fa3`；版本：UI/桌面 `0.16.0`，阶段 `Phase 20 · 会话面板、上下文洞察与任务摘要`。
- 产物：ZIP 207,143,049 bytes、NSIS 163,084,335 bytes、portable 211,340,315 bytes、win-unpacked 与 SHA-256 manifest。
- 构建追溯：`version.json` 为 `0.16.0` / `e711fa3` / `gitDirty=false`。
- 桌面：七项回归 **7/7**；win-unpacked `total=2900ms`、portable `extraction=9988ms total=3439ms`，均 connected 与 workspace 持久化通过。
- 打包成品：洞察浮层、上下文时间线、请求详情和关于页版本 E2E 通过；证据在 `artifacts/release-0.16.0/`。
- 回归稳定性：修复 smoke 结果输出后偶发退出滞留的测试超时；最终版桌面七项回归通过。

## 2026-12-15 上下文摘要布局调整

- 分支：`fix/context-summary-layout`；按用户设计将会话面板保留在上方，截图中的 DSH“上下文已用”摘要卡作为下方独立区块。
- 实现：抽出 `ContextUsageSummary`，复用三组占用条与图例；快照无 breakdown 时回退 `getContextComposition`，不引入嵌套 dialog，空上下文不渲染摘要。
- 回归：UI **63 文件 / 455 单测**、正式 UI 构建、类型检查、Lint 0 error、UX、真实会话 smoke 60fps、视觉 **80 张**通过；UX 关于页断言改为动态读取当前版本与阶段。

## Phase 21 底部状态栏 Token 速率与实时读数（2026-12-16，独立验收 `passed=true`）

> 分支：`phase/21-statusbar-token-rate`；计划：[plans/phase-21-statusbar-token-rate.md](../plans/phase-21-statusbar-token-rate.md)；调研：[docs/research/statusbar-live-token-rate-2026-12-16.md](../docs/research/statusbar-live-token-rate-2026-12-16.md)。

- 用户反馈：底部状态栏有效信息不足，希望看到 Token 消耗速率与实时速率，并参考 DSH `dsh-live-token-stats`。
- 调研：核实运行中 DSH `0.3.0-rc.2` 与插件 `0.4.11`；官方 Activity/Usage/Context 与插件实时窗口语义分离；ZCode V4 无逐 chunk Token/时间，但已有独立 `model.request.metrics`。
- 实现：UI-only `LiveTokenTracker` 观测行增量，3 秒滑动窗口、300ms 停顿、density 估算；`turnHeader.outputTokens` 增量校准；空闲优先使用精确请求 TPS/输出/TTFT。
- UI：新增“实时 Token”pill 与详情，生成中/等待首字/停顿/空闲四态；390px 保留速率、隐藏次级输出。
- 验证：UI **65 文件 / 471 单测**、生产构建、smoke 60fps、UX（真实流式 + 精确空闲指标 + 390px）、视觉 **80 张**、类型检查、Lint 0 error、核心边界 **19,356 文件零差异**通过。
- 边界：ZCode 核心、V4 schema、Server API、桌面壳与 references 零修改；产品版本保持 `0.16.0`。
- 独立验收：全新验证者复跑单测、类型检查、smoke、UX、Lint、视觉 exact RGBA 80/80 与核心边界 19,356 文件，`passed=true`；证据 `artifacts/phase21-independent-verification.json`。
- 桌面预览包：`0.16.1-phase21-preview.1` 已构建并通过桌面七项回归与成品内实时状态栏验证；便携包位于 `artifacts/phase21-preview/`，根目录 `release/0.16.0` 未覆盖。
- 2026-12-16 详情浮层优化：实时 Token 标签改为单行栅格列，长模型 ID 仅在数值列内换行；保持原有 280px 紧凑宽度，并补充桌面/390px 几何断言与截图。UI 471 单测、构建、smoke、UX、视觉 80、桌面七项与打包成品验证通过；独立验收 `passed=true`，预览包 `0.16.1-phase21-preview.2` 位于 `artifacts/phase21-preview-2/`。

## Phase 21.1 阻塞交互与授权选择修复（2026-12-17，独立验收 `passed=true`）

> 分支：`phase/21-statusbar-token-rate`；计划：[plans/phase-21-1-blocking-interactions.md](../plans/phase-21-1-blocking-interactions.md)；调研：[docs/research/blocking-interactions-2026-12-16.md](../docs/research/blocking-interactions-2026-12-16.md)。

- 用户反馈：完全访问下仍出现授权提示，却没有可点击的选择入口。
- 根因：主视图只渲染 `permission`，忽略 V4 `userInput`；真实日志中的 `ExitPlanMode` 以 `tool.userInteraction` 等待后被停止取消。另确认 390px 移动侧边栏会盖住审批按钮，且 `fullAccessOption` 未合并进权限选项。
- 修复：按队列渲染 `permission` / `userInput`；新增计划审批与 AskUserQuestion 面板；贯通 `optionId/freeText/action/content` 应答；合并完全访问选项；阻塞交互出现时收起侧边栏/上下文浮层并提升面板层级；状态栏补“待回答”。
- 验证：UI **66 文件 / 480 单测**、生产构建、类型检查、Lint 0 error、smoke 60fps、UX（完全访问 + Plan 闸门下真实 ExitPlanMode，桌面/390px 按钮可点且批准后继续）、视觉 **80 张**、核心边界 **19,356 文件零意外差异**通过。
- 桌面：预览包 `0.16.1-phase21-preview.3` 已构建，七项回归 **7/7**；win-unpacked `total=1624ms`、portable `extraction=12950ms total=3850ms`，均 `connected=true`、`workspace-restart=persisted`。
- 打包成品：在 portable 所用 win-unpacked 中完成完全访问 + Plan → ExitPlanMode → 批准 → 继续闭环；桌面/390px 所有按钮 `hit=true`，证据 `artifacts/phase21-preview-3/packaged-interaction-verification.json`。
- 独立验收：全新验证者复跑单测、类型检查、Lint、UX、打包成品交互、产物哈希、桌面七项日志与反证检查，`passed=true`；证据 `artifacts/phase21-preview-3/independent-verification.json`。
- 产物：`artifacts/phase21-preview-3/`；根目录 `release/0.16.0` 未覆盖。
- 版本隔离：源码 UI/桌面 package 已恢复 `0.16.0` / Phase 20；构建工作副本保留 `0.16.1-phase21-preview.3`，避免预览版本污染正式源码版本。
- 边界：ZCode 核心、V4 schema、Server API、桌面壳与 references 零修改。

## Phase 21.2 实时 Token 详情布局优化（2026-12-17）

- 用户反馈：“请求模型”和“统计口径”仍换行过多，希望调整这两行列宽。
- 根因：共享 `max-content` 标签列为最长标签预留宽度，长模型 ID 与统计说明被压进剩余窄列；仅改共享栅格会让其他标签重新换行。
- 修复：`DetailRow` 新增 `stacked` 布局，仅这两条长文本行通栏显示，标签保持单行、值使用完整 254px 内容宽度；普通指标维持原两列栅格。
- 验证：UI **67 文件 / 489 单测**、生产构建、类型检查、Lint 0 error、smoke 500 轮 60fps、UX 桌面/390px、视觉 **80 张**通过；桌面七项回归 **7/7**，win-unpacked `total=1523ms`、portable `extraction=11136ms total=3713ms`。
- 打包成品：完全访问 + Plan → ExitPlanMode → 批准闭环保持通过；实时 Token 浮层在桌面/390px 下“请求模型”1 行、“统计口径”2 行，所有标签单行、值无横向溢出，证据 `artifacts/phase21-preview-4/packaged-interaction-verification.json`。
- 测试工具：修复 Windows 进程树终止后立即删除临时目录的 `EPERM` 竞态；staging 与打包 smoke 版本断言改为读取构建工作副本，兼容预览版本与源码版本隔离。
- 产物：`artifacts/phase21-preview-4/`；根目录 `release/0.16.0` 未覆盖，源码 UI/桌面 package 仍为 `0.16.0` / Phase 20。
- 独立验收：全新验证者复跑单测、类型检查、UX、脚本语法、产物哈希、打包成品交互/浮层、版本隔离、视觉数量与桌面回归标记，`passed=true`；证据 `artifacts/phase21-preview-4/independent-verification.json`。

## Phase 22 MiniMax 套餐新模型适配（2026-12-17）

> 计划：[plans/phase-22-minimax-plan-models.md](../plans/phase-22-minimax-plan-models.md)；调研：[docs/research/minimax-plan-model-catalog-2026-12-17.md](../docs/research/minimax-plan-model-catalog-2026-12-17.md)；Gate：[docs/phase-22-gate.md](../docs/phase-22-gate.md)。

- 用户反馈：MiniMax M Plan 已开放 DeepSeek 等新模型，但 dcode 内置 Provider 配置尚未收录。
- 根因：内置 Provider 配置由上游 CDN 整份下发且核心源码哈希锁定，不能直接修改；核心已开放 `addPersonalModel` 作为持久集成缝。
- 实现：新增按 `templateId` 的套餐模型目录；创建 Provider 时默认勾选补齐，编辑器支持逐个/全部添加；`createProvider` 透出 `providerId`；补 `xhigh → 极高`。
- 模型：M Plan `DeepSeek-Flash`（1M / 384K / low·medium·high·xhigh·max）；按量模板另有 `MiniMax-M4-Highspeed`。
- 验证：UI **67 文件 / 488 单测**、生产构建、类型检查、Lint 0 error、smoke 60fps、Provider E2E、UX E2E、视觉 **80 张**、核心边界通过。
- 边界：ZCode 核心、内置 Provider 配置、V4 schema、Server API、桌面壳与 references 零修改。
- 发布：随 `0.17.0` 合并 `main` 并创建 `phase-22-done` / `v0.17.0` tag；桌面包与独立验收结果见 [0.17.0 发布说明](../docs/release-0.17.0.md)。

### 2026-12-17 v0.17.0 发布

- 提交：源码 `dedc340`；合并提交 `c97b561`；annotated tag `phase-22-done` / `v0.17.0` 均指向 `c97b561`。
- 版本：UI/桌面 `0.17.0`，阶段 `Phase 22 · MiniMax 套餐新模型适配`；打包内 `version.json` 为 `gitCommit=c97b561`、`gitBranch=main`、`gitDirty=false`。
- 产物：ZIP 207,150,470 bytes、NSIS 163,090,304 bytes、portable 211,348,029 bytes、win-unpacked 与 `release/manifest.json`；旧 `0.16.0` 已备份到 `artifacts/release-0.17.0/preflight-0.16.0/`。
- 验证：UI **67 文件 / 489 单测**、生产构建、类型检查、Lint 0 error、smoke 500 轮 60fps、Provider/UX E2E、视觉 **80 张**、核心边界 **19,356 文件零意外差异**通过。
- 桌面：七项回归 **7/7**；win-unpacked `total=1630ms`、portable `extraction=10097ms total=3989ms`，均 connected 与 workspace 持久化通过。
- 打包成品：完全访问 + Plan → ExitPlanMode → 批准 → 继续闭环通过；桌面/390px 审批按钮 `hit=true`，实时 Token 浮层布局无溢出。
- 独立验收：全新验证者复跑 tag/提交、包元数据、489 单测、类型检查、Lint、UX、产物哈希、ZIP 完整性、桌面七项日志、打包成品交互/浮层与旧版备份，12 项验收命令全部通过，`passed=true`；证据 `artifacts/release-0.17.0/independent-verification.json`。

## Phase 23 工具长时间运行的可感知性（2026-12-18，独立验收 `passed=true`）

> 分支：`phase/23-tool-liveness`（基于 `main` @ `7834152`）；计划：[plans/phase-23-tool-liveness.md](../plans/phase-23-tool-liveness.md)；调研：[docs/research/tool-liveness-ux-2026-12-18.md](../docs/research/tool-liveness-ux-2026-12-18.md)；决策：[ADR-009](../docs/adr/ADR-009-tool-liveness.md)；Gate：[docs/phase-23-gate.md](../docs/phase-23-gate.md)。

- 用户反馈：Bash/工具长时间运行像卡死，界面只有 `0/4` 与“4 运行中”，无法判断仍在执行、等待结果还是已经转后台。
- 根因：`0/4` 是已结束/总数；旧汇总把 `inputStreaming` 全部计为 running。V4 `ToolCallScheduled` 已写完整 input，但要等 `ToolCallStarted` 才变 running；运行中又没有计时、输出预览、超时说明，并忽略 `backgroundWorks`。
- 实现：新增 UI-only 阶段模型与 live strip，区分输入中/等待开始/审批/启动/执行/等待结果/后台运行；显示校准后的真实活跃耗时、Bash 有界尾部、MCP 真实 progress、30s/120s 陈旧提醒与诚实超时边界。保留 V4 `backgroundWorks`，按需读取后台输出并两按确认停止；断线、未知状态、空输出与停止失败均有明确文案。
- 设计对照：调研 DSH `0.3.0-rc.3` 的 Job/Activity/终端/停止设计，以及 Claude Code、Codex、Cursor/Grok Build、Gemini CLI、OpenCode、Aider；只复用可验证事实，不引入假百分比、ETA 或完成承诺。
- 验证：UI **69 文件 / 532 单测**、类型检查、生产构建、smoke、UX 连续两次（含 390px）、视觉 **88 张**、真实 Bash 前台长命令/超时转后台/输出读取/两按停止、Lint 0 error、核心边界通过。独立验收补充复跑构建并确认根仓状态前后一致，`passed=true`；证据 `artifacts/phase23-tool-liveness/independent-verification.json`。
- 边界：ZCode 核心、V4 schema、Server API、桌面壳与 references 零修改。已提交到 `phase/23-tool-liveness`，并随 Phase 24.1 合并 `main`；未单独创建 Phase 23 tag，Phase 23 当时产品版本保持 `0.17.0`。

## Phase 24 UI 视觉与交互现代化（2026-12-21，已收口，独立验收 `passed=true`）

> 分支：`phase/24-ui-modernization`（基于 Phase 23 @ `7948c93`）；计划：[plans/phase-24-ui-modernization.md](../plans/phase-24-ui-modernization.md)；调研：[docs/research/ui-modernization-2026-12-21.md](../docs/research/ui-modernization-2026-12-21.md)；Gate：[docs/phase-24-gate.md](../docs/phase-24-gate.md)。

- 参考用户认可的 Cheso 设计稿，保留现有信息架构、明暗主题与 Phase 23 工具真实状态；新增冷调石墨灰表面、薄荷绿/蓝紫语义色、12px 卡片与统一数字排版。
- 新增 `styles-modern.css` 最终样式层与 `AnimatedDisclosure`：滑动页签、输入焦点上浮、侧栏/移动遮罩过渡、工具/思考 260ms 高度披露、工具成功一次高亮、复制与回到底部反馈；reduced motion 完整降级。
- 修复审查发现的入场动画层叠上下文、暗色运行态覆盖、禁用发送按钮、页签指示条点击死区/宽度漂移与复制定时器边界。
- 验证：UI **70 文件 / 535 单测**、类型检查、生产构建、smoke（`load=270ms nodes=21757 fps=60`）、UX E2E、视觉 96 张、Lint 0 error、架构、核心边界、桌面七项、打包成品交互与独立验收均通过；证据 `artifacts/release-0.18.0/independent-verification.json`。
- 版本：UI 与桌面 package 升级为 `0.18.0`，阶段 `Phase 24 · UI 视觉与交互现代化`。
- 产物：根目录 `release/` 发布 ZIP、NSIS、portable 与 win-unpacked；旧 `0.17.0` 已备份到 `artifacts/release-0.18.0/preflight-0.17.0/`。发布说明见 [docs/release-0.18.0.md](../docs/release-0.18.0.md)。
- 仓库：`phase/23-tool-liveness` 与 `phase/24-ui-modernization` 已推送到 `origin`，并随 Phase 24.1 以 `--no-ff` 合并 `main`；annotated tag `phase-24-done` / `v0.18.1` 指向合并提交。

## Phase 24.1 披露与浮层交互修复（2026-12-21，已正式发布 `0.18.1`）

> 分支：`phase/24-ui-modernization`；计划：[plans/phase-24-ui-modernization.md](../plans/phase-24-ui-modernization.md)；调研：[docs/research/ui-disclosure-close-flash-2026-12-21.md](../docs/research/ui-disclosure-close-flash-2026-12-21.md)；发布说明：[docs/release-0.18.1.md](../docs/release-0.18.1.md)。

- 根因：`AnimatedDisclosure` 关闭动画默认 `fill:none`，`finish` 后终态不再影响计算样式，React 卸载前恢复自然高度/透明度，导致整块正文回闪一帧。
- 修复：关闭动画保留 `forwards` 终态到卸载，展开继续 `none`；新增 `OverlayPortal` 与动画锚点跟踪，修复模型/模式菜单、确认框、侧栏右键菜单和工作区对话框的 fixed 包含块偏移。
- 验证：UI 70 文件 / 536 单测、构建、UX 逐帧、视觉 96、Lint 0 error、架构与核心边界通过；分支 smoke 60fps，main 正式发布复跑 PASS（`load=695ms fps=52.7`，当前环境）；桌面七项 7/7，打包成品计划审批、浮层几何与披露逐帧验收通过；独立验收 `passed=true`。
- 仓库：代码提交 `f60088d`，桌面验收 `0f96eed`，独立验收 `d639cad`；发布分支已以 `--no-ff` 合并 [main](https://github.com/cp990207/dcode/tree/main)，合并提交 `bc84c2b`，annotated tag `phase-24-done` / `v0.18.1` 指向该提交。
- GitHub Release：[dcode 0.18.1](https://github.com/cp990207/dcode/releases/tag/v0.18.1)；三个分发包已上传，远端 digest 与本地 SHA-256 一致。
- 发布回归：修复元数据隔离与 portable 启动探针在成功报告后的退出滞留处理，所有断言不变；修复提交 `19dbcc8` 已推送 `main`。
- 产物：根目录 `release/` 的 `0.18.1` ZIP、NSIS、portable、win-unpacked 与 manifest 由合并后的 `main` 重建；旧 `0.18.0` 保留在 `artifacts/release-0.18.1/preflight-0.18.0/`。
- 清理：移除 20 个可再生产物目标，共约 8.3 GiB；包含 electron-builder 内部 release、UI/Server/CLI dist、过期工具 E2E 与桌面临时目录、Phase 21 预览包二进制/win-unpacked、根目录旧 `0.18.0` 安装包。验收 JSON、截图、日志与 README 均保留。

## Phase 25 安全工具并发（2026-12-21，独立验收 `passed=true`）

> 分支：`phase/25-safe-tool-concurrency`；计划：[plans/phase-25-safe-tool-concurrency.md](../plans/phase-25-safe-tool-concurrency.md)；调研：[docs/research/tool-concurrency-2026-12-21.md](../docs/research/tool-concurrency-2026-12-21.md)；决策：[ADR-010](../docs/adr/ADR-010-safe-tool-concurrency.md)。

- 用户反馈：多个互不依赖的 Bash 命令长时间串行等待，希望自动并行。
- 根因：核心已有 `parallelGroups` 与 `Promise.all`，但 Bash 静态 `concurrentSafe:false`；动态只读 helper 未接入 scheduler。UI 没有串行化。
- 实现：运行时能力新增 `concurrentSafe`；Bash 前台只读且不含目录变更时返回；scheduler 复用 shell/cwd/mode/项目规则，只在无匹配 `PreToolUse` hook 且权限服务有效判定 `allow` 时采用动态并发。
- 安全回退：写前台 Bash、权限有效 ask/deny、hook、目录变更、显式后台、自定义 runner 无法查询 hook、权限规则读取失败与 `maxConcurrency=1` 均保持串行；同组调用禁用自动转后台，结果顺序、取消与 V4 事件链不变。
- 工程：核心补丁放在 `workbench/patches/`，构建与升级演练幂等应用；核心边界只放行清单中且 SHA-256 完全匹配的文件。升级演练补齐 dcode Desktop 源码复制。
- 验证：核心/CLI 类型检查通过；核心 Lint 0 error；18 个聚焦调度/并发/目录/后台/权限回归与 hook/能力测试通过；UI **70 文件 / 537 单测**、构建、smoke 60fps、视觉 **96 张**、根 Lint 0 error、架构、核心边界自测 9/9、实际边界、doctor deep 与无网络升级演练通过。
- 已知基线：核心两个测试文件在未打补丁的参考源码上已有 6 个 Windows/平台相关失败（legacy-shell、xargs grep、3 个 cwd、1 个 rewind），与本补丁无关；CLI 全量 lint 另有 3 个未触碰文件既有 max-lines error。
- 边界：未修改 V4 schema、Server API、桌面生命周期或 `references/`；产品版本保持 `0.18.1`，未重建/发布正式桌面包。
- 独立验收：全新验证者复跑 9 条标准与取消边界，`passed=true`；证据 `artifacts/phase25-safe-tool-concurrency/independent-verification.json`，Gate [docs/phase-25-gate.md](../docs/phase-25-gate.md)。
- 仓库：Phase 25 已提交到 `phase/25-safe-tool-concurrency`；按用户决定是否合并/发布，正式版本保持 `0.18.1`。

## 2026-12-11 v0.15.1 发布（会话归档成员关系修复）

- 版本：UI 与桌面 package 同步升级为 `0.15.1`，产品阶段为 `Phase 19.1 · 会话归档成员关系修复`；既有 `v0.15.0` 保持不变。
- 产物：根目录 `release/` 重建 ZIP（207,127,848 bytes）、NSIS（163,071,740 bytes）、portable（211,324,548 bytes）与 win-unpacked，`release/manifest.json` 记录大小与 SHA-256 且已复算通过；旧 `0.15.0` 分发二进制备份到 gitignored `artifacts/release-0.15.1/preflight-0.15.0/`。
- 构建追溯：打包内 `version.json` 为 `0.15.1` / `Phase 19.1 · 会话归档成员关系修复` / `63d7e71` / `gitDirty=true`，来源为当前工作区，未创建新提交或 tag。
- 验证：UI **57 文件 / 411 单测**、production build、UX（归档/刷新/恢复）、smoke 500 轮 `fps=60`、Provider、韧性、视觉 68 张、完整 typecheck、Lint 0 error 与核心边界通过；桌面七项回归 **7/7**，win-unpacked `total=3188ms`、portable `extraction=10701ms total=3509ms`，均 `connected=true`、`workspace-restart=persisted`。
- 真实产物验收：直接运行 `release/win-unpacked/dcode.exe` 完成发送、归档、刷新与恢复；普通列表 0 条、归档列表 1 条，恢复后只回到普通列表；关于页显示 `v0.15.1 / Phase 19.1`。证据：`artifacts/release-0.15.1/packaged-archive-e2e.json` 与截图。
- 独立验收：全新验证者复跑版本、哈希、桌面七项、UI 411 单测、typecheck、Lint、核心边界与真实打包归档 E2E，10 条标准全部通过，`passed=true`；证据：`artifacts/release-0.15.1/independent-verification.json`。
- 下一步：向用户交付便携版/安装包路径；如需正式 Git 发布，可另行提交并创建 `v0.15.1` tag 后重建。

## 2026-12-10 会话归档成员关系修复

- 用户反馈：归档后会话同时出现在普通列表与已归档列表。
- 根因：归档状态由 tasks-index 持有，sessions-index 不含 archived 字段；dcode 普通列表直接使用 sessions-index，且只在打开归档面板时读取归档成员。客户端私有缓存未同步移除，切换会话或刷新会重新带回。
- 修复：`useZCodeSession` 统一持有归档成员，在连接成功、工作区切换、重连及归档事件后刷新；普通列表与当前会话占位行按归档 ID 排除；归档/恢复同步客户端缓存并用请求代际丢弃旧结果。刷新前通过 `isWorkspaceReady()` 检查真实 project/transport，避免工作区切换时旧 connected 状态误报。
- 验证：UI **57 文件 / 411 单测**、构建、UX（归档/刷新/恢复）、smoke 500 轮 `fps=60`、Lint 0 error、核心边界均通过；独立验收 `passed=true`。
- 文档：[调研](../docs/research/session-archive-membership-2026-12-10.md)、EXP-0091。
- 发布：已按用户要求升级为 `0.15.1` 并重建桌面包，见上方发布记录。

## Phase 14 工具调用过程与折叠语义（2026-12-07，已收口）

> 分支：`fix/tool-timeline-collapse`（基于 `main` @ `9c838e9`）；计划：[plans/phase-14-tool-timeline.md](../plans/phase-14-tool-timeline.md)；调研：[docs/research/tool-timeline-ux-2026-12-07.md](../docs/research/tool-timeline-ux-2026-12-07.md)。

- 用户反馈：任务完成后点击“收起全部”，工具调用与最终结论一起消失。
- 根因：全局 `TurnControl` 同时控制轮次正文与工具组，`open=false` 卸载整个 `.turn-body`；旧 E2E 只断言存在折叠轮次，未覆盖结论可见性。
- 修复：全局按钮改为“展开全部工具 / 收起全部工具”，只更新点击时已存在的工具组；单轮 divider 继续显式折叠整轮。`ChatView` 按会话 key 重置，旧命令不继承到新会话或后续新增组。
- 工具过程：每个连续工具组独立状态；运行轮首次挂载默认展开并固化，历史轮默认收起；组头显示成功/失败/取消/等待、进度与当前运行目标；工具卡增加类型图标、错误自动展开、准确空态、IO 复制；窄屏摘要换行。
- 验证：UI **50 文件 / 364 单测 PASS**；构建、`e2e-smoke`（真实 Write 工具链 + 多工具组 + 错误态）、`e2e-ux`、视觉 **60 张**、核心边界 PASS；500 轮基准 195ms / 21,590 节点 / 60fps。
- 独立验收：全新验证者复跑单测、完整构建、smoke、UX、视觉 60、核心边界与 `git diff --check`，8 组命令全部 exit 0，`passed=true`。
- 收口：独立验收 `passed=true`，已合并 `main` 并打 annotated tag `phase-14-done`；产品版本保持 `0.13.0`，本轮未改桌面壳或核心。

## Phase 17 启动界面单一视觉表面（2026-12-07，已收口）

> 分支 `fix/startup-splash-single-surface`（基于 `main` @ `a866dff`）；计划：[plans/phase-17-startup-splash-single-surface.md](../plans/phase-17-startup-splash-single-surface.md)；调研：[docs/research/startup-splash-single-surface-2026-12-07.md](../docs/research/startup-splash-single-surface-2026-12-07.md)。

- 用户反馈：Phase 16 后启动初始化框仍像两个框。
- 根因：只剩一个 Electron splash 窗口，但 `560×430` 原生窗口与 HTML body 都不透明，内部又绘制 `520px` 卡片；截图像素证明两侧约 41px 边距正好对应 20 CSS px@2x，用户看到的是原生外框与 HTML 内框。
- 实现：splash 改为 `transparent:true` + `backgroundColor:"#00000000"`，HTML 根/body 透明，只保留 `.card` 不透明表面；always-on-top 与生命周期不变。
- 回归：构建契约断言 frameless/透明窗口/零alpha背景/透明页面；smoke 输出 `splashSurface`，打包烟测断言根/body 透明、卡片不透明且仍置顶。
- 视觉证据：真实 Electron 窗口在桌面上分别验证暗色/亮色主题，只出现一张卡片，无外层矩形。
- 已验证：UI **52 文件 / 378 单测**；桌面契约 **10/10**；类型检查通过，Lint 0 error / 549 个既有 warning；smoke 500 轮通过（独立验收实测 60fps）；UX 通过；视觉 **64 张通过**；核心边界 **19,356 文件无意外差异**；桌面七项与 portable 烟测均通过。
- 产物：ZIP 完整性通过（2,134 entries）；打包 asar 中 `startup.html` 无 `--bg`，主进程含 `transparent:true`/零alpha背景/`splashSurface`；portable/ZIP/NSIS 已重建。
- 独立验收：全新验证者复跑 10 组标准与反证检查，`passed=true`；portable 首次并行验收出现一次 120s 超时，隔离重跑及随后连续两次顺序运行均通过，无残留进程。
- 收口：已 `--no-ff` 合并 `main`，annotated tag `phase-17-done`，修复分支删除；最终桌面包在合并后重建并复跑烟测。

## Phase 16 桌面外壳滚动与启动遮罩（2026-12-07，验收中）

> 分支 `fix/desktop-shell-scroll-splash`（基于 `main` @ `895e68d`）；计划：[plans/phase-16-desktop-shell-scroll-splash.md](../plans/phase-16-desktop-shell-scroll-splash.md)；调研：[docs/research/desktop-shell-scroll-splash-2026-12-07.md](../docs/research/desktop-shell-scroll-splash-2026-12-07.md)。

- 用户反馈：任务运行时出现双滚动条；portable 启动像有两个初始化页面且初始化框不能稳定置顶。
- 根因：应用外壳未锁定 document 滚动，内部对话区之外的 1px/临时溢出会形成第二滚动层；portable NSIS `BgImage` 与 Electron splash 是两个启动表面，前者无置顶保证。
- 实现：`html/body/#root` 与 `.app` 锁定 `overflow:hidden`；`.conversation/.trace` 保留内部滚动并 `overscroll-behavior:contain`；移除 portable `splashImage`；Electron splash 提升到 `screen-saver` always-on-top，显示时重新置顶、聚焦；smoke 输出 `splashAlwaysOnTop`。
- 已验证：UI **52 文件 / 378 单测 PASS**；桌面契约 **9/9 PASS**；构建 PASS；smoke 500 轮 **60fps**；UX 新增外壳不可滚动/对话区可滚动/滚轮不传递断言并通过；视觉 **64 张 PASS**；核心边界 **19,356 文件哈希无意外差异**。
- 桌面回归：staging、生命周期、win-unpacked、workspace 重启、元数据隔离、portable 启动与 portable 烟测 **7/7 PASS**；win-unpacked `splash=299ms/ui=1621ms/total=1659ms`，portable `extraction=7924ms/splash=2041ms/ui=3542ms/total=3624ms`。
- 产物：ZIP 完整性通过（2,134 entries），打包 UI 与最新 dist 哈希一致；portable/ZIP/NSIS 均已重建。
- 独立验收：全新验证者复跑 10 条标准与反证检查，全部退出 0，`passed=true`；首轮仅发现验收脚本相对 exe 路径问题，已用 `resolve()` 修复并复验通过。
- 收口：已 `--no-ff` 合并 `main`，annotated tag `phase-16-done`，修复分支删除；最终桌面包在合并后重建并复跑烟测。

## Phase 15 思考过程流式展示与排版（2026-12-07，已收口）

> 分支 `fix/reasoning-stream-ux`（基于 `main` @ `1824539`）；计划：[plans/phase-15-reasoning-stream.md](../plans/phase-15-reasoning-stream.md)；调研：[docs/research/reasoning-stream-ux-2026-12-07.md](../docs/research/reasoning-stream-ux-2026-12-07.md)。

- 用户反馈：思考过程整段突然出现，缺少缓冲，希望流式输出并用不同字体区分。
- 根因：V4 reasoning 增量与 dcode `rows.ts` 追加均正常；普通 `/ws` 150ms flush 会合并短 reasoning，展示层默认收起的 `<details><pre>` 又让首次展开只能看到完整累积文本。
- 实现：新增 `ReasoningMessage` 与 UI-only rAF reveal 队列；运行态自动展开、限高内部滚动、贴底跟随、用户上滚暂停、流式光标、结算后 reveal 完成再自动收起；用户手动操作优先。reasoning 正文使用衬线字体 token，头部保持无衬线次级层级。
- 状态：支持 `streaming / complete / interrupted`，空 reasoning 不占行；reduced motion 直接显示完整文本；大积压加速追上，不无限补播旧内容。
- 验证：UI **52 文件 / 378 单测 PASS**；构建、smoke（500 轮 60fps）、UX（真实分段 thinking mock + reveal 落后 canonical + 手动优先）、视觉 **64 张**、核心边界 PASS；`git diff --check` 通过。
- 独立验收：全新验证者复跑 8 组主命令与反证检查，全部 exit 0，`passed=true`。
- 收口：已合并 `main` 并打 annotated tag `phase-15-done`；产品版本保持 `0.13.0`，核心零修改。

## Phase 13 收口（2026-12-06，已完成）

> 分支 `fix/desktop-startup-workspace-isolation`（基于 `main` @ `3a31015`）；计划：[plans/desktop-startup-workspace-isolation.md](../plans/desktop-startup-workspace-isolation.md)；调研：[docs/research/desktop-startup-workspace-isolation-2026-12.md](../docs/research/desktop-startup-workspace-isolation-2026-12.md)；决策：[ADR-006](../docs/adr/ADR-006-desktop-startup-storage-isolation.md)。

- 用户反馈：双击后长时间静默；workspace 重启丢失；dcode 的 MiniMax 用量进入 ZCode 统计。
- 启动：portable 增加 NSIS 解压 splash 并启用 ZIP 直接展开，避免 7z 临时目录 + CopyFiles 双写；Electron 独立五阶段 splash 与 Server 并行；健康检查 100ms；传输/项目/订阅就绪即 connected，会话后台引导。
- 实测（独立验收最终复跑）：portable 解压 **50.008s → 6.820s**；双击到可用 **59.4s → 10.344s**；win-unpacked splash **269ms**、Server **1026ms**、UI connected **1397ms**、总计 **1423ms**。同版本多次 portable 解压 6.820–10.610s、双击到可用 10.344–13.651s，存在磁盘/缓存波动。
- 包体取舍：portable **131,593,845 → 193,801,193 bytes**（约 125.5 → 184.8 MiB）；zip/NSIS 基本持平。
- 持久化：主进程 `userData/ui-storage.json` 原子保存 workspace、会话/client ID、布局、模式、设置分区与诊断；同一 userData 双启动恢复 workspace 与 activePath，不依赖 origin。旧随机端口数据首次升级可能需重新添加 workspace。
- 隔离：Provider、凭据、CLI 会话/用量库与日志全部锚定 `userData/zcode-data`；桌面专属 HOME 仅保留安全白名单，不链接真实 `.zcode`；哨兵 ZCode DB/Provider/凭据哈希不变。
- 已完成验证：UI **49 文件 / 348 测试**；工程/环境契约 **13/13**；类型检查与 Lint PASS；smoke/provider/UX/resilience PASS；视觉 **52 张** PASS；启动 **5 组**、数据 **5 组** PASS；桌面 **7/7** PASS。
- 收口：最终代码全量重建完成；doctor **20 OK / 0 WARN / 0 FAIL**；核心边界通过；全新独立验收 `passed=true`；合并 `main` 并打 annotated tag `v0.13.0`。

## Phase 12 收口（2026-12-05）

> 分支 `phase/12-provider-ux`（tag `p12-start`）；计划：[plans/phase-12-provider-ux.md](../plans/phase-12-provider-ux.md)；审计：[docs/research/provider-settings-ux-2026-12.md](../docs/research/provider-settings-ux-2026-12.md)；Gate：[docs/phase-12-gate.md](../docs/phase-12-gate.md)；交接：[progress/handoff-phase-12.md](handoff-phase-12.md)。

- 目标：按 DSH Models 设置的交互重排 Provider 配置；隐藏 ZCode 账户/内置 Provider；模板创建只问 API Key；自定义 Provider 才要求协议、端点与模型；已保存 Key 支持更换/清除；模型行默认折叠；一次只展开一个 Provider。
- 任务：P12-0 审计/计划/分支；P12-1 列表收口；P12-2 添加流程；P12-3 编辑器；P12-4 样式/可访问性；P12-5 回归/收口。
- 范围外：核心/RPC/配置文件结构不变；不实现模型发现、模型显示名、拖拽排序、Provider ID 自定义。
- 当前进度：
  - P12-1 完成：`visibleProviders()` 只保留模板/自定义 Provider；统计/搜索/导航计数同步；单 Provider 展开；打开添加卡片收起当前行。
  - P12-2 完成：模板模式分组下拉 + 摘要（协议/端点/模型/获取 Key）+ 仅 API Key；名称/URL 进高级；自定义模式模型行折叠、首行/新增行默认展开。
  - P12-3 完成：已保存 Key 8 点掩码 + 更换/清除/撤销；模板协议只读；模型行折叠/保存/取消；删除 Provider 移入危险区；`buildProviderOverlay` 支持 `clearApiKey`。
  - P12-4 完成：模板摘要/Key 掩码/折叠行/高级区样式；复选框复位；模板与自定义面板保持挂载，切换不丢草稿。
  - 验证：**47 文件 / 339 单测 PASS**；`e2e-provider` PASS（模板只填 Key/协议只读、自定义模型展开、测试连接成功/失败、模型增删、Key 掩码/更换/清除/撤销）；`e2e-ux` PASS（导航「模型」、34 模板、摘要端点/获取 Key、列表仅 1 个用户 Provider、无账户/内置行、0.12.0/Phase 12）；`e2e-smoke` 连续两次 PASS；视觉 52 张 PASS；韧性、启动 5 组、数据 5 组、核心边界、`doctor --deep` PASS；桌面 4/4 PASS（staging/lifecycle/win-unpacked/portable，ui 0.12.0）。
  - 产物：`dcode-0.12.0-win-x64.zip` / NSIS / portable / `win-unpacked`。
  - 收口：已提交并合并 `main`；tag `p12-done` / `phase-12-done` / `v0.12.0`。

## 桌面工程优化（2026-12-05，已合并 `main`）

> 分支：`chore/desktop-engineering-optimization`；计划：[plans/desktop-engineering-optimization.md](../plans/desktop-engineering-optimization.md)；调研：[docs/research/desktop-engineering-optimization-2026-12.md](../docs/research/desktop-engineering-optimization-2026-12.md)。

- 基线：staging 190,849,027 bytes；native 调试/中间文件 37,397,198 bytes；node_modules sourcemap 1,475,051 bytes；Electron locale 55 个 / 50,643,495 bytes；`zcode.cjs` 31,381,664 bytes。
- 已落地：
  - 桌面入口改为重建 UI、Server、CLI 依赖闭包与 `build:desktop-agent`，并显式关闭 coverage 构建；
  - staging 增加 Agent bundle 断言、调试文件裁剪、native 保留、manifest tree hash 与版本追溯；
  - Electron 统一固定 44.7.0，语言包配置为 `en-US` / `zh-CN`；
  - 桌面测试净化 `ELECTRON_RUN_AS_NODE`，清理超时定时器，portable 缺失直接失败；
  - 新增 8 条桌面工程契约测试与包体度量脚本。
- 结果：staging 190,849,027 → 152,500,537 bytes；`zcode.cjs` 31,381,664 → 15,808,800 bytes；调试文件 18→0；sourcemap 31→0；locale 55→2；zip 207,720,464→188,703,802（-9.2%）；NSIS 160,791,485→147,180,807（-8.5%）；portable 143,960,985→131,584,801（-8.6%）。
- 验证：工程契约测试 8/8；桌面四项常规环境与 `ELECTRON_RUN_AS_NODE=1` 污染环境均 4/4 PASS；UI 47 文件/339 测试 PASS；`e2e-smoke` PASS（500 轮 60fps）；核心边界 PASS；`doctor --deep` 19 OK / 1 WARN / 0 FAIL（WARN=未提交改动）。
- 独立验收：全新验证者复跑 9 条标准全部通过（`passed=true`），工作区验收前后干净。
- 收口：独立验收通过，已合并 `main`；短分支已删除。

## Phase 11 收口（2026-12-04）

> 分支 `phase/11-provider`（tag `p11-start`）；计划：[plans/phase-11-provider-config.md](../plans/phase-11-provider-config.md)；审计：[docs/research/provider-config-2026-12.md](../docs/research/provider-config-2026-12.md)。

- 根因（P0）：无 Provider 时 `createSession` 失败 → `open()` 抛错 → 永久重连；设置页 Provider 数据被 `connected` 门控 → 模板为空 → 无法创建第一个 Provider。
- 目标：空 Provider 首次启动可用；无模板自定义 URL/Key/模型名/协议/思考等级；Provider 编辑与连接测试；桌面菜单栏/标题栏亮暗一致且重启保持。
- 任务：P11-1 连接解耦；P11-2 自定义 Provider；P11-3 模型/Provider 编辑；P11-4 桌面主题；P11-5 回归/收口。
- 当前进度：
  - P11-1 完成：`open()` 会话引导失败不再进入重连；设置页按连接状态而非 `connected` 加载；无会话 CTA；“配置 Provider / 重试创建会话”。
  - P11-2 完成：模板/自定义双模式；协议（OpenAI Chat / OpenAI Responses / Anthropic）、Base URL、可空 Key、动态模型列表、思考开关/等级/映射、上下文窗口、输出上限；默认名称“自定义 Provider”。
  - P11-3 完成：Provider 名称/协议/URL/Key 编辑；模型增删/启停/改名/思考编辑；`testModelConnectivity` 测试连接；删除 Provider；`buildProviderOverlay` 保留 coding-plan access。
  - P11-4 完成：`nativeTheme.themeSource` + `userData/theme.json`；preload 注入 `initialTheme`；`setThemeSource` IPC（sender/frame 校验）；窗口背景随主题；烟测输出 `themeSource/shouldUseDarkColors/uiTheme`。
  - 验证：**46 文件 / 331 单测 PASS**；新增 `e2e-provider` **PASS**（空 Provider 1.4s 进入已连接、34 模板、自定义端点对话、测试连接成功/失败、模型编辑与增删）；smoke / UX（连续两次）/ 韧性 / 视觉 52 张 PASS；桌面四项 **4/4 PASS**（dark 持久化 + empty-profile connected）；启动 5 组、数据 5 组、核心边界 PASS；`doctor --deep` 20 OK。
  - 收口：已合并 `main`；tag `p11-done` / `phase-11-done` / `v0.11.0`；产物 `dcode-0.11.0-win-x64.zip` / NSIS / portable。

## Phase 9 收口（2026-12-03）

> 完整交接单：[progress/handoff-phase-9.md](handoff-phase-9.md)。分支 `phase/9-desktop`（tag `p9-start` / `p9-done`），已合并 `main`（tag `phase-8-done` / `phase-9-done`）。

### 已完成（代码与产物）

- Electron 壳：`workbench/apps/dcode-desktop`（main/preload/paths/logger/serverProcess/windowState）。
  - 单实例、窗口状态、菜单、托盘、外链拦截、崩溃提示、`--smoke`、`--auto-quit-ms`。
  - 原生目录选择桥：`window.dcodeDesktop.pickDirectory()`；`DirectoryPicker` 已加“系统选择”按钮（仅桌面显示）。
- Server 生命周期：空闲端口、便携 Node 启动 `entry-http.js`、Bearer 健康检查、`taskkill /T /F` 清理、日志落盘。
- 自包含 staging：`scripts/stage-desktop-resources.mjs`
  - 便携 Node、Server dist、44 个外部依赖、`zcode.cjs`、runtime host、UI dist、icon、manifest。
  - 扫描 dist 的 bare import 自动补齐 tsup 外置依赖；按 `package.json.name` 定位真实包根。
- 打包：`scripts/build-desktop.sh` + `electron-builder.config.cjs`
  - 使用本机 `node_modules/electron/dist`（44.7.0），不联网下载 Electron。
  - `afterPack` 补拷 `server/node_modules`（`extraResources` 默认排除它）。
  - 产物：`release/win-unpacked/dcode.exe`、`dcode-0.9.0-win-x64.zip`、`dcode-0.9.0-win-x64.exe`（NSIS）、`dcode-0.9.0-portable.exe`。
- 专项测试脚本：
  - `scripts/test-desktop-resources.sh`（复制到隔离目录，防父级 `node_modules` 蒙混）
  - `scripts/test-desktop-lifecycle.sh`（启动→健康→退出→端口释放）
  - `scripts/test-desktop-package.sh`（win-unpacked/portable `--smoke`，portable 读 `logs/smoke.json`）
  - `scripts/test-desktop.sh`（四项串联）
- UI 版本已升到 `0.9.0`，阶段文案 `Phase 9 · 桌面端`。

### 已验证（0.9.0 最终回归，2026-12-03）

- UI 单测：38 文件 / **258 通过**。
- Web：`e2e-smoke` PASS；`e2e-ux` PASS；视觉 **48 张**通过。
- 桌面四项：staging 隔离启动、生命周期、win-unpacked、portable 全部 PASS（ui 0.9.0 / app 0.9.0 / connected）。
- 产物：zip 199MB / NSIS 154MB / portable 138MB。
- 后续补齐：resilience / startup / data / 核心边界 / doctor 全部 PASS（见下方收口结果与 2026-12-04 复核）。

### 收口结果（2026-12-03）

- 最终回归 **11/11 PASS**：构建、258 单测、smoke、UX E2E、韧性、48 张视觉、桌面四项、启动、数据、核心边界、doctor。
- Gate：[docs/phase-9-gate.md](../docs/phase-9-gate.md)；自评分已填写。
- 提交：`feat(p9): add electron desktop shell and self-contained packaging`；tag `p9-done`，合并 `main` 后 tag `phase-9-done`。

### 2026-12-04 复核（v0.9.0）

- 代码：`main` @ `572f7ed`；ZCode 核心零修改；本次仅文档修订。
- 回归：38 文件 / **258 单测**；`e2e-smoke` PASS；`e2e-ux` PASS；视觉 **48 张** PASS；桌面四项 **4/4 PASS**；`test-startup` 5 组 PASS；`test-data-tools` 5 组 PASS；`e2e-resilience` PASS；核心边界 PASS；`doctor --deep` PASS（复核时 19 OK / 1 WARN / 0 FAIL，WARN=文档修订未提交；提交并重建 UI 后 **20 OK / 0 WARN / 0 FAIL**）。
- 产物：`win-unpacked/dcode.exe`、zip/NSIS/portable 均在；桌面烟测 `app=0.9.0 / ui=0.9.0 / connected=true`。
- 产物修复：复核发现 `dcode-0.9.0-win-x64.zip` 只有 34MB 且中央目录缺失（半成品）；已用 `build-desktop.sh zip` 重建为 199MB，`unzip -t` 通过，win-unpacked 烟测 PASS。
- 版本：补打 annotated tag `v0.9.0`（指向 `572f7ed`）。
- 文档：Gate 去“草稿”、视觉 48、测试 258、G4 版本 tag `v0.9.0`、工作台 README、运行手册、dogfooding DF-021；新增 EXP-0055。
- 结论：Phase 9 工程收口状态确认；G4 仍受 2026-12-17 时间门控约束，不提前宣称通过。

### 已知限制（Gate 必记）

- `signAndEditExecutable: false`：exe 图标/版本元数据未写入 Windows 属性；未做代码签名。
- 未做自动更新；首版靠替换 zip/安装包。
- 仅验证 Windows x64；macOS/Linux 未打包。
- 便携版由 NSIS 自解压，首次启动略慢。
- 包体较大（Electron + Node + 原生依赖）。
- 桌面默认工作区是 `userData/workspace`（不是用户主目录），可在应用内切换。

## Phase 10 收口（2026-12-04）

- 已合并 `main`（`--no-ff`）；tag `p10-done` / `phase-10-done` / `v0.10.0`。

> 分支 `phase/10-ergonomics`（tag `p10-start`）。计划：[plans/phase-10-ergonomics.md](../plans/phase-10-ergonomics.md)；审计：[docs/research/uiux-ergonomics-2026-12.md](../docs/research/uiux-ergonomics-2026-12.md)；Gate：[docs/phase-10-gate.md](../docs/phase-10-gate.md)。

- 输入区 `/` 命令面板：
  - 命令（内置 + 用户/插件）、技能、子智能体三组；插入 `/name`、`$name`、`@name`；
  - 触发边界排除 URL、`//`、词内 `/`；↑/↓ 循环、Enter/Tab 选中、Esc 关闭；
  - 数据源：V4 `workspace-config` + legacy `readWorkspacePresentation`（内置目录）+ `commandsService`/`skillsService`/`subagentsService`；
  - IME composing 不响应，面板打开时 Enter 不发送。
- Provider 常用模板：
  - 10 张卡片：Kimi 3（2 套餐 + API）、MiniMax 2（套餐 + API）、GLM 4（2 套餐 + 2 API）、DeepSeek 1；
  - 保留“全部模板”折叠列表；新建时继承模板 `access.type` 与 `apiKeyManagementUrl`（GLM 套餐不再被降级为 `api-key`）。
- 启动连接降噪：
  - 正常启动不显示“连接中/正在连接…”；connected 仅保留 6px 状态点（可读文本供读屏）；
  - 模型列表、命令目录改为 connected 后后台加载，不阻塞会话可用。
- 人体工学：
  - 中文 IME Enter 不再误发送；
  - 输入框 1–8 行自适应，超过后内部滚动；
  - 会话默认跟随底部；上滚暂停；显示“回到底部”按钮；发送/切换会话恢复跟随。
- 版本：UI/桌面 `0.10.0`，关于页 `Phase 10 · 输入、模型与启动体验`。
- 验证：
  - 单测 **43 文件 / 300 通过**；
  - `e2e-smoke` PASS；`e2e-ux` PASS（含 `/` 面板、IME、输入框高度、Provider 卡片、回到底部）；
  - `e2e-resilience` PASS；视觉 **52 张**通过（新增 `slash-menu`）；
  - `test-startup` 5 组、`test-data-tools` 5 组、核心边界 PASS；
  - 桌面四项 **4/4 PASS**（staging / lifecycle / win-unpacked / portable，均为 0.10.0）；
  - `doctor --deep` 20 OK / 0 WARN / 0 FAIL（提交后重建 UI 复核）。
- 产物：`release/dcode-0.10.0-portable.exe`（138MB）、`dcode-0.10.0-win-x64.exe`（154MB）、`dcode-0.10.0-win-x64.zip`（199MB）。

## P2-0 真实模型结果（2026-12-02）

- Provider：DeepSeek 官方 API（内置模板 `deepseek`），默认模型 `deepseek-v4-pro`，reasoningLevel `max`。
- 读取任务：`Read` README.md → success，助手正确回答第一行；约 9.5s / 221 output tokens。
- 写入任务：`Write` 创建 `dcode-real-check.txt` → 审批 `allowOnce` accepted → `Read` 读回 `DEEPSEEK_OK`；约 13.5s / 350 output tokens。
- UI：3030 页面显示 `deepseek-v4-pro`、工具卡、结果、221 tok、上下文 3%。
- 错误：无鉴权/协议/限流错误。
- 证据：`artifacts/real-model/`（gitignored）；决策：[ADR-003](../docs/adr/ADR-003-first-real-provider.md)。

## 2026-12-02 复核结果

- Git：`main` 工作区干净；Phase 0/1 tag 之外，Phase 2 依次有 `p2-start`、`p2-real-model`、`p2-mcp`、`p2-sessions`、`p2-skills`、`p2-probe`、`p2-rewind`、`p2-subagent`、`p2-mcp-tools`、`p2-context`、`p2-provider`、`p2-feature-complete`、`phase-2-done`。
- 测试：`pnpm --filter @dcode/ui test` → 11 个文件 / 51 个测试全部通过；`bash scripts/e2e-smoke.sh` → PASS（EXIT 0）。
- 核心边界：`bash scripts/verify-references.sh` → 参考源码未被修改。
- 文档一致性：`AGENTS.md`、`plans/roadmap.md`、`progress/status.md` 已同步到 Phase 2；新增 ADR-003 与 P2 计划。
- 密钥边界：Key 仅写入 gitignored 的 `provider_config.json`；`git grep` 确认未进入版本库。

## 新会话模式恢复竞态修复（2026-12-07，已验证）

> 分支：`fix/new-session-mode-snapshot-race`；经验记录：EXP-0084。

- 用户反馈：工作区上次选择“完全访问”后新建会话，提示“新会话未能恢复完全访问：会话快照尚未就绪，请稍后重试”。
- 根因：V4 订阅响应严格 ACK-only，initial snapshot 在 ACK 后作为 notification 到达；dcode 只等订阅 ACK 就立即恢复本地模式，空视图没有 `logEpoch`，CAS 水位守卫抛错。核心创建时已继承项目 permission mode，命令尚未发出，实际权限未受影响。
- 修复：首帧屏障抽取为 `ConversationSnapshotBarrier` 独立模块，会话订阅等待当前 topic + subscriptionId 的首个 snapshot；ACK 前早到帧暂存并按 subscriptionId 过滤，旧订阅帧不再污染新会话；模式切换等待快照，同值模式不再发送冗余 CAS。新建会话入口同时清理上一条模式恢复错误。
- 验证：UI **54 文件 / 389 单测 PASS**；标准构建（含 `version.json`）通过；定向 Oxlint 0 error（5 条存量 warning）；smoke / UX / Provider E2E 全部 PASS（UX / Provider 使用 `%TEMP%` 隔离 credential secret 绕过本机 Credential Manager 环境故障）。
- **桌面产物**：zip / NSIS / portable 已重建；`win-unpacked/dcode.exe` 与 portable 烟测均为 `connected=true`、`workspace-restart=persisted`。

## 最近完成

- 2026-12-24：**Phase 27 对话与网页搜索文档已批准**：ADR-012 接受，DSH `dsh-v0.4.0-alpha.1` 核对完成，默认 DeepSeek Search API，智谱可选；分支 `phase/27-chat`，下一步进入 27.0 真实接入验证。
- 2026-12-16：**Phase 21 状态栏实时 Token 速率通过独立验收**：3s 窗口接收速率估算、TTFT/停顿、官方 usage 校准与空闲精确请求指标；UI 65 文件 / 471 单测、构建、smoke 60fps、UX、视觉 80、Lint 0 error、核心边界通过。
- 2026-12-10：**Phase 19 已发布 `0.15.0`**：DSH 风格读数 + 运行态/子 Agent + 统计范围 + 统一浮层 + 窄屏降级；修正 V4 窗口计数后 56 文件 / 405 单测、smoke 60fps、UX、Provider、视觉 68、类型/Lint/架构/核心边界通过；tag `phase-19-done` / `v0.15.0`。
- 2026-12-10：**v0.14.0 已发布**：会话快照竞态、桌面包能力资产/根目录发布、Phase 18 对话宽度已合并 `main`；UI 391 单测、smoke/UX/视觉 64、桌面 7/7 与核心边界通过。
- 2026-12-10：**Phase 18 对话内容宽度修复已验证**：`1440px` 内容列统一对话/输入区/状态栏，移除正文 `72ch`、工具 `820px`、思考 `76ch` 二级限制；55 文件 / 391 单测、构建、smoke 60fps、UX 1280/1600/768、视觉 64、类型/Lint/架构/核心边界通过。
- 2026-12-07：**Phase 14 已收口**：全局工具折叠保留最终结论；多工具组独立、状态摘要、当前目标、错误自动展开、IO 复制、无轮次头工具组与 600px 窄屏覆盖；364 单测、smoke、UX、视觉 60、核心边界、独立验收 PASS；已合并 `main`，tag `phase-14-done`。

- 2026-12-03：**Phase 9 工程完成并收口**：Electron 壳、Server 生命周期、原生目录桥、自包含 staging、Windows `zip`/`nsis`/`portable`；258 单测；11/11 回归 PASS；桌面四项全 PASS；tag `p9-done` / `phase-9-done`。
- 2026-12-03：**Phase 9 工程主体完成**：Electron 壳、Server 生命周期、原生目录桥、自包含 staging（便携 Node + 44 个外部依赖 + runtime host + UI）、Windows `zip`/`nsis`/`portable` 产物；staging 隔离/生命周期/打包烟测均跑通；剩余 0.9.0 最终回归、Gate 与合并。
- 2026-12-03：**Phase 8 工程完成并收口**：四档模式选择器（计划/变更前确认/自主/完全访问，完全访问需勾选风险确认，按工作区持久化并在新会话继承）；计划面板默认收起（摘要 + 展开）；DSH 四段式状态栏（轮步·速度、累计·缓存命中、最近一轮、上下文环，含明细浮层）；UI 0.8.0；258 单测；UX E2E PASS；视觉 48 张零差异；最终回归 **10/10 PASS**；tag `p8-done` / `phase-8-done`。
- 2026-12-03：**Phase 8 启动（P8-0）**：第四轮反馈审计（UX-042…047）、协议/DSH 取证、Phase 9 计划与 ADR-005 落库；分支 `phase/8-composer`，tag `p8-start`。
- 2026-12-03：**Phase 4–7 整合进 `main`**：`main` 从 `phase-3-done` 快进至 `5632273`（44 个提交）；新增 annotated tag `phase-4-rc`；`p7-start`/`p7-done` 改为 annotated；删除 8 个已合并阶段分支，仅保留 `main`。G4 仍待 2026-12-17；版本 tag 口径后在 Phase 9 收口时更新为 `v0.9.0`。
- 2026-12-03：**Phase 7 工程完成并收口**：输入框聚焦不再改变表面；上下文改为环形触发器 + 264px 锚定浮层（三行图例/分段条）；模型改为“模型/推理等级”两级菜单并修复 `switchModelConfig` 缺少 `baseRevision`；关于页 0.7.0 + 产品阶段；236 单测；**最终回归 10/10 PASS**；视觉 32 张；合并回 `phase/4-stability`，tag `p7-done`。
- 2026-12-03：**Phase 7 启动（P7-0）**：第三轮反馈审计（UX-034…041）与计划落库；参考 DSH `ContextMeter`/`ModelSelect` 源码；分支 `phase/7-polish`，tag `p7-start`。
- 2026-12-03：**Phase 6 工程完成并收口**：P6-1 目录选择器（`projectService.readDirectory`，面包屑/路径编辑/快捷位置/键盘/错误态）、P6-2 中性表面（气泡/输入/模型/主按钮）、P6-3 焦点几何（24px icon-only，加号中心 0 误差）、P6-4 细节巡检；223 单测；**最终回归 10/10 PASS**；视觉 24 零差异；ADR-004；合并回 `phase/4-stability`，tag `p6-done`。
- 2026-12-03：Phase 5 收口（tag `p5-done`）：工作区树/当前会话归档/设置导航/视觉与交互；205 单测。
- 2026-12-02：Phase 0 完成（ADR-001/002、DSH/ZCode 基线、S1–S5、G0）。
- 2026-12-02：Phase 1 MVP 完成：连接、时间线、工具卡、审批、diff、刷新恢复、真实 Read→Edit 闭环。
- 2026-12-02：Phase 2 部分：sessions-index 会话列表/切换、模型选择、计划面板、用量。
- 2026-12-02：Phase 3 部分：轨迹搜索、Ctrl+N、暗色/亮色主题（持久化）。
- 2026-12-02：Phase 4 部分：ZCode Server 直接托管 dcode UI（3030）、启动脚本、运行手册、状态报告。
- 2026-12-02：启动脚本端到端验证通过：`scripts/start-dcode.sh` → 发送“你好” → 收到 mock 回复。
- 2026-12-02：真实 Provider 配置路径验证（模板 + 占位 Key 可加载模型）。
- 2026-12-02：P2-0 完成：DeepSeek 真实模型读取、写入+审批、UI 展示全部通过。
- 2026-12-02：P2-5 第一步完成：MCP 状态视图（6 个 server、5 已连接、63 个工具、失败原因可见）。
- 2026-12-02：P2-2 完成：会话重命名、归档/恢复、标题搜索，含 4 个单测与浏览器闭环。
- 2026-12-02：P2-6 完成：能力页展示 15 个 Skills、8 个 Commands；命令可填入输入框。
- 2026-12-02：P2-7 完成：轮级文件回滚预览（safe/unsafe/ignored）+ 冲突禁用 + 显式确认；真实模型写入后回滚删除并校验文件消失。
- 2026-12-02：P2-8 完成：subagent 只读卡片 + 状态栏统计；真实 DeepSeek Explore 子 Agent 验证。
- 2026-12-02：P2-5 完成：MCP 实际调用工具名/次数/状态追溯；真实 documents get_view 调用验证。
- 2026-12-02：P2-3 完成：上下文面板（缓存/组成/累计）+ compact 标记；真实 `/compact` 验证。
- 2026-12-02：P2-1 完成：Provider 设置页（模板 + Key + BaseURL）；隔离实例创建/更新并落盘校验。
- 2026-12-02：Phase 2 Gate 通过：新增 `scripts/e2e-smoke.sh` 跨进程冒烟（mock LLM + 隔离 Server + Edge），连续 PASS，tag `phase-2-done`。
- 2026-12-02：P3-1.1 完成：设计 token（暖白/墨色/黛青）+ 全局 focus/滚动条/动效原语；51 单测、构建、冒烟 EXIT 0；明暗截图与 AA 对比度记录。
- 2026-12-02：P3-1.2 完成：外壳间距/层级统一、960px 内容列、输入区与状态栏对齐；修复主题切换闪白与窄屏 main 0 宽；820px 无横向滚动。
- 2026-12-02：P3-2.1 完成：安全 Markdown 解析器（标题/列表/代码/表格/引用/链接），16 个单测；HTML 与危险链接降级为文本。
- 2026-12-02：P3-2.2 完成：助手消息 Markdown 渲染、动作行独立、复制可用；移除赞/踩/分叉占位；E2E 断言 Markdown 与复制。
- 2026-12-02：P3-3.1 完成：代码块 banner（语言/行数）、复制、>40 行折叠/展开；修复代码块宽度收缩；E2E 覆盖复制与折叠。
- 2026-12-02：P3-3.2 完成：零依赖语法高亮（TS/JS/JSON/CSS/HTML/Bash/Python），未知语言降级；96 单测；86KB/2000 行约 8–13ms。
- 2026-12-02：P3-4.1 完成：轮次分组、工具组折叠、轮次折叠与展开全部；E2E 用真实 Read 工具调用验证刷新后默认折叠。
- 2026-12-02：P3-4.2 完成：工具卡一行摘要（路径/状态/耗时）、默认折叠、展开参数/结果；结果 `{text}` 解包；118 单测。
- 2026-12-02：P3-5.1 完成：长消息折叠 + 轮次 content-visibility；500 轮基准 280ms / 19,919 节点 / 58.7fps；未引入虚拟滚动。
- 2026-12-02：P3-6.1 完成：Diff 统一/并排切换、并排配对算法；真实 Write 审批 + `?diff=1` 夹具验证；136 单测。
- 2026-12-02：P3-6.2 完成：大 diff 保护（>1500 行/200KB 默认 600 行，显式展开）；141 单测；E2E 展开/收起通过。
- 2026-12-02：P3-7.1 完成：审批风险说明、A/Shift+A/D 快捷键、安全默认焦点、输入框不劫持；真实 Write 审批 E2E 通过。
- 2026-12-02：P3-8.1 完成：计划/上下文面板组件化与统一；空上下文一行；`.main` flex 修复条件面板拉伸；153 单测。
- 2026-12-02：P3-9.1 完成：`Ctrl+K` 命令面板、`?` 快捷键帮助、Esc 关闭；160 单测；E2E 键盘路径通过。
- 2026-12-02：P3-9.2 完成：布局持久化（侧栏/视图/上下文）、窄屏抽屉、状态栏精简；165 单测；刷新恢复 E2E 通过。
- 2026-12-02：P3-10.1 完成：视觉基线脚本与 24 张基线（6 目标 × 明暗 × 1280/768），连续两次零差异；manifest 入库。
- 2026-12-02：**Phase 3 Gate 通过**：165 单测、构建、e2e EXIT 0、视觉 24 张零差异、参考源码通过；合并 `main`，tag `phase-3-done`。
- 2026-12-03：**P4-0.1 完成**：Phase 4 基线复核（165 单测 / 构建 / e2e PASS，perf 171ms·19,919 节点·60fps / 视觉 24 张零差异 / 参考校验通过）；Phase 4 计划落库；建立 `phase/4-stability` 分支与 `p4-start` tag。
- 2026-12-03：**P4-0.4 完成**：建立 `progress/dogfooding.md`（2026-12-03 → 2026-12-17），严重度分级与问题台账；种入 DF-001…DF-010。
- 2026-12-03：**P4-0.2 完成**：构建生成 `dist/version.json`（UI 版本/构建 commit/核心 commit/Node）；设置页“关于”展示；178 单测；e2e 断言通过。
- 2026-12-03：**P4-0.3 完成**：`scripts/verify-core-boundary.sh` 校验工作副本 17,522 个核心文件；仅 workspace/lock 两处允许差异；自测 5 用例通过；文档 `docs/core-boundary.md`。
- 2026-12-03：**P4-1.1 完成**：`scripts/doctor.sh` 18 项环境体检（Node/pnpm/工作副本/构建/runtime host/数据/端口/版本一致性），支持 `--json` 与 `--deep`；自测与负例通过。
- 2026-12-03：**P4-1.2 完成**：`scripts/healthcheck.sh` 校验 server-info/UI 首页/version.json/核心版本/workspace；隔离启停自测通过；记录 EXP-0038（Windows 后台进程停止）。
- 2026-12-03：**Phase 4 第一批收口**：6 个增量完成；`git` 干净；最终构建 `version.json` 对应 HEAD；178 单测 / doctor 20 OK / e2e PASS / 视觉 24 张零差异；证据 `artifacts/phase4/batch1-final-2026-12-03.txt`。
- 2026-12-03：**P4-1.3–1.5 完成**：启动端口预检、`run/dcode.json` 运行清单（记录 Windows 监听 PID）、`logs/dcode.log` 落盘与 10MB 轮转、`status`/`stop`；`test-startup.sh` 5 组用例全部 PASS。
- 2026-12-03：**P4-2.1–2.4 完成**：`backup-data.sh`/`restore-data.sh`（tar.gz + manifest、逐文件哈希、路径安全、pre-restore 备份、运行中拒绝）；`test-data-tools.sh` 5 组用例；真实数据备份 PASS。
- 2026-12-03：**P4-3.1–3.4 完成**：全局错误边界（`?crash=1`）、指数退避重连（500ms→8s×8）、断线自动重连与会话历史恢复、诊断面板/脱敏 JSON；`e2e-resilience.sh` PASS；191 单测。
- 2026-12-03：**P4-4.1–4.4 完成**：升级手册；无网络完整演练（install/server/CLI/UI/184 单测/e2e）；实网检查上游 HEAD 仍为 `a4b4445`（no-op）；差异为空。
- 2026-12-03：**P4-5.1/5.2 完成**：运行手册/FAQ 刷新（三问/备份恢复/升级入口/故障表）；Windows `scripts/start-dcode.cmd` 实测 `--help` 通过。
- 2026-12-03：**最终回归 11/11 PASS**：构建、191 单测、e2e smoke、e2e resilience、视觉 24 零差异、启动/数据/doctor/核心边界；证据 `artifacts/phase4/final-regression-2026-12-03.txt`。
- 2026-12-03：**最终升级演练 PASS**：7 步全成功（install 119s / CLI 52s / 单测 191 / e2e）；manifest `artifacts/upgrade/20261203T015427Z/manifest.json`。

## 下一步

1. Phase 27（分支 `phase/27-chat`）先完成 27.0：独立读取 Provider 配置、无工作区启动、普通流式问答与取消、DeepSeek 真实结构化检索；记录协议、时延、权限、计费口径与脱敏证据。智谱仅在用户显式选择后验证，价格与配额未核实前不作为默认。
2. 27.1 交付普通对话：首页、独立历史、模型选择、草稿、流式停止、重试与设置返回，通过 AC01–04、AC09。
3. 27.2 交付联网问答：三档决策、首次说明、查询、回答、溯源、失败与恢复，通过 AC05–08、AC10。
4. 27.3 完成桌面与回归：跨重启、键盘、窄屏、权限边界、Code 与工作回归，AC01–12 全部通过并附证据后评审 G27。
5. 按 AGENTS.md 先用 `verification-plan.mjs` 生成对应计划，再执行 UI 单测、smoke、Provider、完整 UX、视觉、韧性、桌面 fast 与打包冷启动；同输入复用证据，发布前才跑 full。
6. G4 时间条件已满足，仍需在最终源码上复核全量回归与 `bash scripts/rehearse-upgrade.sh`，通过后再打 annotated tag `phase-4-done`；详见 [docs/phase-4-gate.md](../docs/phase-4-gate.md) 第 6 节。

## 阻塞项

- 无。

## 待决策

- Phase 27 智谱网络搜索的价格、配额与账号权限尚未核实；在确认前只保留为显式可选适配器。
- 模型原生网页搜索是否接入，取决于能否满足关闭、强制、来源绑定与取消契约；当前不默认启用。
- G4 最终收口时间与 `phase-4-done` 标签指向，需在最终回归和升级演练通过后确认。

## 变更记录

- 2026-12-24：Phase 27 文档收口；ADR-012 接受，核对 DSH `dsh-v0.4.0-alpha.1`，确定默认 DeepSeek Search API、厂商绑定凭据引用与智谱可选边界；分支 `phase/27-chat`，产品实现与自动化回归完成，真实搜索与独立验收待完成。
- 2026-12-02：初始化工作区；Phase 0 完成。
- 2026-12-02：Phase 1 MVP 完成并合并 main。
- 2026-12-02：Phase 2/3/4 部分能力并入 `phase/2-capabilities`。
- 2026-12-02：复核 P0/P1、修正文档阶段状态、新增 Phase 2 计划与 Provider 配置验证记录。
- 2026-12-02：ADR-003 + DeepSeek 真实模型验证完成（P2-0）。
- 2026-12-02：P2-5 第一步：MCP 状态视图与 4 个归一化单测。
- 2026-12-02：P2-2 完成：会话重命名/归档/恢复/搜索。
- 2026-12-02：P2-6 完成：Skills/Commands 能力页。
- 2026-12-02：P2-7 完成：检查点文件回滚（预览/冲突/确认/真实回滚）。
- 2026-12-02：P2-8 完成：子 Agent 只读卡片与状态栏统计。
- 2026-12-02：P2-5 完成：MCP 实际调用追溯（工具名/次数/状态）。
- 2026-12-02：P2-3 完成：上下文用量明细与压缩标记。
- 2026-12-02：P2-1 完成：Provider 设置页（模板/Key/BaseURL）。
- 2026-12-02：Phase 2 Gate 通过；跨进程冒烟可重复执行。
- 2026-12-02：Phase 3 启动；新增 `plans/phase-3-polish.md`（17 个增量），切分支 `phase/3-polish`。
- 2026-12-02：P3-1.1 完成：设计 token 与全局原语，明暗对比度全部 AA。
- 2026-12-02：P3-1.2 完成：应用外壳统一 + 主题切换/窄屏修复；E2E 独立数据目录。
- 2026-12-02：P3-2.1 完成：安全 Markdown 解析器与 16 个单测（尚未接入 UI）。
- 2026-12-02：P3-2.2 完成：Markdown 消息渲染、复制可用、移除假按钮；71 单测。
- 2026-12-02：P3-3.1 完成：代码块 banner/复制/折叠；82 单测、E2E 代码块路径通过。
- 2026-12-02：P3-3.2 完成：轻量语法高亮与 14 个词法/渲染测试；JS gzip +3KB。
- 2026-12-02：P3-4.1 完成：轮次/工具组折叠；E2E 真实 Read 工具调用。
- 2026-12-02：P3-4.2 完成：工具卡一行摘要/中文状态/耗时/展开详情。
- 2026-12-02：P3-5.1 完成：长消息折叠、content-visibility、500 轮基准。
- 2026-12-02：P3-6.1 完成：Diff 统一/并排、配对算法、Write 审批验证。
- 2026-12-02：P3-6.2 完成：大 diff 保护与显式展开；141 单测。
- 2026-12-02：P3-7.1 完成：审批风险/快捷键/安全焦点；149 单测。
- 2026-12-02：P3-8.1 完成：计划/上下文面板统一、空态与 flex 布局修复；153 单测。
- 2026-12-02：P3-9.1 完成：命令面板/快捷键帮助；160 单测。
- 2026-12-02：P3-9.2 完成：布局记忆/窄屏抽屉；165 单测。
- 2026-12-02：P3-10.1 完成：24 张视觉基线，连续两次零差异。
- 2026-12-02：P3-10.2 完成：G3 收口；合并 main；tag `phase-3-done`。
- 2026-12-03：Phase 4 启动；创建 `plans/phase-4-stability.md`（25 项拆分）；P4-0.1 基线复核通过；切分支 `phase/4-stability`，tag `p4-start`。
- 2026-12-03：Phase 4–7 整合进 `main`（`phase-4-rc`）；`p7-start`/`p7-done` 改为 annotated；删除已合并阶段分支。
- 2026-12-04：Phase 9 收口复核：258 单测 / smoke / UX / 视觉 48 / 桌面 4/4 / 启动 / 数据 / 韧性 / 边界 / doctor 全绿；文档口径统一；补打 `v0.9.0`。
- 2026-12-04：Phase 10 启动（P10-0）：第五轮反馈审计（UX-048…057）、计划与路线图落库；分支 `phase/10-ergonomics`，tag `p10-start`。
- 2026-12-04：Phase 10 工程完成并收口：`/` 命令面板、10 个 Provider 常用模板、连接降噪、IME/输入框/滚动；300 单测；UX E2E/视觉 52/桌面 4/4/启动/数据/边界/韧性 PASS；合并 `main`，tag `p10-done` / `phase-10-done` / `v0.10.0`。
- 2026-12-04：Phase 11 工程完成并收口：空 Provider 首启解耦、模板/自定义 Provider（协议/URL/Key/模型/思考）、Provider 编辑/测试连接、桌面 `nativeTheme` 主题持久化；331 单测；`e2e-provider`/smoke/UX/韧性/视觉 52/桌面 4/4/启动/数据/边界 PASS；`doctor --deep` 20 OK；合并 `main`，tag `p11-done` / `phase-11-done` / `v0.11.0`。
- 2026-12-05：Phase 12 工程完成并收口：账户/内置 Provider 下线、模板只填 Key、自定义模型折叠、Key 更换/清除、单展开编辑；339 单测；Provider/UX/smoke×2/视觉 52/桌面 4/4/启动/数据/边界/韧性 PASS；合并 `main`，tag `p12-done` / `phase-12-done` / `v0.12.0`。
- 2026-12-05：桌面工程优化工程完成：确定性的 UI/Server/CLI desktop-agent 构建、staging 调试文件与 sourcemap 清零、Electron locale 55→2、测试环境/定时器/失败清理加固；staging -38.3MB，zip/NSIS/portable -9.2%/-8.5%/-8.6%；桌面四项常规与污染环境均 4/4 PASS。

## Phase 5 收口（2026-12-03）

- 分支 `phase/5-uiux`（基于 `phase/4-stability`）；审计 `docs/research/uiux-audit-2026-12.md`；计划 `plans/phase-5-uiux.md`。
- 交付：工作区树（添加/切换/重命名/移除/持久化）、当前会话归档与自动切换、归档过滤/恢复、状态点；设置独立页面 + 二级导航（模型/关于/诊断）、Provider 搜索/展开/添加面板、诊断事件预览；SVG 图标、52px 顶栏、880px 输入区、统一边框/圆角/阴影；右键菜单、确认、toast、Ctrl+B/Ctrl+,、命令面板工作区命令。
- 验证：205 单测；`e2e-smoke.sh` PASS；新增 `e2e-ux.sh` PASS（当前会话归档/恢复、工作区增删切、右键菜单、设置导航、窄屏抽屉）；`e2e-resilience.sh` PASS；视觉基线 24 张零差异；`test-startup.sh` 5 组、`test-data-tools.sh` 5 组、核心边界通过；doctor 19 OK / 1 WARN / 0 FAIL（WARN=开发中未提交改动）。
- 证据：`artifacts/p5/`（审计截图、侧栏/设置/对话/右键菜单、`ux-e2e/` 截图与日志）、`docs/visual-baseline.json`。
- 标签：`p5-start`、`p5-sidebar`、`p5-settings`、`p5-visual`、`p5-done`。
- 已知限制：同一时刻只保持一个活动工作区的会话订阅；空白新会话尚未落 task index 时不会出现在已归档列表；右键菜单无子菜单/多选。
- 收口：已打 `p5-done`，并随 Phase 4–7 整合进 `main`（`phase-4-rc`）；G4 时间门控到 2026-12-17 再最终收口。
