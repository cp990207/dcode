# 工具长时间运行的可感知性调研

> 日期：2026-12-18
> 触发：用户截图显示 4 条 Bash 调用为“0/4 · 4 运行中”，其中 3 条显示“输入中”，长时间没有结果，感觉工具卡死。
> 结论：问题不是缺少动画，而是 UI 混淆了参数输入、等待开始、审批、执行、结果待交付与后台运行。ZCode V4 已提供真实耗时、Bash 尾部预览、后台任务、时钟校准、后台输出查询与取消能力，可以在不改核心的前提下补齐可信的运行反馈。

## 1. 截图与现状根因

截图对应 dcode `ToolGroup` / `ToolCard`：

- `0/4` 由 `settled/total` 计算，`settled = succeeded + failed + cancelled`，表示已结束工具数，不是百分比进度。
- `summarizeToolRun` 把 `inputStreaming`、`running`、`resultPending` 全部计入 `running`，因此组头显示“4 运行中”。
- V4 `ToolCallScheduled` 写入完整 `input` 后仍保持 `status="inputStreaming"`，直到 `ToolCallStarted` 才改成 `running`。所以截图中 3 条“输入中”很可能已经调度、只是在等待执行，而不是模型还在生成参数。
- 工具卡只在终态显示 `durationMs` 或 `startedAt/endedAt` 差值；运行中没有计时。
- `outputPreview` 已被 dcode 当作普通结果文本读取，但没有“实时尾部预览”标签、字节/行数或最终结果边界。
- `SessionView` 完全忽略 `snapshot.backgroundWorks`，Bash 超时转后台后无法在工具组中看到真实后台状态。

证据：

- `workbench/apps/dcode-ui/src/zcode/turns.ts:69-86`
- `workbench/apps/dcode-ui/src/app/ToolCall.tsx:54-135,150-200`
- `workbench/apps/dcode-ui/src/zcode/toolDisplay.ts:90-107,170-178`
- `workbench/.work/zcode/apps/zcode-cli/packages/bootstrap/src/zcode-protocol-v4/product-projection.ts:3735-3792,3795-3805`
- `workbench/.work/zcode/packages/shared/src/zcode-protocol-v4/rows.ts:213-241`

## 2. ZCode V4 的真实数据能力

### 2.1 工具状态与时间

`toolCall` 的正式状态只有：

```text
inputStreaming / pendingApproval / running / success / error / cancelled
```

时间字段：

- `createdAt`：行创建时间，可表示参数输入/排队已等待多久。
- `startedAt`：`ToolCallStarted` 的服务端时间。
- `endedAt`：结果或错误事件的服务端时间。
- `progress.updatedAt`：MCP 进度通知时间。
- `durationMs`：dcode 兼容读取的字段；正式 V4 tool row 主要依赖 `startedAt/endedAt`。

协议明确要求 Timestamp 使用 CLI 时钟，客户端不能直接拿本地时钟相减。现有传输层提供两种合规校准方式：

1. `hello.serverTime` 用于首次校准；
2. `queryConversationCommandsV4({ clock: true })` 返回 `receivedAt/sentAt`，配合 `calibrateLocalTtftClock` 得到 `offsetMs/errorMs`。

本轮采用第二种，因为它是现成的有界只读查询，并带误差判定；误差超过 10ms 时不启用服务端时钟，退化为页面观察时长。

证据：

- `workbench/.work/zcode/packages/shared/src/zcode-protocol-v4/core.ts:19-21`
- `workbench/.work/zcode/packages/shared/src/zcode-protocol-v4/transport.ts:52-75,174-202`
- `workbench/.work/zcode/packages/shared/src/local-ttft/contract.ts:42-85,196-198`
- `workbench/.work/zcode/apps/zcode-cli/packages/bootstrap/src/zcode-protocol-v4/v4-gateway.ts:2840-2849`
- `workbench/.work/zcode/packages/ui/src/v4/agentConversationTransport.ts:101-129`

### 2.2 Bash 实时输出

Bash adapter 在运行中通过 `ToolCallProgress` 发送：

- `elapsedMs`
- `stdoutBytes/stderrBytes/outputBytes`
- `stdoutTail/stderrTail`
- `outputPreview`

V4 只把 `outputPreview` 投影到 Bash 行；MCP 百分比走 `row.progress`，两者不会互相覆盖。

`outputPreview` 是有界尾部内容：

```text
text      最近 5 行
fullText  最近 100 行 / 最多 4096 字符
totalLines / totalBytes / linesEstimated
```

默认前 2 秒不发送预览，之后约每 1 秒读取一次。无新输出时也可能收到相同的空预览，因此“有预览事件”不等于“有新输出”。

证据：

- `workbench/.work/zcode/apps/zcode-cli/packages/core/src/tool/handlers/bash.ts:483-509`
- `workbench/.work/zcode/apps/zcode-cli/packages/bootstrap/src/zcode-protocol-v4/product-projection-bash-progress.ts:13-38`
- `workbench/.work/zcode/apps/zcode-cli/packages/bootstrap/src/zcode-protocol-v4/product-projection.ts:3808-3847`
- `workbench/.work/zcode/packages/shared/src/execution-output-preview.ts:3-14`
- `workbench/.work/zcode/apps/zcode-cli/packages/adapters/src/exec/bash-output-preview.ts:3-36`
- `workbench/.work/zcode/apps/zcode-cli/packages/adapters/src/exec/execution-utils.ts:14-16`

### 2.3 超时与后台移交

核心默认值：

- 默认前台超时：120,000ms；
- 默认最大前台超时：600,000ms；
- 可由 `BASH_DEFAULT_TIMEOUT_MS` / `BASH_MAX_TIMEOUT_MS` 覆盖。

行为：

- 显式 `run_in_background=true`：没有前台执行超时；
- 普通前台命令：超时后通常转后台，进程继续；
- 以 `sleep` 开头的前台命令不走自动后台路径，可能被直接超时；
- 超过 25 秒的前台 sleep 会在执行前被拒绝。

因此 UI 不能把“前台上限”说成“最晚完成时间”。本轮只显示：

- 请求中显式 `timeout`；
- 未填写时的核心默认策略；
- “到限后可能转后台，不代表命令完成”；
- 已超过请求时限但仍未终态时，提示“可能正在收尾或转后台”。

V4 行没有实际解析后的 timeout，也没有暴露环境变量覆盖，所以不存在可诚实展示的绝对 deadline。

证据：

- `workbench/.work/zcode/apps/zcode-cli/packages/core/src/tool/bash-timeout-policy.ts:6-35`
- `workbench/.work/zcode/apps/zcode-cli/packages/core/src/tool/handlers/bash-background-policy.ts:3-9`
- `workbench/.work/zcode/apps/zcode-cli/packages/core/src/tool/handlers/bash.ts:229-268,523-566`
- `workbench/.work/zcode/apps/zcode-cli/packages/adapters/src/exec/node-execution-adapter-lifecycle.ts:114-317`

### 2.4 后台任务与输出查询

V4 `backgroundWorks` 是独立权威投影：

```text
workId / kind / title / status / startedAt / endedAt
resultSummary / cancellable / blocked / anchorRowId
```

状态：

- `running`：后台进程仍运行；
- `resultPending`：进程已结束，结果在 continuation inbox 等待前台空闲；
- `failed` / `cancelled`：终态。

现有公开服务还提供：

- `backgroundBashOutputV4({ sessionId, workId })`：一次最多 8192 字节的输出快照；
- `cancelBackgroundWork { workId }`：取消后台任务。

重要限制：Bash 前台调用转后台后，tool row 只返回模型可见的说明文本，没有结构化 `backgroundTaskId`；`backgroundWorks.anchorRowId` 当前也可能为 null。因此 dcode 不解析文案、不猜关联：有 `workId/anchorRowId` 时进入对应工具组，否则在会话级独立展示。

证据：

- `workbench/.work/zcode/packages/shared/src/zcode-protocol-v4/snapshot.ts:400-419`
- `workbench/.work/zcode/packages/shared/src/background-bash-output.ts:3-24`
- `workbench/.work/zcode/packages/services/src/zcode-agent/zcodeAgent.ts:1066-1068`
- `workbench/.work/zcode/packages/services/src/zcode-agent/zcodeAgentService.ts:7632-7657`
- `workbench/.work/zcode/packages/shared/src/zcode-protocol-v4/command.ts:358`
- `workbench/.work/zcode/apps/zcode-cli/packages/bootstrap/src/zcode-protocol-v4/product-projection.ts:5441-5557`

## 3. DSH `0.3.0-rc.3` 参考

本轮通过 `cordis_inspect` 与安装内源码核实运行版本为 `0.3.0-rc.3`，不是旧仓库快照。

### 3.1 可复用模式

1. **阶段分离**：DSH 客户端区分 `preparing`、`running`、`ok/error/stopped`；审批/问题由独立交互面板接管。
2. **三层时钟**：运行中 Turn、后台 Job、已结束 duration/relative time 分开；运行中每秒更新，断线暂停，恢复后重算，秒数不向读屏播报。
3. **终端卡片**：运行中只显示命令 banner，展开后显示有界尾部、截断提示与 spill 信息。
4. **按需订阅输出**：Activity 行展开后才读取 `job.follow`，避免所有历史任务持续拉取。
5. **两按停止**：第一次 armed，第二次才真正取消；`stopping` 是真实状态，不等于已经停止。
6. **状态不只靠颜色**：文字、图标、shimmer 与读屏文本共同表达运行态；reduced motion 关闭动画。

DSH 源码证据：

- `@deepseek-ai/dsh-client-ui-conversation/src/client/contract/records.ts:297-312`
- `@deepseek-ai/dsh-client-ui-tool/src/client/tool/models/tool-call-model.ts:19-20,421-423`
- `@deepseek-ai/dsh-client-ui-chat/src/client/chat/RunningStatus.tsx:25-45`
- `@deepseek-ai/dsh-client-ui-chat/src/client/chat/message-chrome.ts:12-13,54-63`
- `@deepseek-ai/dsh-client-ui-jobs/src/client/JobActivityViews.tsx:49-70,118-145,169-176,197-233`
- `@deepseek-ai/dsh-client-ui-session-panel/src/client/ActivitySection.tsx:600-637`

### 3.2 不应照搬

- DSH Bash 工具卡本身也没有 elapsed；实时输出在 Activity 后台任务面板。dcode 的 V4 已有 `outputPreview`，可以直接提供更好的行内反馈。
- DSH 没有命令级 heartbeat/stale 状态；150ms pump 只是输出拉取，不是心跳。
- DSH 后台默认没有执行 deadline；不能把它当作“最晚完成”的承诺。
- DSH 文档承认 Web 任务列表尚未标记哪个 running row 仍在被工具调用等待；dcode 应保持阶段与后台任务分开，避免重复或错误关联。
- 真正停止依赖进程组 / Windows Job Object / `taskkill /T`，不能把前端 abort 当作进程已停止。

## 4. 外部编码工具对照

调研日期为 2026-12-18；版本与确定性来自官方文档、官方 changelog 或固定版本源码。

| 工具 | 运行态与 elapsed | 输出与超时 | 停止/权限 | 本轮借鉴 |
| --- | --- | --- | --- | --- |
| Claude Code 2.1.352 | spinner 与 elapsed；VSCode working line 区分 thinking/starting/慢 Stop hook | Bash 输出写文件；前台默认 2m、上限 10m，超时可转后台；后台无时限 | `Ctrl+B` 转后台、`/tasks` 停止；权限有独立标签 | moved-to-background 必须是明确结果状态；reduced motion 不删除计时 |
| Codex CLI 0.178.0 | `Working (0s • esc to interrupt)`；独立 pause-aware timer | `ExecCommandOutputDelta` 有界预览；`yield_time_ms` 是返回 session 的等待预算，不是 timeout | 后台终端跨 turn 存活，`/ps` 查看、`/stop` 关闭；审批在启动前 | timer 与动画解耦；后台数量使用真实计数 |
| Cursor legacy / Grok Build | legacy 有稳定 working 行与 optional elapsed；现行 TUI 有 running turn 取消 | legacy 长 Shell 显示最新输出、保留 partial；agent Shell deadline 未公开 | legacy follow-up 可把运行中工具转后台；现行 `/tasks`、`Ctrl+B`、kill | 最新输出而非最旧输出；查看与终止分开 |
| Gemini CLI 0.74 / 0.75 preview | Pending/Executing/Confirming/Success/Canceled/Error；审批等待暂停 elapsed | 1s flush、100k live buffer；默认 300s 无输出终止；5/20/30/60/120s 静默分层 | `Ctrl+C` 取消 request；后台列表与 kill 独立 | “暂无输出”“等待输入”“静默工作”分开；无输出提示不是健康心跳 |
| OpenCode v2.6.3 | active/idle session 与 interrupt/background/timeline 动作；逐工具 elapsed 未公开 | 前台默认 2m；后台默认无 timeout；完整输出进 managed file | `Esc` 中断 session、`Ctrl+B` 后台、`Ctrl+D` kill；`ask` 是权限等待 | 输出 viewer 与 kill 分离；后台无 timeout 要写清楚 |
| Aider v0.86.0 | 未公开结构化 Shell 状态/elapsed；`--stream` 只指 LLM | `/run` 命令结束后展示；`--timeout` 只约束 API | `Ctrl+C` 保留 partial LLM response；Shell partial 未公开 | 不把 API timeout/LLM stream 当 Shell 能力 |

主要一手来源：

- Claude Code：[Tools](https://code.claude.com/docs/en/tools-reference.md)、[Interactive mode](https://code.claude.com/docs/en/interactive-mode.md)、[Accessibility](https://code.claude.com/docs/en/accessibility.md)、[Changelog](https://code.claude.com/docs/en/changelog.md)
- Codex CLI：[shell schema](https://github.com/openai/codex/blob/rust-v0.178.0/codex-rs/core/src/tools/handlers/shell_spec.rs)、[process manager](https://github.com/openai/codex/blob/rust-v0.178.0/codex-rs/core/src/tools/handlers/unified_exec/process_manager.rs)、[live output](https://github.com/openai/codex/blob/rust-v0.178.0/codex-rs/tui/src/exec_cell/live_output.rs)、[status timer](https://github.com/openai/codex/blob/rust-v0.178.0/codex-rs/tui/src/status_indicator_widget/timer.rs)
- Cursor / Grok Build：[legacy changelog](https://cursor.com/docs/cli/changelog.md)、[Terminal shortcuts](https://docs.grok.com/build/keyboard-shortcuts.md)、[Background tasks](https://docs.grok.com/build/features/background-tasks.md)、[SDK types](https://docs.grok.com/build/agents-window/sdk/typescript.md)
- Gemini CLI：[configuration](https://geminicli.com/docs/reference/configuration/)、[shell source](https://github.com/google-gemini/gemini-cli/blob/v0.75.0-preview.1/packages/core/src/tools/shell.ts)、[tool status](https://github.com/google-gemini/gemini-cli/blob/v0.75.0-preview.1/packages/cli/src/ui/components/messages/ToolShared.tsx)、[inactivity status](https://github.com/google-gemini/gemini-cli/blob/v0.75.0-preview.1/packages/cli/src/ui/hooks/useShellInactivityStatus.ts)
- OpenCode：[Tools](https://opencode.ai/docs/tools/)、[Permissions](https://opencode.ai/docs/permissions/)、[Keybinds](https://opencode.ai/docs/keybinds/)、[Releases](https://github.com/anomalyco/opencode/releases)
- Aider：[Commands](https://aider.chat/docs/usage/commands.html)、[Options](https://aider.chat/docs/config/options.html)、[Tips](https://aider.chat/docs/usage/tips.html)、[v0.86.0](https://github.com/Aider-AI/aider/releases/tag/v0.86.0)

横向结论：

1. **elapsed 是真实数据，ETA 不是**：未找到任何主流工具为任意 Shell 命令承诺可靠 ETA；dcode 不添加完成倒计时。
2. **无输出至少有四义**：安静运行、等待交互输入、输出重定向、传输失联。dcode 当前只诚实报告“未收到新状态”，不宣称卡死检测。
3. **timeout 至少有三义**：前台等待预算、绝对执行 deadline、输出不活跃 timeout。Claude/OpenCode 的前台预算可能转后台；Codex 的 `yield_time_ms` 不是 timeout；Aider 的 `--timeout` 只约束 API。
4. **停止至少有四义**：停止 turn、停止单命令、停止全部后台任务、前台转后台。dcode 本轮只新增“停止本轮”和“停止指定后台 Bash”。
5. **并行计数必须真实**：总数已知且每个子项有独立终态时才显示 `N/T`；未知总量只显示阶段数量。
6. **可访问性优先**：状态用文字与 `role=status`，输出 chunk 不逐个播报；reduced motion 只关闭动画，不冻结 timer。

应避免的反模式：无限 spinner、把 yield/API timeout 当 Shell deadline、超时转后台却显示失败、把审批等待算进执行时间、无输出就提示卡死、伪造 ETA/百分比、reduced motion 冻结计时。

## 5. 选定方案

### 5.1 工具阶段模型

```text
inputStreaming + 无完整 input → 输入中
inputStreaming + 有完整 input → 等待开始
pendingApproval               → 待审批
running                       → 执行中
resultPending                 → 等待结果
success/error/cancelled       → 已返回
backgroundWorks.running       → 后台运行中
backgroundWorks.resultPending → 后台结果待接收
```

### 5.2 常驻 live strip

每个活跃工具卡在头部下常驻显示：

- 当前阶段与一句可操作说明；
- 校准后的活跃耗时；
- 最新输出尾行或“暂无输出”；
- Bash 前台上限/默认策略；
- 30 秒、2 分钟未收到新状态的提醒；
- 停止本轮或后台停止入口。

工具组头部同步显示“已返回 N/T”、分阶段数量、当前目标和最长活跃耗时。

### 5.3 输出与进度

- Bash `outputPreview.fullText` 只放在“实时输出（尾部）”，显示真实字节/行数，最终结果仍放“结果”。
- MCP 仅在 `fraction` 存在时显示确定进度条；只有 message 时显示文字，不造百分比。
- 空输出、截断、旧 Host 不支持、查询失败都有独立文案。

### 5.4 后台 Bash 列表

- 只展示 `backgroundWorks` 中 `kind="bash"` 的权威任务。
- 有结构化工具归属时进入对应组；无归属时在会话级展示，空行快照也保留入口。
- 行内显示状态与耗时；展开后才每秒查询一次有界输出。
- 停止按钮两按确认；命令拒绝或查询失败显示真实错误。
- 不解析 tool row 的模型文案来猜 `workId`。

### 5.5 时钟与断线

- 校准成功：使用服务端时钟计算 `now - startedAt/createdAt`。
- 校准失败：使用页面首次观察时间，文案为“已观察”，不冒充完整运行时长。
- 断线：live strip 显示“连接已断开，状态待确认”，停止按钮禁用。

## 6. 非目标

- 不改 ZCode 核心、V4 schema、Server API、桌面壳或 `references/`。
- 不做假百分比、假 ETA、前端模拟超时或后台移交。
- 不宣称 UI 能判断进程真正卡死；只报告已观察到的事实。
- 不实现单条前台工具杀进程。

## 7. 验收标准

1. 1 条 running + 3 条已调度未开始显示“1 执行中 · 3 等待开始”，不再显示“4 运行中”。
2. 活跃计时持续更新，终态冻结；校准失败时明确标注页面观察时长。
3. Bash 实时尾部与最终结果分区；无输出、截断、字节/行数真实。
4. 超时显示请求值/默认策略及“可能转后台”，不显示绝对完成倒计时。
5. 长时间无新状态只提示未收到更新；断线显示状态待确认。
6. 后台 Bash 显示真实状态、可展开输出、可两按停止。
7. UI 单测、构建、smoke、UX、视觉、类型检查、Lint、核心边界通过。
8. 真实长 Bash 与超时转后台 E2E 通过。
9. 全新独立验证者复跑并返回 `passed=true`，evidence 非空。

## 8. 风险与取舍

- **时钟误差**：只接受协议校准函数认可的结果；远程高延迟时退化为观察时长。
- **超时非绝对**：环境变量可覆盖核心默认值，UI 不假装知道实际 deadline。
- **后台关联缺失**：独立后台列表避免错误关联，但用户需要理解“前台调用已返回，后台命令仍可能运行”。
- **陈旧非卡死**：无事件只说明 UI 未收到更新，不能证明进程状态。
- **输出有界**：尾部预览与 8KB 后台快照不是完整日志；UI 明确标注。

## 9. 实现补记（2026-12-18）

### 9.1 代码落点

- `zcode/toolActivity.ts`：纯阶段模型、校准/观察计时、超时边界、陈旧提醒、输出预览与 MCP progress。
- `zcode/turns.ts`：工具组只统计真实阶段；`inputStreaming + input` 不再计为执行中。
- `app/ToolCall.tsx`：组头“已返回 N/T”、分阶段数量、最长活跃耗时；工具卡常驻 live strip 与展开详情。
- `app/BackgroundBashTasks.tsx`：权威后台 Bash 列表、按需输出轮询、两按确认停止。
- `app/useToolTiming.ts`：1 秒 presentation clock；按行/活跃周期重置观察起点；校准带 60 秒 TTL，页面隐藏时停止刷新，恢复立即更新；reduced motion 只关闭动画。
- `zcode/connection.ts`：V4 时钟校准与失败退避、后台输出查询与取消命令；旧 Host 缺失能力时显式降级，stop 校验 ACK 并传播失败。
- `zcode/rows.ts`：保留 `backgroundWorks` 与 UI-only `serverClock`，不写入协议或持久存储。

### 9.2 真实场景证据

`scripts/e2e-tool-liveness.sh` 使用隔离 Server、脚本化 Anthropic Messages Provider 与真实 Bash adapter：

1. **前台长命令**：真实 `node -e` 运行 6.5 秒；UI 从 running 开始持续更新计时，显示 `LIVENESS_START` 尾部，完成后冻结为成功/耗时并展示 `LIVENESS_DONE`。
2. **超时转后台**：真实命令设置 `timeout=1000`；1 秒后前台调用返回，但 UI 显示“1 后台运行”，不会显示“全部成功”。
3. **后台输出**：展开后通过 `backgroundBashOutputV4` 读取 `BACKGROUND_START`。
4. **后台停止**：第一次点击只 armed，第二次才发送 `cancelBackgroundWork`；真实终态为 cancelled。

证据目录：`artifacts/phase23-tool-liveness/`。

### 9.3 视觉与窄屏

- 新增 `tool-liveness` 与 `tool-background` 两个确定性目标，覆盖明暗 × 1280/768，视觉基线由 80 张增至 88 张。
- UX E2E 增加 390px 断言：live strip 不横向溢出，停止按钮可见且未被遮挡。
- 运行态计时不依赖 spinner；`prefers-reduced-motion` 下 pulse 停止，但秒数继续更新。

### 9.4 明确限制

- V4 没有实际解析后的 Bash timeout 与环境变量覆盖，UI 只能显示请求值或默认策略，不能给出绝对完成 deadline。
- 后台任务与 tool row 缺少通用的结构化关联；dcode 不解析文案猜身份，有 `workId/anchorRowId` 时进入对应工具组，否则在会话级独立展示，空行快照也保留入口。
- 前台停止仍是“停止本轮”；单条前台 Bash 的进程树取消需要核心能力。
- 时钟校准误差超过 10ms 或旧 Host 不支持查询时，显示页面观察时长，不冒充完整服务端运行时长。
