# 当前进度

> 更新时间：2026-12-02（复核）
> 当前状态：**Phase 0/1 已通过 Gate 并复核；Phase 2 能力对齐进行中**
> 架构：ZCode Agent 核心 + DSH 风格 UI（ADR-001/002）
> 可运行：`bash scripts/start-dcode.sh` → http://127.0.0.1:3030
> Phase 2 计划：[plans/phase-2-capabilities.md](../plans/phase-2-capabilities.md)

## 阶段状态

| 阶段 | 状态 | 备注 |
| --- | --- | --- |
| Phase 0 调研/决策 | ✅ 完成 | G0 通过；tag `phase-0-done` |
| Phase 1 MVP | ✅ 完成 | G1 通过；tag `phase-1-done` |
| Phase 2 能力对齐 | 🟡 进行中 | 会话列表/切换、模型切换、用量、计划已完成；真实模型待 Key；MCP/Skills/检查点/子 Agent 未做 |
| Phase 3 UI/UX | 🟡 部分 | diff、审批、轨迹搜索、主题、快捷键完成；虚拟滚动/高亮/布局记忆未做 |
| Phase 4 稳定 | 🟡 部分 | 单进程托管、启动脚本、运行手册完成；升级演练/备份工具/dogfooding 未做 |

## 2026-12-02 复核结果

- Git：`main` 工作区干净；5 个 annotated tag（`phase-0.1-init`、`adr-001-accepted`、`phase-0-done`、`phase-1-done`、`mvp-0.2`）。
- 测试：`pnpm --filter @dcode/ui test` → 3 个文件 / 9 个测试全部通过。
- 核心边界：`bash scripts/verify-references.sh` → 参考源码未被修改。
- 文档一致性已修正：`AGENTS.md` 当前阶段、`plans/roadmap.md` 阶段状态、新增 Phase 2 详细计划。
- 真实 Provider：配置层验证通过——使用内置模板（如 `deepseek`）时只需 `providerId + templateId + API Key`，模型清单与 baseURL 自动继承；证据见 `docs/research/provider-config-verification.md`。**尚未用真实 Key 发请求。**

## 最近完成

- 2026-12-02：Phase 0 完成（ADR-001/002、DSH/ZCode 基线、S1–S5、G0）。
- 2026-12-02：Phase 1 MVP 完成：连接、时间线、工具卡、审批、diff、刷新恢复、真实 Read→Edit 闭环。
- 2026-12-02：Phase 2 部分：sessions-index 会话列表/切换、模型选择、计划面板、用量。
- 2026-12-02：Phase 3 部分：轨迹搜索、Ctrl+N、暗色/亮色主题（持久化）。
- 2026-12-02：Phase 4 部分：ZCode Server 直接托管 dcode UI（3030）、启动脚本、运行手册、状态报告。
- 2026-12-02：启动脚本端到端验证通过：`scripts/start-dcode.sh` → 发送“你好” → 收到 mock 回复。
- 2026-12-02：真实 Provider 配置路径验证（模板 + 占位 Key 可加载模型，未发真实请求）。

## 下一步

1. **P2-0 真实模型验收**：确定 Provider/模型，写入本地 `provider_config.json`，重启后跑一次含工具调用的任务。
2. **P2-5 MCP 可见性**：只读展示已连接 MCP 与工具，再补调用追溯。
3. **P2-2 会话管理**：重命名、归档、搜索。
4. **P2-6 Skills/Commands**：列表、触发、结果展示。
5. **P2-7/P2-8**：检查点、子 Agent 先做核心协议探测，再决定 UI。
6. Phase 3：虚拟滚动、Markdown/代码高亮、布局记忆；补 Playwright E2E。

## 阻塞项

- 真实模型验收需要用户提供 Provider 与 API Key（Key 只写入 gitignored 数据目录）。

## 待决策

- 使用哪个 Provider/模型做首次真实验收（内置模板支持 DeepSeek/Anthropic/OpenAI/Kimi/Qwen/GLM 等）。
- Phase 2 剩余项的优先顺序（默认按 P2 计划：MCP → 会话管理 → Skills/Commands → 检查点/子 Agent）。
- 是否配置远程 Git 仓库。

## 变更记录

- 2026-12-02：初始化工作区；Phase 0 完成。
- 2026-12-02：Phase 1 MVP 完成并合并 main。
- 2026-12-02：Phase 2/3/4 部分能力并入 `phase/2-capabilities`。
- 2026-12-02：复核 P0/P1、修正文档阶段状态、新增 Phase 2 计划与 Provider 配置验证记录。
