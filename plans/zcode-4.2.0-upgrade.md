# ZCode 4.2.0 内核升级、分支收口与五分钟打包验证计划

- 分支：`chore/upgrade-zcode-4.2.0`（基于 `main`，已合入 `chore/reference-snapshots-4.2.0`）
- 决策：[ADR-015](../docs/adr/ADR-015-zcode-4.2.0-runtime-upgrade.md)、[ADR-016](../docs/adr/ADR-016-five-minute-package-verification.md)
- 审计：[docs/research/zcode-4.2.0-upgrade-and-verification-2026-12-25.md](../docs/research/zcode-4.2.0-upgrade-and-verification-2026-12-25.md)

## 目标

1. 运行工作副本 `workbench/.work/zcode` 从 4.0.0（`a4b44451`）升级到 4.2.0（`82a618d43999`），与 `references/zcode` 和 LOCK 一致。
2. ADR-010/011 补丁在 4.2.0 上安全延续（补 PREBUILT 保守回退、补 fail-closed 测试覆盖、更新精确哈希）。
3. 引入版本化 `workbench/lockfile/`，杜绝跨版本复制旧锁文件；保留 `zcode.prev-<TS>` 可快速回滚。
4. 新增日常 `package` profile（`desktop` 同义），默认 300s 预算；常规热缓存打包验证实测控制在约 5 分钟，顺延项显式记录。修复 merge 的 `dir` 参数缺失与重复契约单测，保留完整 `release` 矩阵。
5. 仅安全清理已合并且未被 worktree 占用的本地分支；不强制删除未合并分支，不擅自删除远端分支。

## 执行步骤

- [x] 备份数据与 4.0 证据至 `artifacts/upgrade/20261225T024323Z/`，合入参考快照分支
- [x] 完成 4.2.0 上游契约审计与实测耗时归因，落 ADR-015/016 与经验日志
- [x] 实现 `core-lockfile.mjs`、接入 `sync-app.sh` / `rehearse-upgrade.sh` 与锁文件入库
- [x] 更新 ADR-011 补丁与 `core-patches.sha256`、补测试正则与契约测试
- [x] 实现 ADR-016 验证分层、`dir` 修复、安装 stamp、指纹优化、宿主环境清理与产物哨兵缓存
- [x] 在独立候选目录安装（首次 `--online` 预热 store 并保存 lockfile）、构建、单测、核心并发测试与 smoke，通过后换名切换主工作副本
- [x] 主工作副本完整升级回归（边界、doctor --deep、并发、UI tsc/test/build、Provider、聚焦/full UX、视觉按差异确认、桌面 fast、`package` 实测计时）
- [x] 更新 `docs/upgrade-runbook.md`、`AGENTS.md`、`progress/status.md`、`plans/roadmap.md` 及 ADR-010/011 复核记录并提交
- [ ] 安全清理已合并本地分支（`chore/reference-snapshots-4.2.0` 等），汇报远端分支与 `.prev` 回滚目录处置建议
