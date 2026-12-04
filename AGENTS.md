# AGENTS.md — dcode 工作区约定

面向在本仓库工作的 AI Agent（包括 ZCode 自身）。

## 当前阶段

**Phase 11 已收口（Provider 自由配置与桌面主题）**：无 Provider 首次启动可用、模板/自定义 URL/Key/模型名/协议/思考等级、Provider 编辑与连接测试、桌面菜单栏/标题栏亮暗同步并持久化；tag `p11-start` / `p11-done` / `phase-11-done` / `v0.11.0`。计划 [plans/phase-11-provider-config.md](plans/phase-11-provider-config.md)，Gate [docs/phase-11-gate.md](docs/phase-11-gate.md)，审计 [docs/research/provider-config-2026-12.md](docs/research/provider-config-2026-12.md)。Phase 10 已收口（`/` 命令面板、Provider 常用模板、连接降噪、IME/输入框/滚动；tag `p10-start` / `p10-done` / `phase-10-done` / `v0.10.0`，Gate [docs/phase-10-gate.md](docs/phase-10-gate.md)）。Phase 8、Phase 9 已收口并合并 `main`（tag `p8-done`/`phase-8-done`、`p9-done`/`phase-9-done`、产品 `v0.9.0`）；G4 时间门控（2026-12-17）继续。Phase 7（tag `p7-done`）、Phase 6（`p6-done`）、Phase 5（`p5-done`）、Phase 4（工程完成，dogfooding 至 2026-12-17）已收口；Phase 0/1/2/3 已通过 Gate（`phase-3-done`）。Phase 9 已交付：Electron 壳、Server 生命周期、原生目录选择桥、自包含 staging（便携 Node + 44 个外部依赖 + runtime host + UI）、Windows `zip`/`nsis`/`portable` 产物；11/11 回归 PASS。详见 [plans/phase-9-desktop.md](plans/phase-9-desktop.md)、[docs/desktop-runbook.md](docs/desktop-runbook.md)、[docs/phase-9-gate.md](docs/phase-9-gate.md)。

- 产品实现只放在 `workbench/`；ZCode Agent 核心仍只读。
- 真实模型密钥只写入 gitignored 的 `provider_config.json`，不提交、不写入文档；UI 不回显 Key。
- 改动后至少跑：`pnpm --filter @dcode/ui test`（在工作副本 `workbench/.work/zcode`）与 `bash scripts/e2e-smoke.sh`；Provider/设置/连接改动追加 `bash scripts/e2e-provider.sh`；侧栏/设置/工作区改动追加 `bash scripts/e2e-ux.sh`；视觉改动追加 `bash scripts/e2e-visual.sh`（有意变更后 `--update`）；韧性改动追加 `bash scripts/e2e-resilience.sh`；数据/启动工具改动追加 `bash scripts/test-data-tools.sh` / `bash scripts/test-startup.sh`；桌面端改动追加 `bash scripts/build-desktop.sh` 与 `bash scripts/test-desktop.sh`；涉核心/升级时追加 `bash scripts/verify-core-boundary.sh`、`bash scripts/doctor.sh --deep`。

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
