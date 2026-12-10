# 桌面能力资产与根目录产物布局（2026-12-09）

## 问题

1. dcode 桌面端“能力”页的 MCP、Skills、Commands 均为空。
2. Windows 产物埋在 `workbench/.work/zcode/apps/dcode-desktop/release/`，日常启动和分发需要进入很深目录。

## 已确认根因

- UI 的 `loadMcpServers()`、`loadSkills()`、`loadCommands()` 都走真实 RPC 服务，空数组不是前端门控或渲染错误（`workbench/apps/dcode-ui/src/zcode/connection.ts:635-658`）。
- 2026-12-09 的真实 Agent 日志显示：`enabledPluginCount=0`、`pluginCount=0`、`skillRootCount=0`、`mcpServerCount=0`，并出现 `Bundled skill pack unavailable`。
- dcode 的 `pluginStorageRoot` 位于 `%APPDATA%/dcode/zcode-data/.zcode/cli/plugins`。这是 ADR-006 的有意隔离结果；真实 `~/.zcode/cli/plugins/cache` 中的官方插件不会自动进入 dcode。
- 上游桌面打包脚本 `packages/desktop/scripts/prepare-agent-node-bundle.mjs` 会把官方插件 stage 到 `bundled-agents/<platform>/glm/packages/*-plugin`，把内置技能包 stage 到 `packages/bundled-skills`，供 filesystem seed 使用。
- dcode 当前构建只生成 `zcode.cjs`，staging 也只复制这一个文件（`scripts/build-desktop.sh:36-48`、`scripts/stage-desktop-resources.mjs:384-387`），因此官方插件与内置技能包没有进入桌面包。

## 次要 RPC 缺陷

dcode `loadMcpServers()` 调 `listWorkspaceMcpServerStatuses` 时没有传 `mcpServers`。上游设置页会先读取用户目录配置，再显式下发给 Agent，否则 `.agents/mcp.json` fallback 可能出现“设置页有、能力页无”的分裂。本机没有该配置，因此不是本次全空的根因，但一并修复：读取目录配置、按启用状态与 workspace 优先级去重，再传给状态接口。

## 决策

1. 复用上游 `prepare-agent-node-bundle.mjs` 构建并 stage 官方 Agent 运行时资产，不修改 ZCode 核心。
2. dcode staging 将完整 `glm` 运行时目录放到 `server/`，确保 `zcode.cjs` 与 `packages/*-plugin`、`packages/bundled-skills` 同级。
3. 继续保持 ADR-006 的元数据隔离：不链接、不复制真实 `~/.zcode` 的数据库、Provider、凭据或插件用户数据。
4. 构建完成后把最终产物发布到仓库根目录 `release/`，内部 `apps/dcode-desktop/release/` 继续作为构建工作目录。
5. 发布清单记录版本、目标、文件大小与 SHA-256，便于确认产物身份。

## 构建环境注意

- Git Bash 的 MSYS `tar` 无法可靠读取 Node 传入的 `D:/...` npm 缓存路径；`build-desktop.sh` 在调用上游 staging 前优先加入 Windows System32，使用 Windows `tar`。
- 本机 Windows Credential Manager 在无界面/测试场景下可能返回错误码 8；桌面测试统一注入隔离的 `ZCODE_CREDENTIAL_SECRET`，不接触真实凭据库。

## 验收

- staging 断言必须包含官方插件 manifest、node-repl runtime 与 bundled skills 必需文件。
- 打包烟测除连接成功外，还从真实 Agent 日志断言 `enabledPluginCount > 0`、`skillRootCount > 0`、`commandRootCount > 0`、`mcpServerCount > 0`，且不存在 `Bundled skill pack unavailable`。
- 根目录 `release/` 包含 portable exe，并在存在 win-unpacked 时包含 `win-unpacked/dcode.exe`。
- 发布脚本单测验证复制、缺失产物失败与 SHA-256 清单。
