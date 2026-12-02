# 当前进度

> 更新时间：2026-12-02
> 当前状态：**Phase 1 MVP 完成**；Phase 2/3/4 部分完成
> 架构：ZCode Agent 核心 + DSH 风格 UI（ADR-001/002）
> 可运行：`bash scripts/start-dcode.sh` → http://127.0.0.1:3030

## 阶段状态

| 阶段 | 状态 | 备注 |
| --- | --- | --- |
| Phase 0 调研/决策 | ✅ 完成 | G0 通过；tag `phase-0-done` |
| Phase 1 MVP | ✅ 完成 | G1 通过；tag `phase-1-done` |
| Phase 2 能力对齐 | 🟡 部分 | 会话列表/切换、模型选择、用量、计划完成；MCP/Skills/检查点/子 Agent 未做 |
| Phase 3 UI/UX | 🟡 部分 | diff、审批、轨迹搜索、主题、快捷键完成；虚拟滚动/高亮/布局记忆未做 |
| Phase 4 稳定 | 🟡 部分 | 单进程托管、启动脚本、运行手册完成；升级演练/备份工具/dogfooding 未做 |

## 最近完成

- 2026-12-02：Phase 0 完成（ADR-001/002、DSH/ZCode 基线、S1–S5、G0）。
- 2026-12-02：Phase 1 MVP 完成：连接、时间线、工具卡、审批、diff、刷新恢复、真实 Read→Edit 闭环。
- 2026-12-02：Phase 2 部分：sessions-index 会话列表/切换、模型选择、计划面板、用量。
- 2026-12-02：Phase 3 部分：轨迹搜索、Ctrl+N、暗色/亮色主题（持久化）。
- 2026-12-02：Phase 4 部分：ZCode Server 直接托管 dcode UI（3030）、启动脚本、运行手册、状态报告。
- 2026-12-02：启动脚本端到端验证通过：`scripts/start-dcode.sh` → 发送“你好” → 收到 mock 回复。

## 下一步

1. 真实模型验证（配置 Provider Key，跑完整任务）。
2. Phase 2 收尾：MCP 工具列表、Skills/Commands、检查点回滚、子 Agent。
3. 自动化 Playwright E2E。
4. Phase 3：虚拟滚动、Markdown/代码高亮、布局记忆。
5. Phase 4：升级演练、备份/恢复、连续 dogfooding。

## 阻塞项

- 无（真实模型需用户提供 Provider 配置/Key）。

## 待决策

- 是否继续投入完成 Phase 2 剩余能力。
- 是否配置远程 Git 仓库。
- 是否引入真实模型做验收。

## 变更记录

- 2026-12-02：初始化工作区；Phase 0 完成。
- 2026-12-02：Phase 1 MVP 完成并合并 main。
- 2026-12-02：Phase 2/3/4 部分能力并入 `phase/2-capabilities`。
