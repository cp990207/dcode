# Spike 结果

> 状态：进行中（源码级证据已完成；运行时验证待 ZCode 工作副本安装完成）
> 规则：每项只记录“通过 / 失败 / 部分通过 / 未决”，并附证据。

## S1：ZCode 结构化事件流

- **结论**：部分通过（源码级）。
- **已确认**：
  - UI 与 Agent 核心有进程边界：Browser → `/ws` → Server → stdio → `zcode-cli app-server`。
  - `@zcode/client` 提供 `connectViaWebSocket()`，返回 `IServiceAccessor`，不依赖 React。
  - V4 协议定义完整：命令、snapshot、rows、delta、文件变更、用量。
  - 事件类型覆盖消息增量、工具调用、审批、diff、用量。
- **证据**：`docs/research/zcode-ui-protocol.md`、`docs/research/zcode-agent-boundary.md`。
- **未决**：尚未用 `@zcode/client` 实际连接并抓取一次会话事件（需 ZCode 依赖安装完成）。
- **通过标准**：拿到一次真实会话的结构化事件样本，字段可映射。

## S2：ZCode 前端替换缝

- **结论**：部分通过（源码级）。
- **已确认**：
  - `packages/web` 是薄 shell，主 UI 来自 `@zcode/ui` 的 `Root`。
  - 新 UI 可绕过 `Root`，直接用 `@zcode/client` 连接；这被列为 I2 主路线。
  - Agent 核心、Server、Services 不需要改。
- **未决**：实际跑通“新 UI 壳 → Server → Agent”的最小链路。
- **通过标准**：不改服务端与核心，渲染一次会话。

## S3：DSH UI 组件复用

- **结论**：通过（盘点 + 运行验证）。
- **已确认**：
  - DSH Web 用 npm 包 + mock LLM 跑通：对话/轨迹双视图、工具卡、轮次状态、token/缓存/上下文、耗时。
  - `ui-primitives`（DiffBlock 等）、`ui-dockkit`、`dsh-client-store`、主题 CSS 零 Cordis，可复制。
  - `ToolRow`、`ApprovalCard`、`TodoPanel`、`TurnUsagePanel` 依赖面小，可适配复用。
  - 完整 `ChatView`/`InputBar`/`SidebarRoot` 与 Cordis slot 耦合，仅参考。
- **证据**：`docs/research/dsh-ui-inventory.md`；截图 `artifacts/ux-baseline/dsh-*.png`。
- **未决**：尚未把组件复制到外部 React 应用实际渲染（Phase 1 第一件事）。
- **通过标准**：在空白页面渲染 DiffBlock/ToolRow 成功。

## S4：事件模型映射

- **结论**：部分通过（映射草案）。
- **已确认**：V4 `ConversationRow` 可覆盖消息、工具、审批、diff、用量；DSH 展示模型有对应组件。
- **未决**：字段级对照（tool 参数、审批 option、usage 字段）需运行时样本；上下文压力/请求轨迹可能缺失。
- **证据**：`docs/research/event-model-mapping.md`。

## S5：运行与会话生命周期

- **结论**：未决。
- **待验证**：ZCode Server 启动、认证、工作区、会话恢复；新 UI 独立连接。
- **通过标准**：新 UI 可独立连接并恢复会话；生命周期不需要桌面壳驱动。

## 环境验证（已完成）

- 本地 Node 24.23.0 + corepack 版本隔离（DSH pnpm 11.28.5 / ZCode pnpm 10.33.2）。
- DSH npm 包运行成功，mock provider 会话成功。
- 参考源码完整性校验脚本通过。

## 下一步

1. ZCode 工作副本 `pnpm install` 完成后，启动 `pnpm dev:web`。
2. 写最小 `@zcode/client` 连接脚本，完成 S1/S2/S5。
3. 在 `workbench` 建最小 React 页面，复制 DiffBlock/ToolRow，完成 S3 运行时验证。
4. 更新本文件与 ADR-002。
