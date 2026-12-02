# ADR-001：集成架构——ZCode 核心 + DSH UI

- **状态**：接受
- **日期**：2026-12-02
- **决策者**：caope

## 背景

目标是把 ZCode 的 Agent 能力与 DSH 的 UI 交互/信息展示结合，做个人日常使用的编码 harness。两条上游均为 TypeScript 开源项目：

- **ZCode**（Apache-2.0）：Agent runtime、工具系统、权限审批、会话模型、模型接入完整，提供桌面/Web/CLI 多端。
- **DSH**（MIT）：Cordis 插件架构，Web UI 的交互与信息展示更符合个人偏好。

Phase 0 初始列出四种候选：DSH 底座 + ZCode 适配、ZCode 底座 + DSH UI、新壳 + 协议桥、DSH Web 客户端 + ZCode CLI 桥接。

关键判断：**Agent 控制逻辑是系统中最难替换、风险最高的部分；UI 层改动可观察、可回滚、可专项调整。**

## 决策

1. **保留 ZCode 的 Agent 核心**：agent loop、工具系统、权限审批、会话模型、模型接入、上下文管理等核心逻辑以 ZCode 为准，不做重写或大改。
2. **采用 DSH 风格的 UI**：前端交互与信息展示以 DSH 为参考/复用来源（MIT 许可），包括时间线、工具调用卡片、diff、审批、计划、用量等。
3. **集成缝放在 UI 与 Agent 之间**：优先在 ZCode 的客户端/服务端协议边界做适配，而不是侵入 Agent 核心。
4. **核心变更需单独决策**：任何对 ZCode Agent 核心的修改，必须另立 ADR，说明原因、范围与回滚方案。

## 候选方案处置

| 方案 | 处置 | 理由 |
| --- | --- | --- |
| A. DSH 底座 + ZCode 能力适配 | 否决 | 需要迁移/包裹 ZCode Agent 核心，风险高、不可预测 |
| B. ZCode 底座 + DSH UI 移植 | 采纳（方向） | 核心不动，UI 可观察可调整；具体实现方式待 ADR-002 |
| C. 新壳 + 协议桥 | 保留为 B 的实现手段 | 若 ZCode 前端耦合过深，可用新壳接协议 |
| D. DSH Web 客户端 + ZCode CLI 桥接 | 保留为 B 的候选实现 | 若 DSH 前端数据层可替换，可最大化 UI 复用 |

> 结论：**架构底座 = ZCode 核心；UI 基座 = DSH 风格**。B/C/D 之间的取舍属于实现层，Phase 0 通过 Spike 决定，写入 ADR-002。

## 后果

正面：

- Agent 行为与 ZCode 保持一致，减少不可预测性。
- UI 迭代独立，可按个人偏好快速调整。
- 可复用 DSH 的组件与交互设计，降低 UI 从零设计成本。

负面/风险：

- 需要理解 ZCode 前端与后端的通信协议；若协议未公开或强耦合，替换成本上升。
- DSH UI 与 Cordis 运行时可能耦合，组件不一定能独立复用。
- 双上游跟进：ZCode 核心升级 + DSH UI 参考演进。
- 许可合规：复用 DSH 代码需保留 MIT 声明。

## 后续动作

1. Phase 0.2：双系统体验基线，明确 DSH UI 中“必须保留”的交互。
2. Phase 0.3：研究 ZCode 前端/后端协议与 Agent 核心边界（Z1–Z4）。
3. Phase 0.3：盘点 DSH UI 组件与数据模型（D1、D3）。
4. Phase 0.4：执行 S1–S4 Spike，确定 UI 集成方式。
5. Phase 0.5：写 ADR-002，锁定实现方案与 MVP 范围。

## 验证

- 在不修改 ZCode Agent 核心的前提下，能驱动一次完整会话（消息、工具调用、审批、diff）。
- 新 UI 能独立迭代，不依赖修改 Agent 核心。
- 失败信号：必须改 ZCode Agent 核心才能完成 MVP；或 DSH UI 组件无法独立复用且重写成本高于预期。
