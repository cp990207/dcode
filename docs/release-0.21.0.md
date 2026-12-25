# dcode 0.21.0 发布说明

> 日期：2026-12-25
> 阶段：Phase 28 ZCode 4.2.0 内核升级与打包验证提速
> 分支：升级分支 `chore/upgrade-zcode-4.2.0` 与发布分支 `chore/release-0.21.0` → `main`
> 版本 tag：`phase-28-done` / `v0.21.0`（annotated，均指向产品构建提交 `4bb669efd3b6878f1ee5f8658d91d3f79d0a85e7`）
> 产品构建提交：`4bb669efd3b6878f1ee5f8658d91d3f79d0a85e7`
> 范围：ZCode 内核 4.0.0 → 4.2.0（`82a618d43999`）、核心补丁 4.2.0 复核与保护、五分钟日常打包验证与分层缓存、版本化依赖锁文件、分支与验证纪律收口。另含升级前已发布的 Phase 27 对话与模型自主网页搜索能力（`0.20.0` 内核为 4.0.0，本版将其迁移到 4.2.0 内核）。

## 主要变化

- **ZCode 内核升级至 4.2.0（[ADR-015](adr/ADR-015-zcode-4.2.0-runtime-upgrade.md)）**：运行工作副本、参考快照与 `references/LOCK.md` 统一为 ZCode 4.2.0（`82a618d43999f50b22115cfba5d602ec2c6b9e8b`）。保留并复核 ADR-010 只读 Bash 安全并发与 ADR-011 插件构建复用补丁（按 4.2.0 零偏移重生成并更新精确哈希）；补 ADR-011 对 4.2.0 新增 `ZCODE_DESKTOP_AGENT_PREBUILT=1` 模式的保守回退保护，修复 ADR-010 权限规则加载失败 fail-closed 测试未被筛选正则命中的问题（13/13 新增并发用例实测命中）。
- **五分钟日常打包验证（[ADR-016](adr/ADR-016-five-minute-package-verification.md)）**：新增 `package` profile（`desktop` 同义），默认 300s 预算，一次 `dir` 打包（不压缩 zip/nsis/portable、不发布根目录 `release/`）+ win-unpacked 快速桌面回归 + 预算内受影响 E2E；预算外受影响套件显式记录 `deferredSteps`（顺延≠通过）。`merge` 改为 `dir` 构建、契约单测与类型检查去重；`release` 保留完整发布矩阵。典型 UI 改动 `package --fresh`（8 步全执行、0 复用）实测 **291.3s（4 分 51 秒）全 PASS**。
- **可复现依赖锁与安装加速**：`workbench/lockfile/` 入库并与参考 `pnpm-lock.yaml` 哈希绑定（跨版本以新参考锁为底重算，绝不复制旧版本工作副本锁文件）；锁文件复用哈希只取依赖相关字段，版本号或 phase 元数据变更不会触发锁文件重算与打包中途变脏；`workspace-install.mjs` 在安装输入未变时跳过重复 `pnpm install`（命中 ~0.13s）。
- **验证可靠性与宿主环境隔离**：步间运行时指纹改为共享遍历的 stat-token 缓存内容哈希（只哈希 dcode 运行时依赖闭包与插件/技能资产，排除上游无关 desktop test / ui / web 目录）；本地 `dir` 与 `--fast` 证据复用增加产物存在/未改动哨兵校验，压缩安装包与发布类步骤默认保持新鲜执行；原子写 rename 增加 Windows `EPERM/EBUSY/EACCES` 退避重试；`verify.mjs` 子进程与 `scripts/clean-env.sh` 隔离宿主终端 safe-delete 拦截与超大 MCP 环境变量；`doctor-test` 计划顺序放在构建之后。
- **分支与工程收尾**：本地合并升级分支；安全删除已合并的本地与远端分支 `chore/reference-snapshots-4.2.0`（远端 `main` 通过 GitHub 官方 Git Database API 以精确 SHA 快进，本地与远端提交 SHA 完全一致）；经用户确认永久删除约 6.6 GiB 旧 4.0.0 回滚工作副本 `zcode.prev-20261225T031243Z`。

## 验证与真实验收

- **正式 release 验证矩阵**：在干净的 `main` 产品构建提交 `4bb669efd3b6878f1ee5f8658d91d3f79d0a85e7` 上执行 `node scripts/verify.mjs --profile release --owner release --base 2df50138bdf3925e8aed30019f0a2d05f7b7b504 --fresh`：**20/20 步骤全新执行（executed=20, reused=0, skipped=0, failed=0）全部 PASS，退出码 0**，runner 报告 `artifacts/release-0.21.0/verification.json`，汇总索引 `artifacts/release-0.21.0/release-summary.json`。
- 20 步包含：`diff-check`、完整 `pipeline-tests`（含验证执行器/缓存/锁文件/桌面构建契约全部单测文件一次执行）、`doctor-test`、`ui-unit`（UI **93 文件 / 690 单测**）、`ui-typecheck`、`lint`（0 error）、`architecture`、`core-boundary-tests`、`core-boundary`、`core-runtime`（含 ADR-010 全部并发与 fail-closed 回归）、正式 `desktop-build`（`zip+nsis+portable` 构建并发布根目录 `release/`）、`doctor` 通过后的 `desktop-refinement`（真实 Electron 三档 DPI）、`smoke`、`ux` full（全场景）、`visual`（**108 张**，未改基线）、`provider`、`resilience`、`tool-liveness`（真实长 Bash 与后台取消）、`redesign`、`desktop-test` 完整回归（`--skip-unit` 仅去掉已由 `pipeline-tests` 跑过的重复单测段，8 段功能/生命周期/portable 阶段全跑）。
- **桌面完整回归结果**：staging server `core=4.2.0 ui=0.21.0`、native 模块正常；生命周期正常退出零残留；win-unpacked 启动 `totalMs=1848`、`connected=true`、中途退出零孤儿进程；chat IPC 与加密搜索 Key 重启持久化通过；包烟测 `app=0.21.0 ui=0.21.0 connected=true`、plugins=11、skills=9、commands=1、mcp=6、workspace 重启持久化通过；ZCode 元数据隔离哨兵库未变；portable 启动 `totalMs=3674`（解压 18467ms，并行高负载下）、便携包烟测与重启持久化通过，被测 portable 与发布文件 SHA-256 完全一致（`1605692f…`）。
- **关于并行任务与 `gitDirty` 的诚实说明**：本机存在另一个并行会话在同一目录编写 Phase 29 对话复杂任务的设计文档（`ADR-017`~`019`、`docs/research/chat-complex-tasks-artifacts-design-2026-12-25.md`、`plans/phase-29-chat-complex-tasks.md` 及对 `docs/adr/README.md`/`plans/roadmap.md`/`progress/status.md` 的文档改动）。这些文档改动发生在 UI 与桌面包构建完成之后，使整个 release 运行耗时在 CPU 争用下拉长到 **2074.9s**，并让报告收尾快照 `dirty` 显示为 `true`。**产品源码、构建脚本、补丁与锁文件目录（`workbench/`、`scripts/`、`references/LOCK.md`）相对产品构建提交 `P` 全程逐字节零改动**；正式包内 `win-unpacked` 与 `.zip` 内的 `resources/ui/version.json` 均实测为 `version=0.21.0`、`gitCommit=4bb669efd3b6878f1ee5f8658d91d3f79d0a85e7`、`gitBranch=main`、`gitDirty=false`、`coreVersion=4.2.0`、`coreCommit=82a618d43999f50b22115cfba5d602ec2c6b9e8b`。Phase 29 文档改动未混入本发布提交与产物。
- 升级阶段另已通过：`merge` 验证 12/12 PASS（398.8s，对照 Phase 27 merge 账本 784.1s 降约 49%）、`core-boundary` 与反证自测、`doctor --deep`（干净工作区 **20 OK / 0 WARN / 0 FAIL**）、`verify-references.sh`、定向 oxlint 0 warning / 0 error。未单独出具独立验收代理报告；真实内核回归由上述自动化 E2E、桌面完整回归与打包产物闭环验收覆盖。

## 桌面发布

- 正式 `0.21.0` ZIP、NSIS、portable 与 win-unpacked 由 `main` 产品构建提交 `4bb669efd3b6878f1ee5f8658d91d3f79d0a85e7` 构建并发布到根目录 `release/`（`workbench/release/`），并已快照归档至 `artifacts/release-0.21.0/snapshot-P/`；GitHub Release 上传文件直接从经哈希校验的该快照读取。
- ZIP（`dcode-0.21.0-win-x64.zip`）：227,029,596 bytes，SHA-256 `8b0b906bf0b2fa749c232b0ac3ec24c3623632f04c2afad1bc7949212cbc30b7`。
- NSIS（`dcode-0.21.0-win-x64.exe`）：177,595,476 bytes，SHA-256 `5dcbefc300482dd82ca371ce240538187105cc6f366076e8e83623f7301725cb`。
- Portable（`dcode-0.21.0-portable.exe`）：228,114,790 bytes，SHA-256 `1605692ffbd40f090aaf5bee0b35b88b571aa0dddd3ba01447807404a596c7bb`。
- 旧 `0.20.0` 正式产物（含 README、manifest、win-unpacked）已完整移动备份到 `artifacts/release-0.21.0/preflight-0.20.0/`（未删除）。

## 仓库发布

- annotated tag `phase-28-done` / `v0.21.0` 指向产品构建提交 `4bb669efd3b6878f1ee5f8658d91d3f79d0a85e7`；tag、发布收尾提交与正式安装包通过 GitHub API / `gh` 发布（本地代理上游对 `github.com` git-HTTP 报 502，`api.github.com` 与 `uploads.github.com` 均正常，tag 与 commit 均经精确 SHA 校验）。
- GitHub Release：`https://github.com/cp990207/dcode/releases/tag/v0.21.0`（包含 ZIP、NSIS、portable 三个正式安装包）。

## 已知限制与计费说明

- 仅 Windows x64 验证；桌面包未签名，无自动更新。
- 「工作」模式仍为占位，未接入实际业务。
- 网页搜索沿用 Phase 27 的 Search API 计费规则（DeepSeek/智谱 Search API 按成功调用计费）；日常打包验证的预算顺延套件需在 `merge`/`release` 或取消预算后补齐。
