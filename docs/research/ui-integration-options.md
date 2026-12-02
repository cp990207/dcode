# UI 集成实现方式对比

> 架构已定（ADR-001）：ZCode Agent 核心 + DSH 风格 UI。本文只比较**实现方式**。

## 1. 评分（1–5，越高越好）

权重：核心零修改 25% / UI 还原度 20% / 工作量 20% / 可维护性 15% / 技术风险 10% / 许可 5% / Windows 5%。

| 方案 | 核心零修改 | UI 还原 | 工作量 | 可维护 | 风险 | 许可 | Windows | 加权 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| I1 fork ZCode 前端 | 5 | 3 | 4 | 3 | 3 | 5 | 4 | 3.7 |
| **I2 新 UI 壳 + @zcode/client** | **5** | **5** | **3** | **5** | **3** | **5** | **4** | **4.2** |
| I3 DSH Web 客户端 + 适配器 | 5 | 5 | 2 | 3 | 2 | 5 | 3 | 3.4 |
| I4 混合（先 I1 再 I2） | 5 | 4 | 3 | 4 | 4 | 5 | 4 | 4.0 |

## 2. 结论

**主路线：I2 —— 新 UI 壳 + `@zcode/client` + V4 协议。**

理由：

1. ZCode UI 与 Agent 核心已有进程边界；`@zcode/client` 是现成、无 React 依赖的客户端 SDK。
2. ZCode V4 协议覆盖 MVP 所需事件（消息、工具、审批、diff、用量）。
3. 不需要修改 Agent 核心、Server、协议；升级成本低。
4. UI 完全自建，可按 DSH 的轨迹/工具卡/用量设计，而不是在 ZCode 原 UI 上打补丁。
5. I1 适合作为“启动壳参考”：复用 `packages/web` 的连接/静态入口思路，但不复制其 UI 状态。

**次选：I4**。如果 I2 的 V4 恢复语义（seq/logEpoch/CAS/重连）在 Spike 中过于复杂，可先用 I1 的 Web shell 替换 `Root` 做 MVP，再演进到 I2。

**I3 暂不采用**：DSH 前端与 Cordis 运行时耦合深，外部数据源替换需要改 DSH 客户端，双上游维护风险最高。

## 3. 实施要点（I2）

1. 在 ZCode 工作副本的 pnpm workspace 中新增 `apps/dcode-ui`（源码在 `workbench/apps/dcode-ui`，通过脚本同步）。
2. 依赖：`@zcode/client`、`@zcode/shared`、`@zcode/services`（类型）、React 19、Vite。
3. 连接：`connectViaWebSocket(wsUrl)` → V4 握手 → sessions-index/conversation 订阅。
4. 事件投影：V4 `ConversationRow` + delta → 内部 `ConversationViewModel`。
5. UI：DSH 风格时间线 + 工具卡 + 审批 + diff + 用量；视觉原语从 DSH `ui-primitives` 复制（MIT 声明）。
6. 测试：mock provider + 录制事件回放 + Playwright。

## 4. 风险与对策

| 风险 | 对策 |
| --- | --- |
| V4 恢复语义复杂 | 先实现 happy path；gap 时重订阅 + 重新拉 snapshot |
| `@zcode/client` 是 private 包 | 同 workspace；不单独发布 |
| DSH 组件复制后样式/依赖不兼容 | 先做 S3 Spike，只复制零 Cordis 叶子组件 |
| ZCode 前端协议升级 | 锁 commit；适配层集中在 `src/zcode/` |
| 审批/中断控制流 | 用 `resolveInteraction` / `stop`，先做单会话 |
