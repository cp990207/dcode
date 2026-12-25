# ADR-015：ZCode 运行时内核升级至 4.2.0 与可复现锁文件基线

- **状态**：接受
- **日期**：2026-12-25
- **决策者**：caope
- **前置决策**：[ADR-001](ADR-001-integration-architecture.md)、[ADR-010](ADR-010-safe-tool-concurrency.md)、[ADR-011](ADR-011-official-plugin-runtime-build-reuse.md)

## 背景

dcode 运行工作副本 `workbench/.work/zcode` 停留在 ZCode 4.0.0（`a4b44451`），而上游最新 `main` 与 `references/zcode` 已到 4.2.0（`82a618d43999`），参考与运行长期错位导致核心边界与 doctor 持续不一致，也阻碍后续新需求直接使用 4.2.0 的客户端/服务端能力。

升级涉及两个已批准的核心补丁（ADR-010/011）、pnpm 跨版本依赖锁与桌面运行时资产契约。

## 候选方案

| 方案 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- |
| 直接把 4.0 工作副本里的源码文件逐个覆盖到 4.2 | 看似快 | 容易漏删上游已删除文件、混入旧构建产物 | 拒绝 |
| 直接覆盖旧工作副本、原地升级 | 目录路径不变 | 失败时破坏唯一可运行环境，回滚慢 | 拒绝 |
| 在独立候选目录从 `references/zcode` 干净重建、验证通过后原子换名切换，保留 `zcode.prev-<TS>` | 干净可复现，旧环境随时秒级回滚 | 需要一次候选安装与构建 | **采用** |
| 跨版本直接复制旧工作副本 `pnpm-lock.yaml` | 离线 | 把 4.0 依赖锁强塞给 4.2 | 拒绝 |

## 决策

1. **基线锁定**：ZCode 内核升级到 `zai-org/ZCode@main` 的 `82a618d43999f50b22115cfba5d602ec2c6b9e8b`（4.2.0），`references/LOCK.md` 与 `workbench/.work/zcode/.dcode-source.json` 一致。`references/` 保持只读。
2. **核心补丁延续并适配 4.2.0**：
   - ADR-010 补丁语义不变；4.2.0 静态 `metadata.concurrentSafe` 仍为 `false`，流式提前执行路径不会绕过调度准入并行 Bash。补齐 `test-safe-tool-concurrency.sh` 遗漏的权限规则读取失败 fail-closed 用例。
   - ADR-011 补丁增加 `process.env.ZCODE_DESKTOP_AGENT_PREBUILT !== "1"` 条件：4.2.0 新增的 PREBUILT 模式跳过插件构建，prepare 不得假定插件已由 CLI 重建，必须回到保守构建与校验路径。
   - 同步更新 `workbench/patches/core-patches.sha256` 精确补丁后哈希，重新验证补丁后文件与上游 4.2.0 的精确边界。
3. **版本化工作区锁文件**：新增 `workbench/lockfile/pnpm-lock.yaml` 与 `manifest.json`，由 `scripts/core-lockfile.mjs` 维护：
   - 仅当参考 `pnpm-lock.yaml` 的 SHA-256 与 dcode 相关 `package.json` 组合哈希均匹配 manifest 时，离线复用保存的锁文件；
   - 任一不匹配时，以**当前参考 `pnpm-lock.yaml`** 为基底执行 `pnpm install --lockfile-only`（离线优先，非离线模式允许联网补齐），生成包含 `apps/dcode-ui` 与 `apps/dcode-desktop` importer 的锁文件并更新 `workbench/lockfile/`；
   - `sync-app.sh` 与 `rehearse-upgrade.sh` 统一调用该脚本，彻底移除“从旧工作副本复制 lockfile”逻辑。
4. **安全切换与回滚**：旧 `workbench/.work/zcode` 改名保留为 `workbench/.work/zcode.prev-<UTC>`，候选验证通过后换名为正式工作副本；切换后重跑核心边界、doctor --deep、运行时构建与 smoke/桌面 fast。确认稳定前不删除 `.prev` 回滚目录（至少保留一个发布周期）。

## 后果

- 正面：运行内核与参考快照均为 4.2.0，核心边界/doctor 恢复一致；锁文件与上游版本严格绑定、入库可追溯；升级流程无需手工拼 lockfile。
- 负面：候选目录构建需要磁盘空间（当前 D 盘可用 >350 GiB，充足）；`workbench/lockfile/pnpm-lock.yaml` 约数百 KB 入库，依赖变更时需一并提交更新。

## 验证

- `apply-core-patches.sh` 幂等应用与精确哈希通过；`verify-core-boundary.sh`、`test-core-boundary.sh`、`doctor.sh --deep` 通过。
- `test-safe-tool-concurrency.sh` 覆盖全部 ADR-010 新增调度测试（含权限规则加载失败回退）；ADR-011 契约测试新增 `ZCODE_DESKTOP_AGENT_PREBUILT=1` 反证与 9 插件清单包含关系检查。
- 候选与切换后 `pnpm install --frozen-lockfile`、Server/CLI/UI 构建、UI 全量单测、UI/桌面 tsc、smoke、Provider、chat/UX、核心边界与桌面 `--fast` 通过。
