# 当前进度

> 更新时间：2026-12-02
> 当前阶段：Phase 0（集成缝验证与决策）
> 架构方向：**ZCode Agent 核心 + DSH 风格 UI**（[ADR-001](../docs/adr/ADR-001-integration-architecture.md) 已接受）

## 阶段状态

| 任务 | 状态 | 备注 |
| --- | --- | --- |
| 0.1 工作区初始化 | ✅ 完成 | 目录、Git、脚本、文档模板、参考仓 |
| 0.2 双系统体验基线 | 🔄 进行中 | DSH 已跑通（mock）；ZCode 待运行 |
| 0.3 ZCode 协议/核心边界 + DSH UI 盘点 | ✅ 源码研究完成 | 文档已产出；运行时验证待做 |
| 0.4 UI 集成方式与 Spike | 🔄 进行中 | 方案对比完成；S1/S2/S5 待运行时验证 |
| 0.5 ADR-002 决策 | 🔄 草案完成 | 提议 I2，待 S1 验证后接受 |

## 最近完成

- 2026-12-02：创建目录骨架与 Git 仓库（main），初始提交 `832d848`，tag `phase-0.1-init`。
- 2026-12-02：拉取 4 个参考仓库并锁 commit：大仓库用 codeload tarball 快照（zcode / dsh / zcode-plugins），小仓库 cordis 用浅克隆；原因见 `experience/log.md` 的 EXP-0005。
- 2026-12-02：建立文档体系（章程、路线图、Phase 0 计划、经验库）。
- 2026-12-02：**架构决策 ADR-001 通过**：ZCode Agent 核心 + DSH 风格 UI；核心默认只读，集成缝放在 UI/Agent 协议边界。
- 2026-12-02：同步更新章程、路线图、Phase 0 计划、README、AGENTS 与工作台约定。
- 2026-12-02：新增 [主执行计划](../plans/master-execution-plan.md)：Phase 0–4 分步、每步验证与提交、阶段 Gate 与 tag。
- 2026-12-02：新增 [Phase 0.2 执行清单](../plans/phase-0.2-ux-baseline.md) 与 [UX 基线模板](../docs/research/ux-baseline.md)。
- 2026-12-02：P0-1 完成：本地 Node 24.23.0 + corepack 版本隔离验证通过（DSH pnpm 11.28.5、ZCode pnpm 10.33.2）。
- 2026-12-02：DSH Web 用 npm 包 + mock LLM 跑通，完成对话/轨迹/工具卡/用量的体验基线；截图在 `artifacts/ux-baseline/`。
- 2026-12-02：ZCode 源码研究完成：UI 与 Agent 核心有进程边界，`@zcode/client` + V4 协议可行；核心边界清单已产出。
- 2026-12-02：DSH UI 组件盘点完成：零 Cordis 的 `ui-primitives`/`ToolRow`/`DiffBlock`/`ApprovalCard` 等可复用。
- 2026-12-02：ADR-002 草案：采用 I2（新 UI 壳 + `@zcode/client`），待 S1 运行时验证。
- 2026-12-02：ZCode 工作副本已复制到 `workbench/.work/zcode`，依赖安装进行中。

## 下一步（按顺序）

1. Phase 0.2：按 [执行清单](../plans/phase-0.2-ux-baseline.md) 跑通 DSH Web 与 ZCode Web，填写 [UX 基线模板](../docs/research/ux-baseline.md)。
2. Phase 0.3：阅读 ZCode 前端/后端协议与 Agent 核心边界，产出“不可动”清单。
3. Phase 0.3：盘点 DSH UI 组件与数据模型，评估复用成本。
4. Phase 0.4：执行 S1–S5 Spike，产出 `spike-results.md`。
5. Phase 0.5：写 ADR-002（UI 集成实现方式）与 `plans/phase-1-mvp.md`。
6. 准备 G0 评审材料。

## 阻塞项

- 暂无。

## 待决策

- ADR-002：UI 集成实现方式（I1 fork 前端 / I2 新壳 / I3 DSH 客户端适配 / I4 混合）。
- 可选、不阻塞：是否配置远程 Git 仓库；是否在弱网恢复后切回 git 浅克隆。
- 暂缓：初版计划中的 6 个偏好问题，按需在 Phase 0.2 / Phase 2 确认。

## 变更记录

- 2026-12-02：初始化工作区。
- 2026-12-02：ADR-001 接受，计划与文档按“ZCode 核心 + DSH UI”收敛。
