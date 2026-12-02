# ADR-002：UI 集成实现方式

- **状态**：提议（待 Phase 0 调研与 Spike）
- **日期**：2026-12-02
- **决策者**：caope
- **前置决策**：[ADR-001](ADR-001-integration-architecture.md)（ZCode Agent 核心 + DSH 风格 UI）

## 背景

ADR-001 已确定架构底座与 UI 方向，但没有确定实现方式。需要在不修改 ZCode Agent 核心的前提下，选择一条可落地的 UI 集成路径。

## 候选方案

| 编号 | 方案 | 核心思路 | 主要风险 | 状态 |
| --- | --- | --- | --- | --- |
| I1 | fork ZCode 前端 | 保留 ZCode 服务端/Agent，替换其 UI 层 | 前端与状态管理耦合、上游合并成本 | 待验证 |
| I2 | 新 UI 壳 + ZCode 协议 | 独立前端按协议接入 Agent | 协议适配、控制流实现 | 待验证 |
| I3 | DSH Web 客户端 + 适配器 | 复用 DSH UI，替换数据源 | DSH 前端耦合、事件映射 | 待验证 |
| I4 | 混合路线 | 先 I1 出 MVP，再演进 | 两次建设、迁移成本 | 待验证 |

## 决策

**待定**。Phase 0.4 完成 S1–S5 Spike、形成加权对比矩阵后填写。

## 验证

- 是否在不修改 ZCode Agent 核心的前提下完成 MVP。
- UI 迭代是否独立于核心。
- 关键事件（消息、工具调用、审批、diff）是否完整可展示。
- 失败信号：必须改核心；或 UI 组件无法复用且重写成本高于预期。

## 后续动作

1. 完成 `docs/research/zcode-ui-protocol.md`、`docs/research/dsh-ui-inventory.md`。
2. 执行 S1–S5，写入 `docs/research/spike-results.md`。
3. 完成 `docs/research/ui-integration-options.md` 加权对比。
4. 将本 ADR 状态更新为“接受”，并冻结 MVP 范围。
