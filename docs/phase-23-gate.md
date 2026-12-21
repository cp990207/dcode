# Phase 23 Gate：工具长时间运行的可感知性

> 日期：2026-12-18
> 计划：[plans/phase-23-tool-liveness.md](../plans/phase-23-tool-liveness.md)
> 调研：[docs/research/tool-liveness-ux-2026-12-18.md](../research/tool-liveness-ux-2026-12-18.md)
> 决策：[ADR-009](../adr/ADR-009-tool-liveness.md)

## 1. 交付范围

- 工具阶段拆分：输入中、等待开始、待审批、正在启动、执行中、等待结果、后台运行/结果待接收/终态。
- 工具组“已返回 N/T”、分阶段数量、当前目标与最长活跃耗时。
- 工具卡常驻 live strip：活跃计时、阶段说明、Bash 有界尾部、MCP 真实 progress、前台超时边界、停止入口。
- V4 `backgroundWorks` 展示、按需后台输出查询、两按确认取消。
- V4 只读时钟校准；高误差/旧 Host 退化为页面观察时长。
- 断线、陈旧状态、空输出、截断、停止失败与未知状态的诚实文案。
- 单测、真实长 Bash E2E、390px UX、明暗/窄屏视觉基线与文档。

## 2. 命令与结果

| 验收项 | 命令 | 结果 |
| --- | --- | --- |
| UI 类型检查 | 工作副本 `pnpm --filter @dcode/ui exec tsc -p tsconfig.json --noEmit` | ✅ 0 error |
| UI 单测 | 工作副本 `pnpm --filter @dcode/ui test` | ✅ 69 文件 / 532 测试通过 |
| 生产构建 | `bash scripts/build-dcode-ui.sh` | ✅ Vite build 通过 |
| 跨进程 smoke | `bash scripts/e2e-smoke.sh` | ✅ PASS |
| UX E2E | `bash scripts/e2e-ux.sh` | ✅ 连续两次 PASS；含 390px live strip 与停止按钮可点性 |
| 视觉基线 | `bash scripts/e2e-visual.sh --update` 后普通复跑 | ✅ 88 张通过；8 张新工具截图为有意更新 |
| 真实 Bash | `bash scripts/e2e-tool-liveness.sh` | ✅ 前台长命令 + 超时转后台 + 两按停止通过 |
| 核心边界 | `bash scripts/verify-core-boundary.sh` | ✅ 核心源码与参考快照一致 |
| 脚本 Lint | `oxlint scripts/e2e-tool-liveness.mjs scripts/e2e-visual.mjs scripts/e2e-ux.mjs` | ✅ 0 warning / 0 error |
| UI Lint | 工作副本 `pnpm exec oxlint`（改动文件） | ✅ 0 error；5 条既有 warning（max-lines / 既有 unused/fallback） |
| Whitespace | `git diff --check` | ✅ 通过 |

## 3. 关键证据

- 截图中的 `0/4` 是已结束工具数，不是百分比；旧汇总把 `inputStreaming` 全部计为 running，导致“4 运行中”。
- V4 `ToolCallScheduled` 已写完整 input 但状态仍为 `inputStreaming`，直到 `ToolCallStarted` 才变 running；新 UI 将其显示为“等待开始”。
- Bash `outputPreview` 实时链完整：默认 2 秒后约每秒一次，尾部 5 行摘要/100 行预览，最多 4096 字符。
- 前台超时默认 120 秒、默认上限 600 秒，且可被环境变量覆盖；普通命令超时可能转后台。UI 只显示请求值/默认策略，不承诺绝对完成时间。
- 真实 E2E 证据：`artifacts/phase23-tool-liveness/foreground-running.png`、`foreground-complete.png`、`background-running.png`、`background-cancelled.png`。
- 视觉基线新增 `tool-liveness` / `tool-background`，共 88 张；UX 增加 390px live strip 与停止按钮可点性断言。

## 4. 已知限制

- V4 未暴露实际解析后的 Bash timeout，无法显示绝对 deadline。
- 后台任务与具体 tool row 缺少通用结构化关联；有 `workId/anchorRowId` 时进入对应工具组，否则在会话级独立展示，空行快照也保留入口。
- 前台停止仍是“停止本轮”；单条前台 Bash 的进程树取消需要核心能力。
- 时钟校准失败时只显示页面观察时长；不把本地时钟与协议 Timestamp 直接相减。
- 输出预览与后台 8KB 快照不是完整日志。

## 5. 独立验收

✅ **独立验收 `passed=true`**（2026-12-18）。全新验证者只读复跑并返回非空 evidence：

- `git diff --check`、变更范围与核心边界通过；构建前后根仓 `git status --short` 完全一致。
- UI 类型检查 0 error；69 文件 / 532 单测通过。
- smoke 通过；UX E2E 连续两次通过，均包含 390px live strip 与停止按钮可点性断言。
- 视觉基线 88 张通过；真实 Bash 前台长命令、超时转后台、输出读取与两按停止通过。
- 脚本/UI Lint 0 error（5 条既有 warning）；静态反证未发现测试改弱、伪造进度/ETA、阶段误计、后台取消缺少 `workId`/两按确认、matched work 重复计数或未校准计时共享观察起点。
- 生产构建通过；主 chunk 大于 500 kB 的既有提示不影响结果。

证据：`artifacts/phase23-tool-liveness/independent-verification.json`（gitignored）。Phase 23 已提交为 `7948c93`，并随 Phase 24.1 合并 `main`；未单独创建 Phase 23 tag。

## 6. 独立审查修复

第一轮独立审查提出 6 项 P1，均已修复并补回归：

1. 未校准计时改为按 `rowId`、活跃周期与时钟域独立观察，新工具不再继承旧工具等待时间。
2. 时钟校准增加 `expiresAt`；刷新失败清除旧校准并退避 60 秒，过期后强制显示观察时长。
3. 空行快照也渲染会话级后台 Bash，保留输出与停止入口。
4. 未知工具状态显示“状态未知”，不再落入“已返回”。
5. `row.workId` 作为权威身份；存在冲突时不再回退到 `anchorRowId`。
6. `stop` 校验 V4 ACK 并向上抛错；composer 捕获显示，工具卡保留错误提示。

同时修复 P2：未校准常驻文案显示“已观察”、后台任务按结构化归属进入对应组否则会话级展示、结果待接收从 `endedAt` 起算、仅活跃输出预览标为实时、工具卡不再单点绕过后台两按停止、页面隐藏时暂停计时刷新。

第二轮复核新增修复：组头阶段计数统一从 work-aware activities 派生，匹配后台运行不再重复计为执行中；后台任务行按 `workId + domainKey + active 周期` 独立观察；旧连接校准异常不污染新连接退避。最终复核无 P0/P1。

第三轮独立验收发现一条 UX 竞态：刷新后 connected 先于首个会话 snapshot，模式菜单可在 CAS 水位到达前点击，首次运行报“会话快照尚未就绪”，复跑才通过。已将 `data-session-state=ready` 收紧为同时要求 `sessionId + logEpoch`，快照未到时禁用 composer 的模式/模型控制；UX E2E 统一等待真实 snapshot 就绪，未放宽业务断言。修复后 UX 连续两次通过，并复跑构建、类型检查、532 单测、smoke、视觉 88 张、真实 Bash 前台/后台与核心边界。
