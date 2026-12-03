# AGENTS.md — dcode 工作区约定

面向在本仓库工作的 AI Agent（包括 ZCode 自身）。

## 当前阶段

**Phase 7（输入区与浮层细节）工程完成，Phase 4–7 已整合进 `main`（tag `phase-4-rc`），G4 待 2026-12-17 时间门控**（tag `p7-done`）。Phase 6（细节打磨，tag `p6-done`）、Phase 5（UI/UX 质感，tag `p5-done`）已收口；Phase 4（稳定/日用）工程项已完成，dogfooding 继续至 2026-12-17；Phase 0/1/2/3 已通过 Gate 并合并 `main`（tag `phase-3-done`）。Phase 7 已完成：输入区去聚焦高亮、上下文环形触发器 + 锚定浮层（三行图例/分段条）、模型/推理等级两级菜单（修复 `switchModelConfig` CAS）、关于页 0.7.0 + 产品阶段；236 单测 + UX E2E 覆盖输入焦点/上下文/模型/关于。详细拆分见 [plans/phase-7-composer.md](plans/phase-7-composer.md)，审计见 [docs/research/uiux-composer-2026-12.md](docs/research/uiux-composer-2026-12.md)，Gate 见 [docs/phase-7-gate.md](docs/phase-7-gate.md)。

- 产品实现只放在 `workbench/`；ZCode Agent 核心仍只读。
- 真实模型密钥只写入 gitignored 的 `provider_config.json`，不提交、不写入文档；UI 不回显 Key。
- 改动后至少跑：`pnpm --filter @dcode/ui test` 与 `bash scripts/e2e-smoke.sh`；侧栏/设置/工作区改动追加 `bash scripts/e2e-ux.sh`；视觉改动追加 `bash scripts/e2e-visual.sh`（有意变更后 `--update`）；韧性改动追加 `bash scripts/e2e-resilience.sh`；数据/启动工具改动追加 `bash scripts/test-data-tools.sh` / `bash scripts/test-startup.sh`；涉核心/升级时追加 `bash scripts/verify-core-boundary.sh`、`bash scripts/doctor.sh --deep`。

## 架构不变式

- ZCode Agent 核心默认只读：agent loop、工具、权限、会话、模型接入、上下文管理。
- 需要修改核心时，必须先写 ADR，说明原因、范围、回滚方案，并在提交信息中标注。
- UI 层可独立迭代；集成缝优先放在 ZCode 客户端/服务端协议边界。
- 复用 DSH 代码需保留 MIT 声明；ZCode 侧遵守 Apache-2.0。

## 每次开始工作前

1. 读 `progress/status.md`，确认当前阶段与下一步。
2. 读 `plans/roadmap.md` 与对应阶段计划。
3. 检索 `experience/log.md`，避免重复踩坑。
4. 涉及架构选择时，先看 `docs/adr/` 是否已有结论。

## 必须遵守

- `references/` 只读；升级参考版本只通过 `scripts/update-references.sh`。
- 不修改 ZCode Agent 核心；确需修改时先立 ADR。
- 新发现的问题/方案先记录到 `experience/log.md` 或 `docs/research/`，再改代码。
- 每个有意义的架构决策补一条 ADR，编号递增，状态明确（提议 / 接受 / 废弃）。
- 提交前更新 `progress/status.md` 的进度与下一步。
- 不提交密钥、`.env`、构建产物、参考源码。
- 文档默认中文；代码、提交信息、分支名用英文。

## 目录速查

| 目录 | 放什么 |
| --- | --- |
| `docs/` | 章程、调研、架构、ADR |
| `plans/` | 路线图、阶段计划 |
| `progress/` | 状态与下一步 |
| `experience/` | 踩坑与解决方案 |
| `references/` | 上游源码（只读，gitignore） |
| `workbench/` | 我们的实现代码 |
| `artifacts/` | 截图、原型、实验产物（gitignore） |
| `scripts/` | 辅助脚本 |
