# 官方插件运行时与 Agent staging 双构建调研（2026-12-22）

## 结论

`build-desktop.sh` 对 `prepare-agent-node-bundle.mjs` 的调用只有一次；重复发生在其内部两次构建步骤之间：

```text
build-desktop.sh
  -> prepare-agent-node-bundle.mjs
       -> buildCliBundle()
            -> scripts/build-desktop-agent-cli.mjs
                 -> defaultBuildFilters：构建 9 个 required plugin runtimes
                 -> verifyRequiredDevPluginRuntimeArtifacts()
                 -> build:desktop-agent
                 -> stageDevAgentBundle()（当前宿主平台）
       -> buildOfficialPluginRuntimes()：默认路径再构建同一批 9 个
       -> stageBundle()：同平台删除并重新 staging
```

决策与回滚见 [ADR-011](../adr/ADR-011-official-plugin-runtime-build-reuse.md)。

## 审计证据

### 插件 runtime

- `scripts/build-desktop-agent-cli.mjs:61-87` 定义 `requiredDevPluginRuntimeBuilds`：android、ios、node-repl-host、browser-use、documents、pdf、presentations、spreadsheets、zcode-site，共 9 个。
- 同文件 `:88-91` 把 9 个包展开进 `defaultBuildFilters`；`:162-178` 在默认非 Turbo 路径逐包执行 `pnpm --filter <package> build`，随后验证 required MCP/runtime 文件，再构建 CLI。
- `packages/desktop/scripts/prepare-agent-node-bundle.mjs:380-400` 的 `buildOfficialPluginRuntimes()` 又对每个 `requiresRuntime` 插件执行 build。默认桌面入口使用该路径，因此确认双构建。
- bootstrap 分支 `:384-387` 使用 `buildOfficialPluginRuntimeForBootstrap()`；Turbo/普通 pnpm 分支使用 `pnpm --dir apps/zcode-cli --filter <package> build`。bootstrap、Turbo 与跨平台目标都必须保留。
- prepare 的 `requiredRuntimePaths` 比 CLI 的 required artifact 清单更严格，例如 office viewer 还需要 `dist/ui/assets.json` 与 `dist/ui/panel.html`，zcode-site 还需要 `dist/ui/panel.html`。因此复用后仍必须执行 prepare 的完整断言。

### Agent bundle staging

- CLI 的 bootstrap、默认与 Turbo 三条成功路径都调用 `stageDevAgentBundle()`（`:155-202`）。
- `stage-agent-bundle.mjs:54-69` 会删除目标 `glm` 目录、复制 `zcode.cjs` 并写 `.node-bundle-meta.json`。
- prepare 的 `stageBundle()`（`:434-438`）对同平台目标重复相同动作；`ZCODE_TARGET_OS` / `ZCODE_TARGET_ARCH` 指向其他平台时，目标目录不同，必须保留第二次 staging。

## 安全行为矩阵

| 场景 | 插件 runtime | Agent staging | 理由 |
| --- | --- | --- | --- |
| 默认非 Turbo、源码变化 | CLI 重建 9 个；prepare 只断言 | 同平台且 bundle/meta 存在时复用 | CLI 每次成功都真实构建并 staging，不按 dist 存在跳过 |
| 默认非 Turbo、clean build | 同上 | 同上 | CLI 从空 dist 构建并 staging；缺文件由断言或重新 staging 捕获 |
| 默认非 Turbo、产物缺失 | prepare 断言失败，不隐式再建 | 同平台 bundle/meta 缺失时重新 staging | 避免不完整资产进入桌面包 |
| bootstrap | 保留 bootstrap 专用重建与断言 | 同平台可复用；跨平台仍 staging | CLI bootstrap 也 staging，但插件 runtime 并未由默认清单构建 |
| Turbo | 保留 prepare 的插件 build 与断言 | 同平台可复用；跨平台仍 staging | Turbo 图未显式保证全部 required plugin runtimes |
| 跨平台目标 | 保留 prepare 的插件 build 与断言 | 必须 staging 到目标平台目录 | 不假设宿主构建的插件资产可用于跨平台目标 |

## 补丁与测试设计

- 不新增环境变量；复用上游已有的 `ZCODE_BOOTSTRAP_WITH_REMOTE` 与 `ZCODE_DESKTOP_AGENT_BUILD_MODE` 语义。
- 版本化补丁只修改 prepare 脚本；CLI 的构建清单与顺序保持上游实现。
- 契约测试动态执行 prepare 中的 `buildOfficialPluginRuntimes()` 与 `stageBundle()`，注入命令/文件系统边界，验证默认同平台复用及 bootstrap/Turbo/跨平台/缺产物反例。
- 核心边界新增“补丁只放行精确文件、同目录兄弟文件仍被拒绝”的反证。
- 补丁应用脚本继续幂等；失败提示不再硬编码 ADR-010。

## 剩余风险

- 上游若改变 CLI 成功路径不再 staging，或改变默认滤镜语义，本补丁必须重新审计；精确哈希会在升级时显式失败。
- 集成冷构建实测：Server/CLI/插件运行时从 143s 降至 119s，总 `dir` 构建从 203s 降至 184s；日志确认 9 个插件只构建一轮、同平台 Agent staging 只执行一次。
- 办公插件的四个包都调用共享 `office-runtime/scripts/build.mjs`，本任务只消除 prepare 对 CLI 的第二轮调用，不改变 office-runtime 内部构建成本。
