# ADR-002：UI 集成实现方式

- **状态**：接受（2026-12-02；S1 协议级验证通过，UI 渲染在 Phase 1 验证）
- **日期**：2026-12-02
- **决策者**：caope
- **前置决策**：[ADR-001](ADR-001-integration-architecture.md)（ZCode Agent 核心 + DSH 风格 UI）

## 背景

ADR-001 已确定架构底座与 UI 方向。本 ADR 选择具体实现方式：在**不修改 ZCode Agent 核心**的前提下，如何把 UI 换成 DSH 风格。

## 候选方案

| 编号 | 方案 | 核心思路 | 主要风险 | 加权分 |
| --- | --- | --- | --- | --- |
| I1 | fork ZCode 前端 | 替换 `packages/web` / `packages/ui` 的 UI 层 | 与 Zustand/providers 深耦合，上游合并冲突 | 3.7 |
| **I2** | **新 UI 壳 + `@zcode/client`** | 新 React app 通过 V4 协议连接 ZCode Server | 协议恢复语义、事件映射工作量 | **4.2** |
| I3 | DSH Web 客户端 + 适配器 | 复用 DSH UI，替换数据源 | DSH 前端与 Cordis 耦合，双上游维护 | 3.4 |
| I4 | 混合 | 先 I1 出 MVP，再演进 I2 | 两次建设 | 4.0 |

详细对比：[`docs/research/ui-integration-options.md`](../research/ui-integration-options.md)。

## 决策

采用 **I2：新 UI 壳 + `@zcode/client` + ZCode V4 协议**。

**S1 验证结果（2026-12-02）**：新客户端在不修改核心的情况下完成连接、V4 握手、项目创建、建会话、订阅、发消息，并收到 snapshot/delta（turnHeader、userInput、assistantText、usage、control）。详见 `docs/research/spike-results.md` 与 `artifacts/spikes/s1-connect.log`。

- 新 UI 位于 ZCode 工作副本的 pnpm workspace 中，依赖 `@zcode/client` / `@zcode/shared` / `@zcode/services` 类型。
- Agent 核心、Server、Services、协议 schema **均不修改**。
- UI 视觉原语从 DSH `ui-primitives` 等零 Cordis 组件复制/适配（MIT，保留声明）。
- 若 S1 Spike 发现 V4 运行时不可用，退回 I4（先 fork Web shell）。

## 后果

正面：

- UI 完全可控，可按 DSH 轨迹/工具卡/用量设计。
- 核心零修改，升级成本低。
- 复用 ZCode 现成的客户端 SDK 与协议。

负面/风险：

- 需要实现 V4 握手、订阅、delta、恢复、审批、diff、用量。
- `@zcode/client` 是 private 包，必须同 workspace。
- 流式/断线恢复的正确性需要测试覆盖。

## 验证

- S1：能在不修改核心的情况下，用 `@zcode/client` 建立连接、创建会话、发送消息并收到流式事件。
- S2：新 UI 能渲染一次完整会话（消息 + 工具 + 审批 + diff）。
- 失败信号：必须改核心才能连接；或 V4 事件缺口无法在适配层补齐。

## 后续动作

1. 完成 S1 Spike，更新本 ADR 状态为“接受”。
2. 写 `plans/phase-1-mvp.md`，冻结 MVP 范围。
3. G0 评审后进入 Phase 1。
