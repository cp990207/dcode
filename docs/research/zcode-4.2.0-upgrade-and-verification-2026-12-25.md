# ZCode 4.2.0 内核升级与打包验证耗时审计（2026-12-25）

## 1. 背景与版本事实

- 用户要求把 dcode 运行内核从 4.0.0 升到最新 ZCode，清理多余分支，并把每次修改后的打包验证控制在约 5 分钟。
- 上游 `zai-org/ZCode@main` 经 GitHub API 实时核对，HEAD 为 `82a618d43999f50b22115cfba5d602ec2c6b9e8b`（`version=4.2.0`）。
- `references/zcode` 磁盘快照已是 `82a618d4`，`.dcode-manifest.sha256` 全量校验通过（exit 0）；无需重新下载大 tarball。
- `chore/reference-snapshots-4.2.0`（`7f25c7f`）封存了新版 `references/LOCK.md`、runbook 与 status 记录，已合入 `chore/upgrade-zcode-4.2.0`。
- 本地/远端原仅有 `main` 与该参考分支；无 worktree 挂载其他分支；工作区起始干净。分支清理只需在本次升级合并后安全删除已合并分支（`git branch -d`），并约定远端分支清理边界。

## 2. 上游 4.0.0 → 4.2.0 兼容审计

### 2.1 集成面变化

dcode UI/桌面直接依赖 `@zcode/client`、`@zcode/services`、`@zcode/shared`（含 `zcode-protocol-v4`）：

- `packages/server/src` 仅 3 个文件变化（remote backend、ssh backend、sourceServerProbe），核心 HTTP/V4 入口结构未变。
- `packages/client/src` 仅 3 个文件变化（globals、messageport、remoteServiceAccess）。
- `packages/rpc/src` 0 变化。
- `packages/shared/src` 52 项、`packages/services/src` 69 项变化（worktree、feedback、subagent、credential-security 等），需以完整 `tsc`、UI 单测、smoke、Provider、chat/UX、桌面回归实测确认协议兼容。

### 2.2 ADR-010（只读 Bash 动态并发）

- 现有 `.patch` 在干净 4.2.0 源码上 `git apply --check` **全部通过**（仅正常行号偏移，无上下文 fuzz 失败）。
- Bash 静态 `metadata.concurrentSafe` 仍为 `false`，补丁只增加动态 `ToolRuntimePermissionCapability.concurrentSafe`，因此上游流式提前执行 `streaming-tool-coordinator.ts` 的 `shouldExecuteToolDuringStream`（要求静态 `metadata.readOnly && metadata.concurrentSafe`）不会提前并行 Bash，无绕过审批/Hook 的新通道。
- 发现测试筛选漏洞：`test-safe-tool-concurrency.sh` 的 `-t` 正则漏掉补丁新增测试 `falls back to serial Bash scheduling when permission rules cannot be loaded`（fail-closed 关键用例）。需补入正则并用 `vitest` 实测确认 13 条调度并发用例 + hook 用例全部命中。

### 2.3 ADR-011（插件 runtime 与 staging 复用）

- 现有补丁可干净应用到 4.2.0 `packages/desktop/scripts/prepare-agent-node-bundle.mjs`。
- 4.2.0 核对结果：`requiredDevPluginRuntimeBuilds` 仍为 9 个包，与 `officialPluginPackages` 中 `requiresRuntime=true` 的 9 个包**集合完全一致**（无缺失、无多余）；非 Turbo、非 bootstrap、非 PREBUILT 默认路径仍无条件构建这 9 个并 `verifyRequiredDevPluginRuntimeArtifacts()` 后 staging。
- **新边界**：4.2.0 `build-desktop-agent-cli.mjs` 新增 `ZCODE_DESKTOP_AGENT_PREBUILT === "1"` 分支——只校验入口并 staging，**不执行插件构建**。原补丁未排除该分支，会导致 prepare 跳过构建、仅凭入口文件存在放行陈旧产物。处理：补丁的 `pluginRuntimesBuiltByCli` 增加 `process.env.ZCODE_DESKTOP_AGENT_PREBUILT !== "1"`，并补契约测试。
- `build-desktop-agent-cli.mjs` 四条路径（bootstrap、PREBUILT、非 Turbo、Turbo）仍都会调用 `stageDevAgentBundle()`（宿主平台 staging），同平台 `stageBundle()` 复用前提仍成立。

### 2.4 跨版本 lockfile 陷阱

`rehearse-upgrade.sh` 原逻辑：参考 `pnpm-lock.yaml` 没有 dcode importer 时，直接复制**当前工作副本**的 `pnpm-lock.yaml`。跨版本（4.0 → 4.2）时这会把旧版本依赖锁强塞给新源码，造成依赖错配或 frozen install 失败。

方案：在 `workbench/lockfile/` 提交与参考锁文件绑定的 dcode 工作区 `pnpm-lock.yaml` 与 `manifest.json`（记录 `referenceLockSha256`、dcode package.json 组合哈希、lockfile 哈希、coreCommit）。只有 `referenceLockSha256` 与当前 `references/zcode/pnpm-lock.yaml` 一致且 dcode package 声明未变时才离线复用；否则以**当前参考锁文件为底**执行 `pnpm install --lockfile-only` 合并 dcode importers，绝不复制旧版本工作副本锁文件作为跨版本基底。工作副本 `pnpm-lock.yaml` 相对参考 diff 当前约 423 行，低于边界脚本 800 行上限。

## 3. 验证与打包耗时实测瓶颈

来自 `artifacts/release-0.20.0/verification-final.json` 与 `artifacts/verification/latest.json`（真实墙钟）：

| 项目 | 实测耗时 | 问题 |
| --- | ---: | --- |
| release `desktop-build`（默认 zip+nsis+portable + 根目录发布） | 381s | 仅压缩与复制就占 6 分多钟 |
| release `desktop-test` full（8 段，含 portable 多次启动） | 293s | 发布才需要 full |
| release `ux` full | 111s | 计划器却按 50s 估算 |
| release `core-runtime` / `core-boundary` / `visual` | 41s / 14s / 79s | 计划器估算偏低 |
| merge `desktop-build`（最近账本） | 324s（步骤）/ 324s 总构建 | **计划器漏传 `dir` 参数**，`DCODE_SKIP_PUBLISH=1` 只跳过根目录复制，仍压缩了 zip+nsis+portable，随后却只跑 `test-desktop.sh --fast`（只测 win-unpacked） |
| merge `test-desktop.sh --fast` 与 `pipeline-tests` | 28s + 77s 内重复约 20s | 同一批 node 契约测试跑了两遍 |
| `verify.mjs` 步间快照 | docs 单步 `git diff --check` 整轮 5–8s | 每步前后各跑一次 `collectRepositorySnapshot`：`computeRuntimeFingerprint` 每次全量读取哈希近万文件（单次 ~4s）；且哈希范围含无关的上游 `packages/desktop/test`（2813 文件）、`packages/ui`（2230 文件）、`packages/web`（1147 文件）等 |
| 缓存 token 缺陷 | `visitRuntimeToken` 只统计代码扩展名 | `.md` Skill、插件配置等非代码扩展改动不会改变 token，可能复用旧指纹造成假命中 |
| 缓存策略 | `isReleaseCritical` 按 `/build\|desktop\|.../` 一刀切 | 本地无压缩 `dir` 构建与 `--fast` 测试也永不复用；且无产物完整性检查 |
| 测试文件改动 | `classify` 把 `src/**/*.test.ts(x)` 也当运行时代码 | 只改单测也会触发 `desktop-build`、smoke、UX、provider 等 |

## 4. 精简原则（见 ADR-016）

1. 日常打包验证统一入口 `package`（`desktop` 同义）：默认 300s 预算；必做项为静态快检、一次 `build-desktop.sh dir`（`DCODE_SKIP_PUBLISH=1`）、`test-desktop.sh --fast --skip-unit`；其余 E2E 按改动面优先级在预算内装入，装不下的明确列入 `deferred`（打印并写入报告），绝不静默跳过或伪造执行。
2. 合并门禁 `merge` 同样修复为 `dir` 构建 + `--skip-unit` + 单次并集 `pipeline-tests`，不强行砍高风险套件。
3. 正式发布 `release` 保留完整 zip/nsis/portable 与 full 桌面回归，不受 300s 预算限制；消除重复单测与步间指纹浪费。
4. 指纹缓存按真实运行时闭包 + 全部插件/内置技能源码目录计算，token 覆盖全部非排除文件属性，单文件哈希按 `(size, mtimeMs, ctimeMs, mode)` 记忆；本地 `dir`/`build-ui`/`--fast` 缓存复用必须同时校验声明产物仍存在且大小/mtime 未变。压缩包与根目录发布默认仍 fresh。

## 5. 实施结果与 4.2.0 实测数据（2026-12-25）

- 候选目录 `workbench/.work/upgrade-20261225T030135Z/candidate` 首次 `--online` 演练 8 步全过（安装冷链接 255s，server 2.9s，cli 含 tsc 73.6s，UI build 16.8s，UI 单测 12.2s，smoke 31.8s），随后原子换名为 `workbench/.work/zcode`，旧 4.0.0 保留于 `workbench/.work/zcode.prev-20261225T031243Z`。
- 切换过程中发现并修复两处真实坑：参考复制排除 `build` 误删 `packages/desktop/build` 静态资产（补齐后边界全过，脚本已改 `copy_ref_tree`）；目录搬迁后 pnpm 非 TTY purge 保护（`workspace-install.mjs` 加 `CI=1`）。安装 stamp 实测 miss→install 25.2s、hit 0.13s。
- 典型 UI 改动 `package --fresh`（8 步、0 复用）实测明细：diff-check 0.1s、ui-unit 11.7s、lint 2.9s、architecture 14.8s、desktop-build(dir) 90.4s、desktop-test(fast skip-unit) 103.0s、smoke 32.7s、ux(composer-model) 23.8s，**总墙钟 291.3s，全部通过，预算 300s 内**。证据 `artifacts/upgrade/20261225T024323Z/package-typical-ui-fresh.json`。
- 本分支 `merge`（12 步、0 复用，含全量 10 文件 pipeline-tests 30.7s、core-runtime 39.3s、核心边界与自测、doctor-test、desktop-build 85.3s、smoke 32.7s、UX workspace+panels 51.7s、desktop-test 104.1s）总墙钟 **398.8s 全 PASS**。证据 `artifacts/upgrade/20261225T024323Z/merge-verification.json`。
- 内核升级专项补充全部通过：`verify-references.sh`、`e2e-visual.sh`（108 张，未改基线）、`e2e-provider.sh`、`e2e-resilience.sh`、`e2e-tool-liveness.sh`（检验 ADR-010 自动后台禁用与 4.2.0 后台生命周期兼容）、`e2e-ux.sh --scenario chat,redesign`。明细见 `artifacts/upgrade/20261225T024323Z/extra-suites.tsv`。
- 证据复用安全说明：`verify.mjs` 的 `inputFingerprint` 覆盖整个工作区源码 diff 与运行时指纹，任一跟踪/未跟踪源码变化都会使缓存保守失效（例如只改文档也会让所有步骤重跑）；只有完全同输入、同命令、同环境时非 release-critical 步骤才复用，构建类步骤还须产物哨兵未变。这是保守设计，不做跨文件模糊复用。

