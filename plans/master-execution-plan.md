# 主执行计划（Phase 0–4）

> 版本：v1.1（2026-12-04）
> 范围：本文件保留 Phase 0–4 的执行步骤与验证方式；Phase 5–9 的计划、交付与 Gate 见 [roadmap.md](roadmap.md) 及各阶段计划。
> 执行方式：按步骤推进，每步都有“产出 + 验证 + 提交”；阶段结束过 Gate、打 tag、合并 main。
> 验收方式：用户在每个 Gate 后验收；所有证据可追溯到文档、命令输出、截图或测试。

## 0. 执行原则

1. **一步一验证**：没有验证证据的步骤不算完成。
2. **一步一提交**：每个步骤独立 commit；阶段分支开发，Gate 通过后合并 main。
3. **文档同步**：每步更新 `progress/status.md`；踩坑写 `experience/log.md`；决策写 ADR。
4. **核心只读**：ZCode Agent 核心不改；任何例外必须先立 ADR。
5. **可回滚**：所有改动在 git 中；阶段 tag 可回退。
6. **不偷懒**：禁止“看起来完成”；无法验证的项标注“未验证/阻塞”，不假装通过。
7. **限时升级**：单步超过时间盒仍无结论，记录并选择备选方案，不无限卡住。

## 1. 阶段总览

| 阶段 | 分支 | 目标 | Gate 产物 |
| --- | --- | --- | --- |
| Phase 0 | `phase/0-research` | 验证 UI 集成缝，锁定实现方式 | ADR-002、核心边界、Spike 结论、MVP 范围 |
| Phase 1 | `phase/1-mvp` | 新 UI 驱动 ZCode 核心，单会话闭环 | 可运行 MVP + E2E 测试 |
| Phase 2 | `phase/2-capabilities` | 把 ZCode 能力在新 UI 中暴露 | 能力清单 + 回归用例 |
| Phase 3 | `phase/3-polish` | DSH 风格交互与信息展示打磨 | 视觉基线 + 交互验收 |
| Phase 4 | `phase/4-stability` | 日常使用、打包、升级演练 | 稳定性报告 + 升级脚本 |

---

## 2. Phase 0：集成缝验证与决策

> 时间盒：4–6 个工作日当量
> 成功标准：不修改 ZCode Agent 核心，明确 UI 接入方式，MVP 范围冻结。

### P0-1 本地工具链准备

- **动作**：下载 Node 24.23.0 便携版到 `.tools/`（gitignore）；为 DSH 准备 pnpm 11.28.5、为 ZCode 准备 pnpm 10.33.2（corepack 按仓库 `packageManager` 自动切换）。
- **产出**：`.tools/node/`；`scripts/setup-toolchain.sh`；版本记录。
- **验证**：`node -v` / `pnpm -v` 在 `.tools` 环境下符合要求；ZCode、DSH 仓库分别能识别对应 pnpm。
- **提交**：`chore(toolchain): add local node/pnpm setup script`。

### P0-2 DSH 运行与体验记录

- **动作**：用本地 Node 运行 DSH npm 包或源码；打开 Web UI；按 T1–T6 任务体验（无模型时用 mock/只记录 UI）。
- **产出**：启动记录、截图、`docs/research/ux-baseline.md` 的 DSH 部分。
- **验证**：Web 可访问；截图存在；启动命令与端口写入文档。
- **提交**：`docs(research): record dsh runtime and ux baseline`。

### P0-3 ZCode 运行与体验记录

- **动作**：优先使用已安装 ZCode 或源码 `pnpm dev:web`；按 T1–T6 体验；记录 ZCode 侧基线。
- **产出**：ZCode 启动方式、截图、UX 基线 ZCode 部分。
- **验证**：Web/桌面可访问；截图存在；命令写入文档。
- **提交**：`docs(research): record zcode runtime and ux baseline`。

### P0-4 ZCode 架构研究

- **动作**：研究 `packages/rpc`、`packages/client`、`packages/server`、`packages/web`、`apps/zcode-cli`；回答 Z1–Z5。
- **产出**：`docs/research/zcode-ui-protocol.md`、`docs/research/zcode-agent-boundary.md`。
- **验证**：每个结论附文件路径/行号；核心边界清单可执行（哪些包不可动）。
- **提交**：`docs(research): map zcode protocol and agent core boundary`。

### P0-5 DSH UI 盘点

- **动作**：盘点 `apps/web`、`packages/client/ui-*` 的时间线、工具卡、diff、审批、计划、用量组件；评估独立复用成本。
- **产出**：`docs/research/dsh-ui-inventory.md`。
- **验证**：列出组件路径、依赖、复用等级（直接复用/改造/仅参考）；许可结论。
- **提交**：`docs(research): inventory dsh ui components`。

### P0-6 事件映射与 Spike

- **动作**：执行 S1–S5；产出事件映射表和 Spike 结论。
- **产出**：`docs/research/event-model-mapping.md`、`docs/research/spike-results.md`、`artifacts/spikes/`。
- **验证**：S1–S5 每项有“通过/失败/部分通过”与证据；关键事件无缺口或缺口有替代方案。
- **提交**：`docs(research): record spike results and event mapping`。

### P0-7 实现方式对比与 ADR-002

- **动作**：对比 I1–I4，加权评分；写 ADR-002；冻结 MVP 范围。
- **产出**：`docs/research/ui-integration-options.md`、`docs/adr/ADR-002-ui-integration.md`、`plans/phase-1-mvp.md`。
- **验证**：ADR-002 状态“接受”；MVP 范围 Must/Should/Could 明确；G0 清单全部勾选。
- **提交**：`docs(adr): accept ui integration approach (ADR-002)`。
- **Gate**：合并 `phase/0-research` → `main`，tag `phase-0-done`。

---

## 3. Phase 1：垂直切片 MVP

> 时间盒：1–2 周当量
> 目标：新 UI 驱动 ZCode 核心，完成一次真实闭环。
> 默认实现方式以 ADR-002 为准；本计划按“UI 壳 + ZCode Client/协议”设计。

### P1-1 工程骨架

- **动作**：在 `workbench/` 建立 pnpm workspace；创建 UI 应用（React 19 + Vite + TypeScript）；接入测试（Vitest）与 E2E（Playwright）。
- **产出**：可启动的空白 UI；`pnpm build/test` 通过。
- **验证**：`pnpm build` 成功；`pnpm test` 有至少 1 个通过用例；`pnpm dev` 可访问。
- **提交**：`feat(workbench): scaffold ui shell and test harness`。

### P1-2 ZCode 连接层

- **动作**：实现 ZCode 会话连接（协议或 client 包）；建立消息收发、事件订阅、错误处理。
- **产出**：连接模块 + 单元测试；mock 事件回放。
- **验证**：用 mock/录制事件跑通一次会话握手；断线有明确错误。
- **提交**：`feat(core): connect ui shell to zcode session`。

### P1-3 时间线与流式消息

- **动作**：实现 DSH 风格时间线、消息分组、流式渲染、状态与耗时。
- **产出**：消息 UI + 组件测试 + 截图。
- **验证**：录制事件可完整渲染；长消息不卡顿；刷新后恢复。
- **提交**：`feat(ui): add dsh-style timeline and streaming messages`。

### P1-4 工具调用与审批

- **动作**：工具调用卡片（参数/结果/错误/重试）；审批请求 UI（允许一次/总是/拒绝）。
- **产出**：工具卡与审批组件；交互测试。
- **验证**：mock 工具事件完整展示；审批决策能回传并改变会话状态。
- **提交**：`feat(ui): add tool call cards and approval flow`。

### P1-5 Diff 展示

- **动作**：文件变更 diff 视图（行内/并排、语法高亮、跳转）；接受/拒绝（若协议支持）。
- **产出**：Diff 组件 + 测试 + 截图。
- **验证**：多文件变更正确渲染；大 diff 可滚动；与工具结果关联。
- **提交**：`feat(ui): add diff viewer`。

### P1-6 会话持久化与错误恢复

- **动作**：刷新恢复、错误态、重试、断流提示。
- **产出**：持久化层 + 恢复测试。
- **验证**：刷新后会话恢复；模拟断流后可重试；错误信息可读。
- **提交**：`feat(session): persist and restore session state`。

### P1-7 MVP 端到端验证

- **动作**：在一个真实小仓库执行“读码 → 改码 → 跑测试 → 修复”；用 mock LLM 做自动化 E2E，live 模型作为可选手工验证。
- **产出**：E2E 脚本、验收记录、截图。
- **验证**：E2E 通过；全过程未修改 ZCode Agent 核心；关键事件日志完整。
- **提交**：`test(e2e): verify mvp closed loop`。
- **Gate**：合并 `phase/1-mvp` → `main`，tag `phase-1-done`。

---

## 4. Phase 2：能力暴露与对齐 ✅

> 时间盒：1–2 周当量
> 目标：ZCode 已有能力在新 UI 中可用、可见。
> 详细计划、逐项状态与真实模型配置步骤：[phase-2-capabilities.md](phase-2-capabilities.md)

按增量实现，每项独立提交与验证：

| 编号 | 能力 | 验收标准 |
| --- | --- | --- |
| P2-1 | 模型/Provider 配置 | 可切换模型、配置 baseURL/密钥（本地存储）；错误提示清晰 |
| P2-2 | 会话管理 | 列表、重命名、归档、搜索、恢复 |
| P2-3 | 上下文与用量 | token 用量、压缩提示、上下文详情 |
| P2-4 | 计划模式 | 计划生成/更新/完成态可见；与执行关联 |
| P2-5 | MCP / 工具可见性 | 已连接 MCP 与工具列表可见；调用结果可追溯 |
| P2-6 | Skills / Commands | 可用列表、触发方式、结果展示 |
| P2-7 | 检查点/回滚 | 可查看与恢复检查点（若核心支持） |
| P2-8 | 子 Agent / 并行任务 | 任务树/状态展示（若核心支持） |

- **验证**：11 文件 / 51 单测 + `scripts/e2e-smoke.sh` 跨进程冒烟（EXIT 0）；能力清单在 `docs/` 中更新。
- **Gate**：✅ 已合并 `main`，tag `phase-2-done`。

---

## 5. Phase 3：UI/UX 打磨 ✅

> 时间盒：1 周当量
> 目标：DSH 风格的信息密度与交互手感。
> 详细拆分与逐项状态：[phase-3-polish.md](phase-3-polish.md)

| 编号 | 项目 | 验收标准 |
| --- | --- | --- |
| P3-1 | 设计基线与外壳 | token 分层；focus/滚动/动效统一；外壳层级一致 |
| P3-2 | 消息呈现 | Markdown 安全渲染；流式不闪断；复制可用 |
| P3-3 | 代码块与高亮 | 语言标签、复制、折叠；未知语言降级 |
| P3-4 | 时间线密度 | 轮次分组/折叠；工具卡一行可读 |
| P3-5 | 长会话性能 | 大输出折叠；滚动流畅；性能记录 |
| P3-6 | Diff 体验 | 统一/并排切换；大 diff 保护 |
| P3-7 | 审批体验 | 风险说明、快捷键、防误触 |
| P3-8 | 计划/用量面板 | 布局、空态、实时更新 |
| P3-9 | 导航与布局 | 命令面板、快捷键帮助、布局记忆、响应式 |
| P3-10 | 视觉基线与 Gate | 截图基线；全量回归；tag `phase-3-done` |

- **验证**：视觉基线 24 张（连续两次零差异）；e2e 交互/性能；500 轮基准；165 单测。
- **Gate**：✅ 已合并 `main`，tag `phase-3-done`。

---

## 6. Phase 4：日常使用与稳定 🟡

> 时间盒：1 周当量 + 两周 dogfooding
> 目标：可日常使用、可升级、可恢复。
> 详细拆分、验收与逐项状态：[phase-4-stability.md](phase-4-stability.md)。

| 编号 | 项目 | 验收标准 |
| --- | --- | --- |
| P4-1 | 启动与打包 | 一条命令启动 Web；可选的桌面壳/快捷方式 |
| P4-2 | 稳定性 | 崩溃恢复、错误上报（本地）、日志轮转 |
| P4-3 | 升级演练 | `scripts/update-references.sh` + 重新应用适配层 + 回归 |
| P4-4 | 数据备份/迁移 | 会话/配置导出导入 |
| P4-5 | 使用手册 | 安装、配置、常见问题、升级步骤 |
| P4-6 | 两周 dogfooding 报告 | 问题清单、修复记录、剩余风险 |

- **验证**：升级演练成功；备份恢复成功；手册可照做。
- **Gate**：`main` 已整合 Phase 4–9 并打 RC tag `phase-4-rc`；G4 通过后打 `phase-4-done` + 当时产品版本（Phase 9 收口为 0.9.0，tag `v0.9.0` 已于 2026-12-04 补打）。

---

## 7. 验证矩阵

| 层级 | 手段 | 适用 |
| --- | --- | --- |
| 单元 | Vitest | 组件、适配器、事件映射 |
| 集成 | mock server / 录制事件回放 | 协议、会话、审批、恢复 |
| E2E | Playwright | 关键用户路径 |
| 视觉 | Playwright 截图对比 | UI 阶段 |
| 契约 | 核心边界检查脚本 | 每次提交/每阶段 |
| 手工 | 真实仓库任务 | 每阶段 Gate |

**核心不修改检查**：每次 Gate 前对 `references/zcode` 做只读核对（快照 checksum 或 `git status` 不适用，改用 `scripts/verify-references.sh` 记录文件哈希；任何修改立即告警）。

## 8. 停止条件与升级

- 单步超过时间盒 2 倍仍无结论：记录“未决”，选择备选方案，提交文档并继续。
- 必须修改 ZCode Agent 核心才能推进：暂停，写 ADR 说明，等待用户决策。
- 模型/网络不可用：用 mock/录制事件完成机制验证；live 验证标注“待用户环境”。
- 发现 ADR-001 不成立的事实：立即记录，评估是否回退决策。

## 9. 验收材料（每个 Gate）

1. `progress/status.md`：本阶段完成项、未决项、风险。
2. 对应 `docs/research/*` 或 `docs/` 能力文档。
3. 测试输出（单元/集成/E2E）与截图。
4. Git log + tag + 合并记录。
5. Gate 清单逐项勾选结果。
