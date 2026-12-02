# 当前进度

> 更新时间：2026-12-02
> 当前阶段：Phase 0 完成，准备 G0 评审与 Phase 1
> 架构方向：**ZCode Agent 核心 + DSH 风格 UI**（ADR-001 接受）
> UI 实现方式：**I2 新 UI 壳 + `@zcode/client`**（ADR-002 接受）

## 阶段状态

| 任务 | 状态 | 备注 |
| --- | --- | --- |
| 0.1 工作区初始化 | ✅ 完成 | 目录、Git、脚本、文档模板、参考仓 |
| 0.2 双系统体验基线 | ✅ 完成 | DSH + ZCode 均跑通；截图与对比表在 `docs/research/ux-baseline.md` |
| 0.3 ZCode 协议/核心边界 + DSH UI 盘点 | ✅ 完成 | `zcode-ui-protocol.md`、`zcode-agent-boundary.md`、`dsh-ui-inventory.md` |
| 0.4 UI 集成方式与 Spike | ✅ 完成 | S1–S5 结论见 `spike-results.md`；S1 日志在 `artifacts/spikes/` |
| 0.5 ADR-002 决策 | ✅ 完成 | I2 接受；MVP 范围见 `plans/phase-1-mvp.md` |

## 最近完成

- 2026-12-02：工作区初始化、参考源码、文档体系、初始提交/tag。
- 2026-12-02：本地 Node 24.23.0 + corepack 版本隔离；DSH 与 ZCode 工具链互不污染。
- 2026-12-02：DSH Web 用 npm 包 + mock LLM 跑通，完成对话/轨迹/工具卡/用量基线。
- 2026-12-02：ZCode 工作副本安装、Server/CLI 构建、Vite 前端启动成功；复用安装包 runtime host。
- 2026-12-02：S1 通过：`@zcode/client` 连接 → V4 握手 → 项目 → 建会话 → 订阅 → 发消息 → 收到 snapshot/delta。
- 2026-12-02：ADR-002 接受（I2）；事件映射、Spike 结论、经验库已更新。

## 下一步（Phase 2）

1. ✅ P2-1：模型选择器（`modelSelectionService` + `switchModelConfig`）。
2. ✅ P2-2：会话列表与会话切换（sessions-index 订阅）。
3. ✅ P2-3：token / 上下文用量展示。
4. ✅ P2-4：计划面板（snapshot.plan 展示）。
5. ⏳ P2-5~P2-8：MCP/工具可见性、Skills、检查点、子 Agent（未开始）。
6. Phase 3：轨迹搜索/键盘/视觉细节已部分完成。
7. Phase 4：单进程静态托管验证中。

## 阻塞项

- 暂无。

## 待决策

- 无阻塞性决策。
- 可选：远程 Git 仓库；真实模型 Key（当前用 mock 完成机制验证）。

## 变更记录

- 2026-12-02：初始化工作区。
- 2026-12-02：ADR-001 接受。
- 2026-12-02：Phase 0 完成；ADR-002 接受。
