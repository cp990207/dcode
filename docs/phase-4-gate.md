# Phase 4 Gate G4 预验收（2026-12-03）

> 结论：**工程项完成并通过最终回归（11/11），G4 时间条件未满足**。连续两周 dogfooding 周期为 **2026-12-03 → 2026-12-17**，最早 2026-12-17 才能判定 Gate。
> 分支：`main`（Phase 4–7 已整合，tag `phase-4-rc`）；计划：[plans/phase-4-stability.md](../plans/phase-4-stability.md)；dogfooding：[progress/dogfooding.md](../progress/dogfooding.md)。
> 最终源码：工程代码 `62eae55`，最终文档 `248ecd7`（docs-only）；最终回归证据：`artifacts/phase4/final-regression-2026-12-03.txt`；最终升级演练：`artifacts/upgrade/20261203T015427Z/manifest.json`。

## 1. 交付矩阵

| 编号 | 范围 | 状态 | 证据 |
| --- | --- | --- | --- |
| P4-0.1 | 基线复核 + Phase 4 计划 | ✅ | `artifacts/phase4/baseline-2026-12-03.txt`；tag `p4-start` |
| P4-0.2 | 运行版本清单 | ✅ | `dist/version.json` + 设置页“关于”；`artifacts/phase4/p4-0-2-version.txt` |
| P4-0.3 | 工作副本核心边界 | ✅ | `scripts/verify-core-boundary.sh`；`artifacts/phase4/p4-0-3-core-boundary.txt` |
| P4-0.4 | dogfooding 记录机制 | ✅ | `progress/dogfooding.md` |
| P4-1.1 | doctor 环境体检 | ✅ | `scripts/doctor.sh` 18 项；`artifacts/phase4/p4-1-1-doctor.txt` |
| P4-1.2 | healthcheck | ✅ | `scripts/healthcheck.sh`；`artifacts/phase4/p4-1-2-healthcheck.txt` |
| P4-1.3–1.5 | 启动/日志/status/stop | ✅ | `test-startup.sh` 5 组；`artifacts/phase4/p4-1-3-startup.txt` |
| P4-2.1–2.4 | 备份/恢复/自测/文档 | ✅ | `test-data-tools.sh` 5 组；真实备份 PASS；`artifacts/phase4/p4-2-data-tools.txt` |
| P4-3.1–3.4 | 错误边界/重连/诊断 | ✅ | `e2e-resilience.sh` PASS；`artifacts/phase4/p4-3-resilience.txt` |
| P4-4.1–4.4 | 升级手册/演练/检查 | ✅ | 无网络完整演练 191 单测 + e2e；实网 HEAD 未变（no-op）；`artifacts/upgrade/20261203T015427Z/manifest.json` |
| P4-5.1–5.2 | 运行手册/Windows 入口 | ✅ | `docs/runbook.md`；`scripts/start-dcode.cmd` |
| P4-6.1 | 两周 dogfooding | 🟡 进行中 | 起止 2026-12-03 → 2026-12-17 |

## 2. 工程验证（最终回归）

> 最终回归在 `phase/4-stability` 收口提交（现已在 `main`）上执行；结果见 `artifacts/phase4/final-regression-2026-12-03.txt` 与 `artifacts/upgrade/<ts>/manifest.json`。

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 单元/渲染测试 | `pnpm --filter @dcode/ui test` | 29 文件 / **191 测试通过** |
| 构建 | `bash scripts/build-dcode-ui.sh` | 成功；`version.json` 对应 HEAD |
| 功能冒烟 | `bash scripts/e2e-smoke.sh` | PASS（mock LLM + 隔离 Server + Edge） |
| 韧性 | `bash scripts/e2e-resilience.sh` | PASS（崩溃兜底 + 断线重连 + 历史恢复） |
| 视觉 | `bash scripts/e2e-visual.sh` | 24 张零差异 |
| 启动/日志 | `bash scripts/test-startup.sh` | 5 组 PASS |
| 数据工具 | `bash scripts/test-data-tools.sh` | 5 组 PASS |
| 核心边界 | `bash scripts/verify-core-boundary.sh` | 通过（仅 workspace/lock 允许差异） |
| 环境体检 | `bash scripts/doctor.sh --deep` | PASS（20 OK / 0 WARN / 0 FAIL） |
| 升级演练 | `bash scripts/rehearse-upgrade.sh` | 7 步全成功：install 119s / CLI 52s / 单测 191 / e2e PASS；`20261203T015427Z` |
| 最终回归汇总 | `artifacts/phase4/final-regression-2026-12-03.txt` | **11/11 PASS**，0 FAIL |

### 2.1 2026-12-04 复核（Phase 9 后）

> 目的：Phase 8/9 合并后重新确认 G4 的工程基线没有被破坏；时间门控仍按 2026-12-17。

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 单元/渲染 | `pnpm --filter @dcode/ui test` | 38 文件 / **258 通过** |
| Web 冒烟 | `bash scripts/e2e-smoke.sh` | PASS |
| UX E2E | `bash scripts/e2e-ux.sh` | PASS |
| 韧性 | `bash scripts/e2e-resilience.sh` | PASS |
| 视觉 | `bash scripts/e2e-visual.sh` | **48 张 PASS**（±2 AA 容差） |
| 桌面专项 | `bash scripts/test-desktop.sh` | **4/4 PASS**（staging/生命周期/win-unpacked/portable） |
| 启动 | `bash scripts/test-startup.sh` | 5 组 PASS |
| 数据 | `bash scripts/test-data-tools.sh` | 5 组 PASS |
| 核心边界 | `bash scripts/verify-core-boundary.sh` | PASS（核心零修改） |
| 体检 | `bash scripts/doctor.sh --deep` | PASS（复核时 19 OK / 1 WARN / 0 FAIL；提交并重建 UI 后 **20 OK / 0 WARN / 0 FAIL**） |

- 证据：`artifacts/e2e/`、`artifacts/p5/ux-e2e/`、`artifacts/visual/current/`、`artifacts/p9/`。
- 结论：工程基线保持；不改变 G4 时间门控，不提前宣称 G4 通过；`v0.9.0` 已在 2026-12-04 补打。

## 3. Dogfooding 状态

- 开始：2026-12-03；计划结束：2026-12-17（连续 14 天）。
- 当前记录：`progress/dogfooding.md`；DF-001…DF-010 已建立，P1/P2 工程项已闭环。
- 判定标准：
  - 连续 14 天有使用记录；
  - 无 P0 阻断；P1 已修复或有明确绕过；
  - 每项修复有提交、测试/证据、日志闭环；
  - 最终回归全绿。
- **当前不能宣称 G4 通过**：时间条件未满足，且需要真实每日使用数据。

## 4. Gate G4 检查清单

- [x] P4-0.x：版本清单、核心边界、dogfooding 记录机制完成。
- [x] P4-1.x：doctor/healthcheck/start/status/stop/logs 可用，隔离生命周期验证通过。
- [x] P4-2.x：备份/恢复/自测/文档完成，往返一致。
- [x] P4-3.x：错误边界、重连策略、自动重连与会话恢复、诊断导出完成。
- [x] P4-4.x：升级手册、无网络演练、实网检查、差异报告完成；失败可回滚。
- [x] P4-5.x：运行手册可照做；README 同步；Windows 入口可用。
- [ ] 连续两周（2026-12-03 → 2026-12-17）日常使用无阻断；问题闭环。
- [x] 最终回归：单测/构建/e2e 冒烟/韧性/视觉/数据/启动/核心边界全绿（11/11；时间窗结束再复核一次）。
- [x] 文档、状态、经验同步；Phase 4–7 已整合 `main`（tag `phase-4-rc`）。
- [ ] G4 通过后打 annotated tag `phase-4-done` 与 `v0.9.0`（Phase 9 收口产品版本；`v0.9.0` 已于 2026-12-04 补打）。

## 5. 已知限制与剩余风险

1. **空会话不可恢复**：Server 重启后，未产生历史消息的空会话可能返回 `project.session-lineage-invalid`，客户端会新建会话兜底；有消息的会话已验证可恢复（EXP-0040）。
2. **重连上限**：指数退避 500ms→8s，最多 8 次；超过后需手工刷新或检查 Server。
3. **备份含密钥**：备份归档包含 `provider_config.json`（API Key），必须按私密数据处理，不能上传/提交。
4. **运行中数据一致性**：备份默认要求停止服务；`--force` 可能得到不一致的 SQLite/WAL。
5. **升级演练锁文件**：无网络演练复用当前工作副本 lockfile；实网升级需先联网重新解析 UI 依赖（EXP-0041）。
6. **视觉基线环境相关**：SHA-256 与机器/字体相关，跨机器需 `--update`。
7. **实网升级为 no-op**：2026-12-03 上游 HEAD 与锁定 commit 相同，未真正经历上游破坏性变更；下次上游更新时按升级手册执行。

## 6. 如何在 2026-12-17 收口

```bash
# 1) 两周记录检查
cat progress/dogfooding.md

# 2) 最终全量回归
pnpm --filter @dcode/ui test
bash scripts/build-dcode-ui.sh
bash scripts/e2e-smoke.sh
bash scripts/e2e-ux.sh
bash scripts/e2e-resilience.sh
bash scripts/e2e-visual.sh
bash scripts/test-startup.sh
bash scripts/test-data-tools.sh
bash scripts/test-desktop.sh
bash scripts/verify-core-boundary.sh
bash scripts/doctor.sh --deep
bash scripts/rehearse-upgrade.sh

# 3) 更新 docs/status-report.md、progress/status.md、本文件
# 4) main 已是 RC；G4 通过后打 annotated tag phase-4-done 与 v0.9.0
```

## 7. 变更记录

- 2026-12-03：创建 G4 预验收；工程项完成，dogfooding 时间门控至 2026-12-17。
- 2026-12-03：最终回归 11/11；最终升级演练 191 单测 + e2e 全成功（`20261203T015427Z`）。
- 2026-12-03：Phase 5 UI/UX 工程完成（`phase/5-uiux`）：205 单测 + UX E2E + 视觉 24 零差异；G4 最终回归将在 2026-12-17 覆盖合并后的分支。
- 2026-12-03：Phase 6 细节打磨工程完成（`phase/6-polish`）：目录选择器 + 中性表面 + 焦点几何；223 单测 + UX E2E + 视觉 24 零差异；G4 最终回归命令已包含 `e2e-ux.sh`。
- 2026-12-03：Phase 4–7 整合进 `main`：`main` 从 `phase-3-done` 快进至 `5632273`；新增 annotated tag `phase-4-rc`；`p7-start`/`p7-done` 改为 annotated；删除 8 个已合并阶段分支。G4 时间门控不变，通过后打 `phase-4-done` + 当时产品版本。
- 2026-12-04：Phase 8/9 收口后复核：产品版本 0.9.0，补打 `v0.9.0`；G4 收口 tag 口径更新为 `phase-4-done` + `v0.9.0`；现场回归结果见新增 §2.1。
