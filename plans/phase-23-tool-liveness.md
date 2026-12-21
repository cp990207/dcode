# Phase 23：工具长时间运行的可感知性（2026-12-18）

> 分支：`phase/23-tool-liveness`（基于 `main` @ `7834152`）。
> 调研：[docs/research/tool-liveness-ux-2026-12-18.md](../docs/research/tool-liveness-ux-2026-12-18.md)。
> 决策：[ADR-009](../docs/adr/ADR-009-tool-liveness.md)。
> Gate：[docs/phase-23-gate.md](../docs/phase-23-gate.md)。
> 目标：让用户一眼区分“参数输入中、等待开始、审批、执行、等待结果、后台运行、断线待确认”，并看到真实耗时、真实输出预览和诚实的前台时限；不伪造进度、完成时间或存活状态。

## 0. 范围与非目标

**范围内**

- 审计并修正工具组把 `inputStreaming` 全部计为“运行中”的语义。
- 为工具卡增加活跃计时、阶段说明、陈旧状态提醒、Bash 有界输出预览与 MCP 真实进度。
- 明确 Bash 前台超时边界：显式请求值、核心默认值、到限后可能转后台；不把超时说成完成承诺。
- 保留并展示 V4 `backgroundWorks`，支持后台 Bash 状态、耗时、按需读取输出和真实取消。
- 使用 V4 现有只读时钟查询校准服务端时间；校准失败时退化为“页面观察时长”。
- 工具组、后台任务、明暗主题、桌面/窄屏、读屏与 reduced motion。
- 单测、真实长 Bash E2E、视觉基线、调研/计划/Gate/经验与独立验收。

**非目标**

- 不修改 ZCode Agent 核心、V4 schema、Server API、桌面壳或 `references/`。
- 不增加假百分比、假 ETA、前端伪造的后台移交或“已完成”状态。
- 不解析模型结果文案来猜测后台任务身份；后台任务只使用 `backgroundWorks` 的权威 `workId`。
- 不实现单条前台工具杀进程；前台停止仍走现有“停止本轮”。
- 不新增持久化遥测、历史曲线或跨设备时钟同步服务。

## 1. 任务拆分

### P23-0 审计、调研与规格

- [x] 读取进度、路线图、Phase 14/19/21 计划与经验日志。
- [x] 核实截图中的 `0/4` 与“4 运行中”来自现有汇总逻辑。
- [x] 核实 V4 工具状态、Bash `outputPreview`、超时策略、后台任务与时钟查询能力。
- [x] 调研 DSH `0.3.0-rc.3` 的 Job/Activity/终端/停止设计。
- [x] 完成 Claude Code、Codex、Cursor、Gemini CLI、OpenCode、Aider 的一手资料对照。
- [x] 建立分支、ADR 与本计划。

**验收**：调研区分已确认事实、条件性建议和未验证项；所有时间/进度语义都有数据来源。

### P23-1 投影与时钟

- [x] `SessionView` 保留 `backgroundWorks` 与 UI-only `serverClock`。
- [x] 连接层使用 `queryConversationCommandsV4({ clock: true })` + `calibrateLocalTtftClock` 校准；60 秒刷新、重连重置、失败降级。
- [x] 连接层暴露 `cancelBackgroundWork(workId)` 与 `readBackgroundBashOutput(workId)`，复用现有 V4 方法。
- [x] 新增纯函数测试，覆盖快照/增量替换、时钟校准误差、取消 ACK 与输出查询。

**验收**：会话事实仍来自 V4；时钟只用于展示，不回写协议；校准失败不显示伪精确时长。

### P23-2 工具活跃模型与 UI

- [x] 新增 `toolActivity.ts`：阶段、耗时、输出预览、超时边界、陈旧提醒与后台任务展示模型。
- [x] 修正 `summarizeToolRun`：`inputStreaming` 分为输入中/等待开始，运行计数不再虚增。
- [x] 工具组显示“已返回 N/T”、分阶段数量、当前目标与最长活跃耗时。
- [x] 工具卡增加常驻 live strip：阶段、耗时、输出尾行、真实进度、停用/停止入口。
- [x] 展开详情显示“实时输出（尾部）”、字节/行数、超时说明与停止错误。
- [x] 新增后台 Bash 列表：状态、耗时、按需轮询有界输出、两按确认停止。
- [x] 断线时明确“状态待确认”，不继续冒充最新运行事实。

**验收**：1 条 running + 3 条已调度未开始时显示“1 执行中 · 3 等待开始”，不再显示“4 运行中”。

### P23-3 测试、视觉与真实场景

- [x] 单测覆盖 input/queued/approval/running/result/background/stale/timeout/unknown/disconnected。
- [x] 静态渲染测试覆盖工具组、live strip、输出预览、后台任务与停止按钮。
- [x] 新增 `scripts/e2e-tool-liveness.mjs/.sh`：
  - 真实 6–8 秒 Bash：状态与计时持续更新，实时输出可见，完成后冻结；
  - 真实 1 秒前台超时：转为后台运行而非“成功完成”，可读输出并可两按停止。
- [x] 新增确定性 `tool-liveness` / `tool-background` 视觉目标，更新基线并人工检查。
- [x] 复跑 UI 单测、构建、smoke、UX、visual、类型检查、Lint、核心边界。
- [x] 修复独立验收发现的会话快照就绪竞态：ready 必须同时具备 `sessionId + logEpoch`，UX 等待真实快照后就绪。

**验收**：真实长任务无“假完成”；后台任务可观测、可停止；所有自动化命令有真实输出。

### P23-4 文档与独立验收

- [x] 更新 `progress/status.md`、`plans/roadmap.md`、`AGENTS.md` 与经验日志。
- [x] 新增 `docs/phase-23-gate.md`，记录命令、结果、限制与反证。
- [x] 派全新独立验证者只读复跑 AC 并返回 JSON。
- [x] 仅当 `passed=true` 且 evidence 非空时完成开发收口。

## 2. 数据与事件顺序

```mermaid
sequenceDiagram
    participant CLI as ZCode CLI
    participant Host as ZCode Host
    participant Client as dcode connection
    participant View as SessionView
    participant Tool as ToolGroup/ToolCard

    Client->>Host: queryConversationCommandsV4(clock=true)
    Host-->>Client: receivedAt / sentAt
    Client->>Client: calibrateLocalTtftClock
    CLI->>Host: tool scheduled / started / progress / result
    Host->>Client: snapshot / deltas
    Client->>View: applySnapshot / applyDeltas
    Note over View: 保留 backgroundWorks 与 serverClock
    View->>Tool: rows + backgroundWorks + calibrated now
    Tool->>Tool: 1s 仅刷新活跃计时，不拥有业务状态
    Tool->>Host: backgroundBashOutputV4（仅展开时）
    Tool->>Host: cancelBackgroundWork（两按确认后）
```

## 3. 验收清单

- [x] `inputStreaming` 不再被计为执行中；有完整 input 但未 started 的行显示“等待开始”。
- [x] 活跃计时来自校准后的服务端时钟；失败时明确退化为页面观察时长。
- [x] Bash 输出预览与最终结果分区，不把尾部预览冒充完整结果。
- [x] 超时只显示真实请求值/默认策略，并说明可能转后台；不显示无依据的完成倒计时。
- [x] 长时间无新状态只提示“未收到新状态”，不宣称进程卡死。
- [x] 后台 Bash 显示真实 `backgroundWorks` 状态，可展开读取输出，并可取消。
- [x] 断线、停止失败、空输出、旧快照与未知状态都有诚实文案。
- [x] UI 单测、构建、smoke、UX、视觉、类型检查、Lint、核心边界通过。
- [x] 真实长 Bash 与后台超时 E2E 通过。
- [x] 独立验收 `passed=true`，evidence 非空。

## 4. 回滚

- 删除新增 UI 模块与接线即可恢复 Phase 22 展示；无数据迁移。
- `SessionView` 新增字段都是 UI 投影，可随代码回退。
- 视觉基线通过 `bash scripts/e2e-visual.sh --update` 重新生成。
