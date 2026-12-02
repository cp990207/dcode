# Spike 结果

> 状态：Phase 0 完成（S1–S5 均已取得结论）
> 规则：每项只记录“通过 / 失败 / 部分通过 / 未决”，并附证据。

## S1：ZCode 结构化事件流

- **结论**：✅ 通过（运行时验证）。
- **证据**：`artifacts/spikes/s1-connect.log`（696 行）。
- **已验证**：
  - `@zcode/client` 通过 WebSocket 连接 `/ws`；
  - `helloConversationV4()` / `initializeConversationV4(clientHello)` 成功；
  - `projectService.saveProject()` 创建项目归属；
  - `createSession` 返回 `accepted` 与 `sessionId`；
  - `subscribeConversationV4` 返回 `subscriptionId`；
  - `sendText` 返回 `accepted / startNow`；
  - 收到 4 个 conversation frame，包含 snapshot + deltas；
  - 事件覆盖：`turnHeader`、`userInput`、`assistantText`（streaming → complete）、`state.updated`（revision/usage/control/availability）、`row.appended` / `row.upserted`。
- **样本字段**：
  - `assistantText`: `text`、`state=streaming|complete`、`assistantResponseId`
  - `turnHeader`: `state=running|completedSuccess`、`startedAt`、`endedAt`、`activeMs`、`outputTokens`
  - `usage.contextWindow`: `usedTokens`、`maxTokens`、`breakdown[]`
  - `usage.cumulative`: `inputTokens`、`outputTokens`、`cacheReadTokens`
  - `control`: `phase`、`canStop`、`lastError`
- **前置条件**（已解决，见 EXP-0009/0010）：CLI dist、Windows runtime host、provider_config、项目归属、路径规范化。

## S2：ZCode 前端替换缝

- **结论**：✅ 通过（协议级）。
- **已验证**：全新客户端（不 import `@zcode/ui`、不修改核心）可以完成连接、建会话、订阅、发消息、接收事件。
- **未验证**：完整 UI 渲染（Phase 1 P1-3 起）。
- **通过标准**：不改服务端与核心即可渲染一次会话 → 协议级已满足。

## S3：DSH UI 组件复用

- **结论**：✅ 通过（盘点 + DSH 运行验证）；组件复制到外部 React 应用待 Phase 1 P1-1。
- **已验证**：
  - DSH Web 用 npm 包 + mock LLM 跑通：对话/轨迹双视图、工具卡、轮次状态、token/缓存/上下文、耗时。
  - `ui-primitives`（DiffBlock 等）、`ui-dockkit`、`dsh-client-store`、主题 CSS 零 Cordis，可复制。
  - `ToolRow`、`ApprovalCard`、`TodoPanel`、`TurnUsagePanel` 依赖面小，可适配复用。
  - 完整 `ChatView`/`InputBar`/`SidebarRoot` 与 Cordis slot 耦合，仅参考。
- **证据**：`docs/research/dsh-ui-inventory.md`；截图 `artifacts/ux-baseline/dsh-*.png`。

## S4：事件模型映射

- **结论**：✅ 通过（真实帧补全）。
- **已确认**：V4 `ConversationRow` / snapshot / deltas 可覆盖消息、工具、审批、diff、用量；字段级映射见 `docs/research/event-model-mapping.md`。
- **未验证**：审批 `pendingInteractions` 的 option 结构、工具 `output` 的 diff 载荷（Phase 1 用工具调用场景补）。
- **缺口**：DSH 的“请求/上下文轨迹”在 V4 中没有一等事件，需从 `turnHeader`/工具行派生或先不做。

## S5：运行与会话生命周期

- **结论**：✅ 通过（单机 Web）。
- **已验证**：ZCode Server 独立启动；新客户端连接、建项目、建会话、订阅、发送、接收事件；会话 ID 由服务端确认。
- **未验证**：刷新后恢复、断线重连、服务重启后的冷恢复（Phase 1 P1-6）。
- **通过标准**：生命周期不需要桌面壳驱动 → 已满足。

## 环境验证（已完成）

- 本地 Node 24.23.0 + corepack 版本隔离（DSH pnpm 11.28.5 / ZCode pnpm 10.33.2）。
- DSH npm 包运行成功，mock provider 会话成功。
- ZCode CLI 构建成功；Server 用已安装 runtime host 启动成功。
- 参考源码完整性校验脚本通过。

## 后续

1. Phase 1：新 UI 壳 + 时间线 + 工具卡 + 审批 + diff。
2. 用 ZCode mock provider 做自动化 E2E。
3. 补审批与 diff 的真实事件样本。
