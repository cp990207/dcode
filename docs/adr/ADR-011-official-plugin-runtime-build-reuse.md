# ADR-011：复用 CLI 已构建的官方插件运行时与同平台 Agent staging

- **状态**：接受（2026-12-22）
- **日期**：2026-12-22
- **决策者**：caope
- **前置决策**：[ADR-001](ADR-001-integration-architecture.md)、[ADR-007](ADR-007-desktop-bundled-capability-assets.md)、[ADR-010](ADR-010-safe-tool-concurrency.md)

## 背景

`build-desktop.sh` 只调用一次 `packages/desktop/scripts/prepare-agent-node-bundle.mjs`，但该入口先调用 `scripts/build-desktop-agent-cli.mjs`。默认非 Turbo 路径中，CLI 已按 `requiredDevPluginRuntimeBuilds` 构建并验证 9 个官方插件 runtime；随后 prepare 的 `buildOfficialPluginRuntimes()` 又构建同一批 9 个 runtime。

CLI 在三条成功路径中都会调用 `stageDevAgentBundle()`。prepare 对当前宿主平台再次调用 `stageBundle()`，而 `stageAgentBundle()` 会先删除整个 `glm` 目录再复制，因此这也是确定性冗余。跨平台目标不能直接复用宿主 staging。

核心默认只读。本轮需要修改上游构建脚本才能消除真实重复工作，因此以版本化补丁落地，并保留 bootstrap、Turbo、缺产物与跨平台行为。

## 候选方案

| 方案 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- |
| dcode 包装脚本绕过 prepare | 不动核心 | 需要复制上游 staging 逻辑，能力资产容易漂移 | 拒绝 |
| prepare 仅凭 dist 存在就跳过构建 | 改动最小 | 无法区分陈旧产物；源码变化可能打包旧 runtime | 拒绝 |
| 默认同平台非 Turbo 路径复用 CLI 刚构建并验证的 runtime；bootstrap/Turbo/跨平台保留原构建 | 不新增环境变量或缓存；源码变化仍由 CLI 重建；缺产物 fail closed | 依赖 CLI 与 prepare 的现有调用契约，升级需复核补丁上下文 | **采用** |
| 同平台复用 CLI staging；跨平台或缺产物重新 staging | 消除重复删除/复制，保留跨平台与恢复能力 | 需验证 staged bundle 与 meta 均存在 | **采用** |

## 决策

1. **插件 runtime 单一所有者**：仅当 `ZCODE_BOOTSTRAP_WITH_REMOTE !== "1"`、`ZCODE_DESKTOP_AGENT_BUILD_MODE !== "turbo"` 且目标 `platformKey` 等于 `${process.platform}-${process.arch}` 时，prepare 认定 `buildCliBundle()` 已通过 CLI 默认清单构建并验证官方插件 runtime。prepare 对每个 `requiresRuntime` 插件只执行 `assertOfficialPluginRuntime()`，不再调用第二次 build。
2. **保守分支不变**：bootstrap 继续走 `buildOfficialPluginRuntimeForBootstrap()`；Turbo 与跨平台目标继续走 `pnpm --filter <plugin> build`。这些分支都保留完整产物断言。
3. **缺产物 fail closed**：默认复用路径发现任何 `requiredRuntimePaths` 缺失时立即失败，不隐式启动第二轮构建，也不 staging 不完整资产。
4. **源码变化安全**：CLI 默认路径仍无条件执行 `defaultBuildFilters`（包含 9 个 required plugin runtimes），再执行 `verifyRequiredDevPluginRuntimeArtifacts()` 与 `build:desktop-agent`；本决策不引入按 dist 存在跳过的缓存。
5. **同平台 staging 单一所有者**：prepare 的目标 `platformKey` 等于 `${process.platform}-${process.arch}`，且目标目录同时存在 `zcode.cjs` 与 `.node-bundle-meta.json` 时，复用 CLI 刚完成的 staging。跨平台目标或任一文件缺失时，仍调用 `stageAgentBundle({ repoRoot, platformKey })`。
6. **可审计应用**：修改以 `workbench/patches/zcode-official-plugin-runtime-build.patch` 应用；`core-patches.sha256` 记录补丁后文件精确哈希；核心边界继续只放行精确哈希文件。

## 范围

### 修改

- `packages/desktop/scripts/prepare-agent-node-bundle.mjs`：默认同平台插件 runtime 复用与同平台 staging 复用。
- `workbench/patches/`：版本化补丁、补丁后哈希清单与索引。
- `workbench/scripts/apply-core-patches.sh`：补丁失败提示改为指向对应 ADR，不绑定单一 ADR 编号。
- `scripts/test-desktop-build-contract.test.mjs`：构建入口调用次数、默认同平台复用、bootstrap/Turbo/跨平台保留、缺产物 fail closed、同平台/跨平台/缺 staging 产物契约。
- `scripts/test-core-boundary.sh`：精确文件白名单反证。

### 不修改

- `references/` 参考快照。
- CLI 的插件清单、插件 build script、bootstrap/Turbo 构建顺序。
- V4 schema、Server API、桌面生命周期、UI。
- 产品版本与发布流程。

## 后果

### 正面

- 默认桌面构建不再重复构建 9 个官方插件 runtime。
- 同平台桌面构建不再删除并重新复制刚 staged 的 Agent bundle。
- 源码变化仍触发 CLI 重建；bootstrap、Turbo、跨平台和缺产物保持保守行为。

### 负面/限制

- 补丁依赖上游 CLI 每次成功都 staging 当前平台 bundle；升级参考版本时必须重新审计该契约与补丁哈希。
- 缺产物时默认路径直接失败，需要修复上游 build 或清理后重建，而不是在 prepare 中偷偷再建一次。
- 集成冷构建实测 Server/CLI/插件运行时 143s → 119s，总 `dir` 构建 203s → 184s；打包压缩仍是主要剩余成本。

## 回滚

1. 移除 `zcode-official-plugin-runtime-build.patch` 及其哈希条目。
2. 重建工作副本或反向应用补丁，恢复 prepare 原有构建与 staging 行为。
3. 重新构建 Server/Agent 与桌面包。

无数据迁移、会话格式或协议变化。

## 验证

- `build-desktop.sh` 对 prepare 只有一次可执行调用，且不直接调用 CLI 构建脚本。
- 默认 prepare 对插件 build 调用为 0，但每个 runtime 仍执行产物断言。
- bootstrap、Turbo 与跨平台目标的插件构建调用保持不变。
- 默认插件缺产物、同平台 staged bundle/meta 缺失均 fail closed 或重新 staging。
- 跨平台目标仍调用 `stageAgentBundle()`。
- 补丁应用幂等、哈希清单精确匹配、核心边界自测与反证通过。
- 相关桌面构建契约测试与核心边界命令通过。

失败信号：默认路径再次出现 9 次插件 build；缺产物仍继续 staging；bootstrap/Turbo 被错误跳过；跨平台目标未生成目标 bundle；未应用补丁却通过核心边界。

## 4.2.0 复核补充（2026-12-25，ADR-015）

- 4.2.0 `build-desktop-agent-cli.mjs` 新增 `ZCODE_DESKTOP_AGENT_PREBUILT === "1"` 分支：只校验入口产物与 staging，**不构建插件 runtime**。若 prepare 在该模式下仍假定 CLI 已构建插件并跳过构建，可能把陈旧/缺失的完整 runtime 带进安装包。
- 补丁调整：`pluginRuntimesBuiltByCli` 增加 `process.env.ZCODE_DESKTOP_AGENT_PREBUILT !== "1"`；PREBUILT=1 时 prepare 回到保守的逐插件构建与 `assertOfficialPluginRuntime` 校验路径。四条路径（bootstrap / PREBUILT / 非 Turbo / Turbo）均仍调用 `stageDevAgentBundle()`，同平台 `stageBundle()` 复用前提保持不变。
- 复核 4.2.0 插件清单：`requiredDevPluginRuntimeBuilds` 与 `officialPluginPackages` 中 `requiresRuntime=true` 的 9 个插件集合完全一致。新增契约测试：`PREBUILT=1` 时 prepare 必须执行构建、两份清单集合必须相等、9 个插件仍全部校验且不重建（默认路径）。
