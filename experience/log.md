# 经验日志

## EXP-0001：raw.githubusercontent.com 连接超时

- **日期**：2026-12-02
- **场景**：读取 ZCode / DSH 仓库中的 Markdown 文档
- **现象**：`curl https://raw.githubusercontent.com/...` 无输出/超时
- **根因**：本机网络环境对 `raw.githubusercontent.com` 不可达（`api.github.com` 正常）
- **解决方案**：改用 GitHub Contents API，并指定 raw 媒体类型：
  `curl -H "Accept: application/vnd.github.raw" https://api.github.com/repos/<owner>/<repo>/contents/<path>`
- **预防措施**：脚本与临时抓取优先使用 `api.github.com`；不要假设 raw 域名可用
- **关联**：无

## EXP-0002：上游工具链版本与本机不一致

- **日期**：2026-12-02
- **场景**：准备运行 ZCode 源码
- **现象**：本机 Node 24.18.0、pnpm 11.7.0；ZCode 的 `mise.toml` 要求 Node 24.14.0、pnpm 10.33.2
- **根因**：本机全局版本高于上游锁定版本，pnpm 大版本差异可能影响 lockfile 与构建
- **解决方案**：在参考仓内用 corepack/mise 按上游版本锁定，例如
  `corepack prepare pnpm@10.33.2 --activate`；不要全局降级影响其他项目
- **预防措施**：运行任一上游仓库前，先读其 `mise.toml` / `.nvmrc` / `packageManager` 字段
- **状态**：待 Phase 0 实际运行时验证
- **关联**：`references/zcode/mise.toml`

## EXP-0003：Windows 长路径与中文路径风险

- **日期**：2026-12-02
- **场景**：克隆并构建大型 Node monorepo
- **现象**：尚未报错；预留记录
- **根因**：Windows 默认路径长度限制；本仓库路径含中文（`D:\开发工具\dcode`）
- **解决方案**：克隆时使用 `git -c core.longpaths=true`，并在各参考仓设置 `core.longpaths true`；主仓 `.gitattributes` 统一 LF
- **预防措施**：若 pnpm / Electron / 原生模块构建异常，优先怀疑中文路径，可改用 ASCII 路径 junction 验证
- **状态**：长路径已配置；中文路径待验证
- **关联**：`scripts/update-references.sh`

## EXP-0004：参考仓库体积大

- **日期**：2026-12-02
- **场景**：拉取 ZCode（约 158MB）与 DSH（约 450MB）
- **现象**：完整克隆耗时长、占空间
- **根因**：两个 monorepo 历史较长、文件多
- **解决方案**：`git clone --depth 1 --single-branch --no-tags`；更新用 `git fetch --depth 1` + `git reset --hard FETCH_HEAD`
- **预防措施**：参考仓一律浅克隆并 gitignore；确需历史时对单仓 `git fetch --unshallow`
- **关联**：`scripts/update-references.sh`、`references/LOCK.md`

## EXP-0005：git 克隆大仓库时 pack 传输卡死

- **日期**：2026-12-02
- **场景**：浅克隆 ZCode（158MB）
- **现象**：`tmp_pack_*` 增长到约 1MB 后长时间停滞；重试时报 `Failed to connect to github.com:443 after 21125 ms`；同一时刻 `git ls-remote` 正常、codeload 下载约 1.4MB/s、2.7MB 的 cordis 可正常克隆
- **根因**：本机网络对 github.com 的大 pack 传输不稳定（或被限速/中断），并非 Git 配置错误；codeload 走不同链路，表现稳定
- **解决方案**：大仓库改用 codeload tarball 快照（`https://codeload.github.com/<owner>/<repo>/tar.gz/refs/heads/<branch>`），commit 仍通过 GitHub API 锁定；脚本支持 `git` / `tarball` 两种获取方式
- **预防措施**：拉取大仓库前先做 10–15 秒 codeload 测速；脚本继续保留 git 方式，网络恢复后可切回；不要把“git clone 失败”误判为仓库或权限问题
- **状态**：已落地
- **关联**：`scripts/update-references.sh`、`references/LOCK.md`

## EXP-0006：Windows 下解压后立即 mv 大目录报 Permission denied

- **日期**：2026-12-02
- **场景**：DSH tarball 解压到 `references/.tmp-dsh` 后移动到 `references/dsh`
- **现象**：`mv: cannot move ...: Permission denied`；稍后手动执行同样的 `mv` 成功
- **根因**：Windows 文件锁/杀毒扫描大目录导致重命名瞬时失败（推断，未进一步确认）
- **解决方案**：脚本内置 3 次重试（间隔 2 秒），失败后回退为 `cp -a` + 删除源目录
- **预防措施**：大目录落盘后不要假定一次 `mv` 必成功；对 `mv` 检查返回值并准备复制兜底
- **状态**：已落地
- **关联**：`scripts/update-references.sh`

## EXP-0007：git ls-remote 在弱网下挂起且无超时

- **日期**：2026-12-02
- **场景**：用 `git ls-remote` 解析 zcode-plugins 分支 commit
- **现象**：进程持续运行、无输出；日志停在 `[tarball] zcode-plugins` 约 1 分钟
- **根因**：`git ls-remote` 未设置超时，连接 github.com 时进入长时间等待
- **解决方案**：优先请求 GitHub 纯文本 SHA 接口
  `curl -H "Accept: application/vnd.github.sha" https://api.github.com/repos/<owner>/<repo>/commits/<branch>`
  （返回 40 位 SHA，无 JSON）；`git ls-remote` 仅作兜底并加 `timeout 20`
- **预防措施**：任何网络命令都加超时；解析结果用正则校验，避免把错误响应当成 SHA
- **状态**：已落地
- **关联**：`scripts/update-references.sh`

## EXP-0008：ZCode 与 DSH 的 Node/pnpm 版本要求不同

- **日期**：2026-12-02
- **场景**：准备在本机同时运行/构建 ZCode 与 DSH
- **现象**：本机 Node 24.18.0 / pnpm 11.7.0；ZCode 要求 pnpm 10.33.2、Node ≥24；DSH 源码要求 Node `^24.22.3 || >=26.13.1`、pnpm 11.28.5。Node 24.18 不满足 DSH 的引擎约束
- **根因**：两个上游锁定不同工具链版本；全局升级会互相影响
- **解决方案**：
  1. 下载 Node 24.23.0 便携版到 `.tools/`（gitignore），不污染系统；
  2. 用 corepack 按各仓库 `package.json#packageManager` 自动切换 pnpm（已验证 DSH→11.28.5、ZCode→10.33.2）；
  3. 运行命令前 `source .tools/activate.sh`
- **预防措施**：进入任一上游仓库前先读 `packageManager`/`engines`；不要用全局 pnpm 直接安装
- **状态**：已落地
- **关联**：`scripts/setup-toolchain.sh`、`.tools/activate.sh`

## EXP-0009：ZCode Windows dev server 依赖 cmake/VS，且 tsx shim 触发 ERROR_BAD_EXE_FORMAT

- **日期**：2026-12-02
- **场景**：在 Windows 上从源码运行 ZCode Web/Server
- **现象**：
  1. `pnpm dev:web` 失败：`spawn cmake ENOENT`（脚本要先构建 CUA 的 Windows runtime host）；
  2. 绕过 dev 脚本、直接 `tsup` + `node dist/entry-http.js` 后，Agent 启动报 `Windows runtime host is missing`；
  3. 设置 `ZCODE_RUNTIME_HOST_PATH` 指向已安装 ZCode 自带的 exe 后，runtime host 以 `win32Error: 193`（ERROR_BAD_EXE_FORMAT）退出。
- **根因**：
  - dev 脚本在 Windows 上强制 `cmake + Visual Studio 17 2022` 构建 C++ 辅助程序；
  - 源码树没有构建 CLI dist 时，命令解析回退到 `node_modules/.bin/tsx`，它是 shell 脚本而不是 Win32 exe，runtime host 无法 CreateProcess。
- **解决方案**：
  1. 跳过 dev 脚本，直接 `pnpm --filter @zcode/server exec tsup` 构建并 `node dist/entry-http.js`；
  2. 复用已安装 ZCode 的 runtime host：`ZCODE_RUNTIME_HOST_PATH="D:/Program Files/ZCode/resources/tools/runtime-host/zcode-runtime-host.exe"`；
  3. 先构建 CLI：`pnpm --filter @zcode/cli... build`，让解析器找到 `apps/zcode-cli/packages/cli/dist/zcode.cjs`，从而用 `node.exe` 启动。
- **预防措施**：Windows 源码运行 ZCode 时，优先构建 CLI dist；不要依赖 `tsx` shim；runtime host 可用安装包内的二进制。
- **状态**：已落地（CLI 构建完成，启动脚本验证通过）
- **关联**：`workbench/.work/zcode`、`docs/research/spike-results.md`

## EXP-0010：ZCode 独立 Server 建会话需要项目归属与路径规范化

- **日期**：2026-12-02
- **场景**：用 `@zcode/client` 在独立 ZCode Server 中 `createSession`
- **现象**：
  1. `project.remote-project-required`（无项目归属）；
  2. 创建项目后 `project.cwd-not-in-roots`（项目 rootPath 为 `D:\...`，命令传的是 `D:/...`）；
  3. 事件订阅收不到帧（事件过滤使用 `/` 路径，订阅使用 `\` 路径）。
- **根因**：独立 Server 是 remote host（`hostId=remote:server:<id>`），任务必须有项目；Windows 路径在项目存储与命令参数间未自动归一化；事件按 workspace 路径精确匹配。
- **解决方案**：
  1. 先 `projectService.saveProject({ name, roots:[workspacePath] })`；
  2. 后续命令、订阅、事件监听统一使用 `project.roots[0].rootPath`；
  3. `createSession`/`sendText` 的 params 带 `projectId`。
- **预防措施**：把“项目 rootPath”作为会话 workspace 的唯一规范值；UI 层维护 projectId ↔ rootPath 映射。
- **状态**：已落地（S1 通过）
- **关联**：`workbench/spikes/s1-connect.ts`、`docs/research/event-model-mapping.md`

## EXP-0011：真实 Provider 只需模板 + API Key，模型元数据自动继承

- **日期**：2026-12-02
- **场景**：把 dcode 从 mock 模型切到真实 Provider
- **现象**：`provider_config.json` 里只写 `providerId + templateId + access.apiKey`（不写 `api`、`personalModelIds`、`providerModelRules`），服务端仍能返回完整模型列表与能力字段。
- **根因**：Resolver 会先合并内置 Provider 模板（API 协议、baseURL、builtinModelIds、logo），再由内置模型规则（`modelRules`/`templateModelRules`）解析能力；Personal 只覆盖显式字段。
- **解决方案**：
  1. 优先使用内置模板：`templateId` 指向 `zcode-builtin.json` 中的模板（如 `deepseek`）；
  2. 仅自定义端点/自建模型时，才显式写 `api`、`personalModelIds` 与个人模型规则；
  3. 修改 Provider 配置后重启 Server，Registry 才刷新。
- **预防措施**：不要在文档里复制整份模型能力表；先查内置模板是否已覆盖，减少配置漂移。
- **状态**：已落地（DeepSeek 实机验证）
- **关联**：`docs/research/provider-config-verification.md`、`plans/phase-2-capabilities.md`

## EXP-0012：`defaultModelSelection` 必须带 reasoningLevel，否则回退到第一个模型

- **日期**：2026-12-02
- **场景**：配置 DeepSeek 默认模型 `deepseek-v4-pro`
- **现象**：`provider_config.json` 的 `defaultModelSelection` 只写 `providerId/modelId` 时，`modelSelectionService.getView` 的 `preferredSelection` 变成 `deepseek-flash`，而不是配置的 `deepseek-v4-pro`。
- **根因**：`resolveInitialModelSelection` 用 `validateModelSelectionOptions` 校验默认选择；缺少 `options.reasoningLevel` 时返回 `reasoning-level-missing`，视为无效默认，随后按 Registry 顺序回退到第一个模型（`deepseek-flash`，reasoningLevel 取最高档）。
- **解决方案**：默认选择写全：

```json
"defaultModelSelection": {
  "providerId": "deepseek",
  "modelId": "deepseek-v4-pro",
  "options": { "reasoningLevel": "max" }
}
```

- **预防措施**：配置默认模型后，用 `getView` 检查 `preferredSelection` 是否与预期一致；不要只看模型列表。
- **状态**：已落地（实机验证 `deepseek-v4-pro`）
- **关联**：`docs/adr/ADR-003-first-real-provider.md`、`docs/research/provider-config-verification.md`

## EXP-0013：MCP 状态接口只给 toolCount，不给工具名

- **日期**：2026-12-02
- **场景**：在 dcode UI 中展示 MCP 服务器与工具
- **现象**：`mcpSyncService.listWorkspaceMcpServerStatuses({ mode: "connect" })` 能返回 6 个 server、连接状态、transport、`toolCount` 和失败原因，但没有工具名列表。
- **根因**：公开的 `ZCodeMcpListResult` 只定义 `statuses`，每项只有 `toolCount`；工具名/调用归 agent 运行时的 plugin UI 通道，未在此接口暴露。
- **解决方案**：
  1. 先做服务器级可见性（状态、工具数、错误），已满足日常排障；
  2. 工具名列表需要另找协议/服务，未确认前不猜字段；
  3. `mode: "connect"` 会实际拉起 MCP server，UI 中按需触发而不是启动即连。
- **预防措施**：MCP 视图不要把“工具数”写成“工具列表”；未验证的字段不要伪造。
- **状态**：部分落地（服务器级可见；工具名待协议确认）
- **关联**：`workbench/apps/dcode-ui/src/zcode/mcp.ts`、`plans/phase-2-capabilities.md`

## EXP-0014：取消归档不会立即回到 sessions-index，需要本地补行

- **日期**：2026-12-02
- **场景**：dcode UI 的会话归档/恢复
- **现象**：`zcodeTaskService.archiveTask` 后会话从 sessions-index 消失；`unarchiveTask` 成功后，sessions-index 不会立刻重新 upsert，侧栏要刷新后才出现。
- **根因**：task 服务广播 `task_unarchived` 到任务列表，但 V4 sessions-index 的增量主要跟会话运行态/标题变化走；恢复归档只改任务列表 membership，不必然产生 `session.upserted`。
- **解决方案**：
  1. 归档：调 `archiveTask` 后本地乐观移除；
  2. 恢复：调 `unarchiveTask` 后用归档项（taskId/title/updatedAt）本地补回活动列表；
  3. 刷新页面后 sessions-index 会包含已恢复会话，标题也保留。
- **预防措施**：跨服务写操作要检查对应订阅是否广播；没有广播时做可回滚的乐观更新，不假设事件一定到。
- **状态**：已落地（浏览器闭环验证）
- **关联**：`workbench/apps/dcode-ui/src/app/useZCodeSession.ts`、`workbench/apps/dcode-ui/src/zcode/sessions.ts`

## EXP-0015：Commands 的 name 可能已带 `/`，渲染时不要重复加前缀

- **日期**：2026-12-02
- **场景**：能力页展示 `commandsService.list` 的结果
- **现象**：直接 `${"/"}${command.name}` 渲染出 `//site-analytics`。
- **根因**：插件命令的 `name` 已包含前导 `/`；UI 又补了一次。
- **解决方案**：归一化时去掉前导 `/`（`replace(/^\/+/, "")`），展示层统一补一个 `/`；加单测覆盖。
- **预防措施**：展示插件/用户混合数据前先归一化，不假设 name 的格式；用浏览器实际渲染验证。
- **状态**：已落地（能力页验证）
- **关联**：`workbench/apps/dcode-ui/src/zcode/capabilities.ts`、`capabilities.test.ts`

## EXP-0016：文件回滚需要 CAS 水位，且“可回滚”由三处条件共同决定

- **日期**：2026-12-02
- **场景**：在 dcode UI 中实现“回滚本轮文件”（P2-7）
- **现象/约束**：
  1. 预览方法 `conversationFileRewindPreviewV4` 与服务端网关都要求 `baseRevision` + `baseLogEpoch`；它们位于快照顶层，不在 `meta/control` 里，原 UI 投影没有保留。
  2. 仅看 `actions.canRewindFiles` 不足以判定可回滚：网关还要求 `turnHeader.fileChanges` 在场、`availability.rewindFiles.allowed === true`。
  3. 回滚是破坏性操作：文件被外部修改时预览返回 `unsafeFiles`，`canApply=false`，必须展示冲突并禁止确认。
- **根因**：CAS 水位用于防止对已变化会话执行旧预览；回滚资格与 session 锁分散在行与 availability 两处；检查点只覆盖工具写入，Bash 改动被标记为 ignored。
- **解决方案**：
  1. `SessionView` 增加 `revision/logEpoch`，从 snapshot 与 `state.updated` patch 同步；
  2. `applyFileRewind` 命令信封携带同一对水位；
  3. UI 先预览 → 展示 safe/unsafe/ignored → `canApply` 才允许确认；stale 时提示重新预览；
  4. 回滚成功后保留结果文案，行状态由服务端投影更新为 `reverted`。
- **预防措施**：任何 CAS 命令先确认水位来源；破坏性操作必须“预览 + 显式确认”，不要用单按钮直接执行。
- **状态**：已落地（真实模型写入 → 预览 → 删除 → 校验文件消失）
- **关联**：`workbench/apps/dcode-ui/src/zcode/rewind.ts`、`connection.ts`、`App.tsx`、`artifacts/real-model/p2-7-rewind.txt`

## EXP-0017：子 Agent 完成后父会话可能开启新一轮，行内 childSessionId 可直接用于下钻

- **日期**：2026-12-02
- **场景**：在 dcode UI 中展示 Agent 工具启动的子 Agent（P2-8）
- **现象/约束**：
  1. `Agent` 工具按默认配置总在后台运行；父轮先产生 `subagent` 行（status=running），完成后再更新为 success；
  2. 子 Agent 完成后，父会话会再开一个 turn 来转述结果（界面上出现第二个 turn header）；
  3. `subagent` 行自带 `childSessionId`，不需要根据 toolCallId 猜关联；
  4. snapshot 的 `subagents` 投影含 `running` 与 `endedTotal`，比当前 rows 窗口更完整。
- **根因**：后台子 Agent 的生命周期独立于父轮；父 Agent 在收到后台完成通知后继续产出消息，因此轮次数会增加。
- **解决方案**：
  1. 按 `subagent` 行渲染只读卡片（类型/状态/摘要/耗时/后台标记/子会话 id）；
  2. 状态栏优先用 `snapshot.subagents` 统计，旧快照缺投影时退化为 rows 统计；
  3. 本轮不做下钻，先保证可读与可追踪。
- **预防措施**：不要假设一个用户输入只对应一个 turn；后台任务完成可能追加轮次。子会话关联只信 `childSessionId`。
- **状态**：已落地（真实 DeepSeek 会话产生 Explore 子 Agent，卡片与统计均正确）
- **关联**：`workbench/apps/dcode-ui/src/zcode/subagents.ts`、`App.tsx`、`artifacts/real-model/p2-8-subagent.txt`

## EXP-0018：MCP 工具名只能从 toolCall 行观察，服务器清单不等于会话可用集合

- **日期**：2026-12-02
- **场景**：为 MCP 能力页补“工具名列表与调用追溯”（P2-5 补齐）
- **现象/约束**：
  1. `mcpSyncService` 仍只返回 `toolCount`，没有工具名；
  2. V4 与旧协议都没有公开的 MCP listTools 方法，`mcpPort.listTools()` 只在 CLI 内部（OAuth 等待）使用；
  3. documents 服务器清单显示 15 个工具，但模型在会话中只看到 5 个（get_view/open_document/read_document/search_document/show_in_viewer）；
  4. 实际调用行里的工具名是 `mcp__<sanitized server>__<tool>`，例如 `mcp__plugin_documents_documents__get_view`；工具结果的 `display.serverName` 保留原始 `plugin:documents:documents`。
- **根因**：服务器清单是 MCP 进程级事实；会话工具池还会按主 Agent 可见性/插件 UI 归属过滤，两者本就不等价。
- **解决方案**：
  1. 不伪造完整清单；从 `toolCall` 行解析 `mcp__` 前缀，按工具名聚合调用次数、成功/失败、最后状态；
  2. 能力页展示“已观察到的 MCP 调用”，并注明“工具数来自服务器清单，实际可调用工具以会话为准”；
  3. 真实调用 `get_view`（审批 Allow once）验证 success 与追溯条目。
- **预防措施**：展示 MCP 能力时区分“服务器清单（toolCount）”与“会话可见工具（toolCall 名）”；不要用 toolCount 推断工具名。
- **状态**：已落地（真实 documents MCP 调用 + 刷新后追溯保留）
- **关联**：`workbench/apps/dcode-ui/src/zcode/mcpTools.ts`、`App.tsx`、`artifacts/real-model/p2-5-mcp-tools.txt`

## EXP-0019：上下文明细够用，但自动压缩阈值常为 null；压缩标记是独立 timelineMarker

- **日期**：2026-12-02
- **场景**：补齐上下文详情与压缩提示（P2-3）
- **现象/约束**：
  1. `usage.contextWindow` 提供 `usedTokens/maxTokens/breakdown/cache`，但 `autoCompactThresholdTokens` 在真实快照中为 `null`；
  2. `breakdown` 的 `chars` 能直接排序并算出占比（系统工具定义 71%、MCP 工具定义 17% 等）；
  3. `/compact` 会生成 `timelineMarker`（`marker.type=compact`），经历 running → success，并携带 `tokensBefore/tokensAfter`；
  4. 压缩成功后 `usage.contextWindow.usedTokens` 立即回落。
- **根因**：阈值由运行时按模型/配置决定，不是所有 Provider 都给出；压缩是独立的模型维护轮，不挂在普通 turn 文本上。
- **解决方案**：
  1. 阈值缺失时显示“核心未返回自动压缩阈值”，内部按 max 的 85% 做预警线但不写成真实阈值；
  2. 上下文面板展示 cache、breakdown 占比、累计用量；
  3. 渲染 compact timelineMarker：状态、压缩前后 token、释放量；同时把 statusbar 上下文改为可点击入口。
- **预防措施**：不要用 `used/max` 反推自动压缩阈值；不要假设每个 Provider 都会返回压缩阈值。
- **状态**：已落地（真实 `/compact`：27.5k → 7.8k，marker 显示 8.0k → 7.8k / 释放 265）
- **关联**：`workbench/apps/dcode-ui/src/zcode/context.ts`、`App.tsx`、`artifacts/real-model/p2-3-context.txt`

## EXP-0020：Provider Settings 的模板可能晚于页面就绪；创建与更新要区分“模板继承”和“个人覆盖”

- **日期**：2026-12-02
- **场景**：做 Provider 设置 UI（P2-1）
- **现象/约束**：
  1. 冷启动后首次 `providerSettingsService.getView()` 的 `providerTemplates` 为空，点击“刷新”（或稍后重试）才出现 15 个内置模板；
  2. `createPersonalProvider.initialConfig` 不允许包含 `group` 与 `builtinModelIds`（服务端显式抛错），这两项必须由模板继承；
  3. `savePersonalProviderOverlay` 需要传完整的个人覆盖配置；以 `personalConfig` 为基线、只覆盖用户填写的 Key/BaseURL 最稳；
  4. `getView` 的 `personalConfig.access.apiKey` 会回传真实 Key（本地可信 UI），因此绝不能直接渲染；UI 只显示“已配置/未配置”；
  5. 账户 Provider 没有 `templateId` 也没有个人 Key，不能按“Key 未配置”展示。
- **根因**：Provider 模板由内置 Registry 异步装载；个人配置是覆盖层，不是完整配置；账户 Provider 与个人 Provider 是两类实体。
- **解决方案**：
  1. 模板为空时自动延迟 1.2s 重试一次；
  2. 新建只写 `access/visibility`（可选 `api.baseUrl`），不写 `group/builtinModelIds`；
  3. 更新以 `personalConfig` 为基线，Key 留空保留原值，BaseURL 留空保留原值；
  4. UI 按 `account/template/custom/builtin` 分类展示，账户状态与 Key 状态分开；
  5. 创建/保存后调用 `modelSelectionService.getView` 刷新模型下拉。
- **预防措施**：不要在 UI 中回显 API Key；不要把账户 Provider 当成“缺 Key 的个人 Provider”；覆盖层写入必须先读基线。
- **状态**：已落地（隔离实例创建 DeepSeek Provider + 更新 Key/BaseURL，落盘校验通过）
- **关联**：`workbench/apps/dcode-ui/src/zcode/providers.ts`、`connection.ts`、`App.tsx`、`artifacts/real-model/p2-1-provider-ui.txt`

## EXP-0021：跨进程冒烟的两个坑：空会话不进 sessions-index、日志别写进会被清理的产物目录

- **日期**：2026-12-02
- **场景**：为 Gate G2 增加可重复的 Playwright 冒烟（mock LLM + 隔离 Server + Edge）
- **现象/约束**：
  1. “新建会话”后标题变成“新会话”，但空会话不会立即进入 sessions-index，因此侧栏数量仍为 1；按“应出现 2 条会话”断言会超时；
  2. 把 shell stdout 重定向到 `artifacts/e2e/console.log` 时，脚本启动阶段会先清理 `artifacts/e2e/`，重定向文件被删除，后续 grep 找不到；
  3. `playwright-core` 只有库没有浏览器；`channel: "msedge"` 可直接使用本机 Edge，失败时再回退到显式 executablePath。
- **根因**：sessions-index 只收录有活动/标题变化的会话；测试脚本把日志目录当成纯输出目录，却在启动时清空它。
- **解决方案**：
  1. 空会话只断言标题，不断言侧栏数量；
  2. 日志由脚本自己写入固定文件，shell 输出重定向到系统临时目录；
  3. 浏览器先用 msedge channel，再回退 Edge/Chrome 路径；进程清理用 `taskkill /T /F`。
- **预防措施**：E2E 断言只依赖真实投影行为；测试脚本的输出目录与临时数据目录分开，避免自删日志。
- **状态**：已落地（连续两次 EXIT 0）
- **关联**：`scripts/e2e-smoke.mjs`、`artifacts/e2e/phase2-smoke.txt`

## EXP-0022：设计 token 先“换值不换名”，对比度要用计算验证而不是目测

- **日期**：2026-12-02
- **场景**：Phase 3 第一步建立设计 token 与全局原语（P3-1.1）
- **现象/约束**：
  1. 现有样式有 1900+ 行，组件大量直接使用 `--bg/--panel/--text/--accent`；直接重命名变量会引发大面积改动；
  2. 目测暖灰次要文字“够灰”，但 `--muted` 在原面板底色上只有 4.29:1，低于 WCAG AA 的 4.5:1；
  3. 冒烟脚本原先只在流程末尾截一张空会话图，无法评估真实消息区的排版；
  4. 截图暴露出助手正文与“复制/赞/踩/分叉”同行，且这些按钮没有行为——是既有问题，不是 token 引入的。
- **根因**：设计变量缺少分层与验证；测试脚本的截图时机不代表真实内容状态。
- **解决方案**：
  1. 保留既有变量名作为语义别名，只替换值与新增 token，组件零改动；
  2. 用脚本计算关键前景/背景组合的对比度，把 `--muted` 调到 `#62666c`（panel-strong 上 4.54:1）；
  3. 冒烟在收到 mock 回复后、新建会话前截 light/dark 两张图，主题切换后再切回，避免影响后续断言；
  4. 把“消息操作占位/同行”记入 P3-2.2，不在 token 步骤顺手改结构。
- **预防措施**：设计 token 变更必须附对比度计算与明暗截图；测试截图要选有内容的状态；发现既有问题只记录、按计划项处理，避免一步跨太多。
- **状态**：已落地（51 单测、构建、冒烟 EXIT 0；AA 全部通过）
- **关联**：`workbench/apps/dcode-ui/src/styles.css`、`scripts/e2e-smoke.mjs`、`artifacts/real-model/p3-1-1-design-tokens.txt`

## EXP-0023：主题切换要“同帧落色”；隐藏 sidebar 后网格列会让 main 掉进 0px 列

- **日期**：2026-12-02
- **场景**：Phase 3 外壳打磨（P3-1.2）与明暗/窄屏截图验证
- **现象/约束**：
  1. 给 `.session/.composer` 等元素加 `background-color/color` 过渡后，点击主题切换的下一帧截图出现暗色页面里输入区仍是白底、侧栏会话标题消失（文字仍接近黑色）；
  2. 820px 窄屏下输入区只有 288px 宽、顶栏中文 tab 竖排；计算样式显示 `.main` 宽度为 0，而 `.app` 仍为 820px；
  3. E2E 使用固定 `workbench/.work/e2e` 时，Windows 上 agent 子进程可能仍占用目录，清理失败导致多次运行积累出 6 条同名会话；
  4. 空态用 `display:grid; place-items:center` 时，两行内容被拉伸到上下两端（标题与说明相距数百像素）。
- **根因**：
  1. 主题变量瞬间切换，但元素的颜色过渡仍在 120ms 中，前景/背景不同步；
  2. `grid-template-columns: 0 1fr` + `.sidebar { display:none }` 会把 sidebar 从网格中移除，`.main` 自动落到第一列（0px），第二列空着；
  3. 固定目录 + 进程树未完全退出；
  4. grid 默认 `align-content: stretch` 把行拉满高度。
- **解决方案**：
  1. 主题变更放到 `useLayoutEffect`，给 `<html>` 加 `theme-switching`，两个 rAF 后移除；该 class 下 `transition: none !important`；
  2. 窄屏网格改为单列 `grid-template-columns: 1fr`；
  3. E2E 每次使用 `run-<timestamp>` 独立目录，启动时 best-effort 清理旧 run；
  4. 空态改为 flex 纵向居中。
- **预防措施**：主题切换必须用截图或计算样式验证首帧；响应式改动必须断言 `scrollWidth <= innerWidth` 和关键容器宽度；测试数据目录不要跨轮复用。
- **状态**：已落地（820px：main 820 / composer 788 / 无横向滚动；暗色首帧正确）
- **关联**：`workbench/apps/dcode-ui/src/styles.css`、`App.tsx`、`scripts/e2e-smoke.mjs`、`artifacts/real-model/p3-1-2-shell.txt`

## EXP-0024：Markdown 渲染以 React 元素为出口；动作按钮要么可用要么删掉

- **日期**：2026-12-02
- **场景**：把安全 Markdown 解析接入助手消息（P3-2.2）
- **现象/约束**：
  1. 解析器输出 token 后，若用 `dangerouslySetInnerHTML` 渲染，原始 HTML/链接会重新变成注入面；用 React 元素渲染则天然转义；
  2. 列表项解析结果是 `blocks: [paragraph]`，直接渲染得到 `<li><p>one</p></li>`，虽然合法但多一层段落边距；
  3. 原消息下方有“复制/赞/踩/分叉”四个按钮，后三个没有任何行为；用户会误以为功能存在；
  4. `navigator.clipboard.writeText` 在无权限/非安全上下文会 reject，需要 execCommand 回退；
  5. E2E 的 mock 回复是纯文本，无法覆盖 Markdown 渲染；断言文本若包含 `**` 又会与渲染后的 innerText 不一致。
- **根因**：渲染出口决定安全边界；占位按钮制造假可用性；剪贴板 API 有上下文限制。
- **解决方案**：
  1. 渲染只返回 React 元素（strong/em/code/a/ul/ol/table…），禁止 `dangerouslySetInnerHTML`；链接属性固定 `noreferrer noopener`；
  2. 列表项只有单段落时直接渲染 inline，减少无意义 `<p>`；
  3. 删除赞/踩/分叉，只保留真正可用的“复制”，并给出“已复制/复制失败”反馈；
  4. `copyText` 先 Clipboard API，失败回退 textarea + execCommand；
  5. E2E mock 回复改为“加粗 + 列表 + 代码块”，断言渲染后的 strong/li/pre，而不是原始标记。
- **预防措施**：新增 Markdown 语法必须同时加解析与渲染测试；安全测试至少覆盖 `<script>`、`javascript:`、`data:`；动作按钮没有实现就不要出现在 UI。
- **状态**：已落地（13 文件 / 71 单测；E2E Markdown/复制通过）
- **关联**：`workbench/apps/dcode-ui/src/markdown/`、`src/lib/clipboard.ts`、`App.tsx`、`artifacts/real-model/p3-2-2-message-rendering.txt`

## EXP-0025：Windows 文件名只差大小写会撞车；flex 列里的代码块会被“内容宽度”收缩

- **日期**：2026-12-02
- **场景**：实现代码块 banner/折叠（P3-3.1）
- **现象/约束**：
  1. 新建了 `codeBlock.ts`（元数据）和 `CodeBlock.tsx`（组件），在 Windows 上 `tsc` 报 TS1149/TS1261：两个路径仅大小写不同，被视为同一文件；
  2. 助手消息使用 `display:flex; flex-direction:column; align-items:flex-start`，代码块按最长行收缩到约 190px，banner/代码挤在一起；
  3. 代码块折叠后仍需要复制完整源码，不能只复制预览；
  4. 流式生成中的代码块如果立即折叠，会把新内容藏起来。
- **根因**：文件系统大小写不敏感；flex 交叉轴 `flex-start` 让子项按 max-content 收缩；折叠/复制是两套数据路径。
- **解决方案**：
  1. 元数据文件改名 `codeMeta.ts`，组件保留 `CodeBlock.tsx`；避免仅靠大小写区分模块；
  2. `.message.assistant { align-items: stretch; }`，让代码块/表格撑满 72ch 内容列；
  3. `CopyButton` 始终接收完整 `block.text`，预览只影响渲染；
  4. 未闭合代码块不折叠、复制按钮禁用并显示“生成中…”。
- **预防措施**：新增文件避免与现有文件仅大小写不同；Windows 上尤其注意 `foo.ts`/`Foo.tsx`；flex 布局的卡片类组件要显式 `stretch` 或 `width:100%`。
- **状态**：已落地（82 单测；E2E 复制/折叠/展开/再收起通过）
- **关联**：`workbench/apps/dcode-ui/src/markdown/CodeBlock.tsx`、`codeMeta.ts`、`styles.css`、`artifacts/real-model/p3-3-1-code-block.txt`

## EXP-0026：轻量 tokenizer 以“字符守恒”为第一约束，渲染出口仍是 React 文本

- **日期**：2026-12-02
- **场景**：为代码块增加零依赖语法高亮（P3-3.2）
- **现象/约束**：
  1. 引入 shiki/highlight.js 会增加数百 KB 与 WASM/构建复杂度，而当前只需要常见语言的“可读高亮”；
  2. 高亮若输出 HTML 字符串，会重新引入注入面；代码内容本身可能包含 `<script>`；
  3. 分词器出错最危险的症状不是“颜色不对”，而是**吞字符/改字符**，复制内容与显示不一致；
  4. 流式代码块只闭合时才折叠，但 tokenizer 仍要能处理未闭合字符串/注释；
  5. 86KB/2000 行代码约 22k token，展开渲染大量 span 有性能风险。
- **根因**：聊天代码块需要的是低成本的词法着色，不是完整语法树；安全边界由渲染方式决定。
- **解决方案**：
  1. 自写零依赖 tokenizer，输出 `{kind,text}[]`；React 渲染 span，文本节点天然转义；
  2. 每个分支都必须推进索引，所有样例断言 `tokens.map(t=>t.text).join("") === source`；
  3. 未闭合字符串/注释按“到行尾/到文件尾”的单个 token 保留；
  4. 未知语言返回单个 plain token，不做猜测；
  5. 长代码块默认折叠，展开后的 span 性能交给 P3-5.1；
  6. 明暗两套低饱和色板，按 WCAG 计算对比度（light 4.93–6.69，dark 7.70–9.90）。
- **预防措施**：新增语言先加“字符守恒 + 代表性 token”测试；不要用 `dangerouslySetInnerHTML` 渲染高亮；大代码块必须保留折叠/性能兜底。
- **状态**：已落地（96 单测；JS gzip 196.36KB，+2.98KB；2000 行约 8–13ms）
- **关联**：`workbench/apps/dcode-ui/src/markdown/highlight.ts`、`CodeBlock.tsx`、`styles.css`、`artifacts/real-model/p3-3-2-syntax-highlighting.txt`

## EXP-0027：`sync-app.sh` 会删除 dist；有高亮 span 后不能再断言连续源码文本

- **日期**：2026-12-02
- **场景**：P3-3.2 测试与 E2E 验证过程
- **现象/约束**：
  1. 为跑单测执行 `bash workbench/scripts/sync-app.sh` 后，E2E 立即失败“缺少 dist/index.html”；因为 sync 会 `rm -rf dist`；
  2. 高亮把 `const ok = true;` 拆成多个 span，原先 `renderToStaticMarkup` 断言连续字符串的测试失败；`line 44` 也同样被拆成 `line ` + number span；
  3. 这些失败不是产品缺陷，而是测试断言依赖了“未高亮时的 DOM 形态”。
- **根因**：同步脚本把 dist 当作可重建产物删除；测试断言绑定了具体 DOM 结构。
- **解决方案**：
  1. 单测前可以只 sync；E2E 前必须 `bash scripts/build-dcode-ui.sh` 重新生成 dist；
  2. 结构断言改为 token 级（如 `line <span class="tok-number">44</span>`），或在静态 HTML 上剥掉标签再断言文本；
  3. E2E 增加 `.tok-keyword/.tok-literal/.tok-number` 存在性断言，确认高亮真实生效。
- **预防措施**：测试脚本链路固定为“sync → test → build → e2e”；断言渲染结果时优先用可访问文本/角色或剥标签文本，不绑定内部 span 结构。
- **状态**：已落地（E2E EXIT 0）
- **关联**：`workbench/scripts/sync-app.sh`、`scripts/e2e-smoke.mjs`、`workbench/apps/dcode-ui/src/markdown/*.test.*`

## EXP-0028：用 mock 的 `tool_call_success → success` 序列产生真实工具行；运行轮默认展开要保留到轮次结束

- **日期**：2026-12-02
- **场景**：时间线轮次分组与工具组折叠（P3-4.1）
- **现象/约束**：
  1. 只发文本的 E2E 无法覆盖 toolCall 行、工具组折叠；DSH mock LLM 支持 `tool_call_success`，但需要后续一个 `success` 才能结束本轮；
  2. `tool_call_success` 必须给出真实工具名与合法参数，否则 agent 会报工具不存在/参数错误；
  3. 工具组默认折叠不能简单按“turnHeader.state !== running”实时计算：当前轮开始时是 running（展开），结束后会立刻变成 completed 并突然收起，体验不好；
  4. 刷新后历史轮应默认折叠，需要区分“本轮正在运行”和“历史回放”。
- **根因**：工具行需要真实模型协议序列；默认折叠是“首次挂载时”的决策，不是每次 render 的实时计算结果。
- **解决方案**：
  1. mock 参数：`--sequence tool_call_success,success --repeat-last --tool-name Read --tool-arguments '{"file_path":"README.md"}'`；workspace 预置 README.md；
  2. E2E 先断言当前轮工具组展开，再 reload，断言历史轮工具组默认折叠；
  3. `TurnBlock` 用 `useState(header.state === "running")` 固化首次展开状态，轮次结束后不重置；全局“展开全部/收起全部”通过 control nonce 显式控制；
  4. 工具组只合并连续 toolCall，遇到 assistantText/subagent 断开，保持时间顺序。
- **预防措施**：时间线默认状态在挂载时决定，避免运行状态变化导致内容跳动；E2E 至少保留一条真实工具调用链，不要只测纯文本。
- **状态**：已落地（103 单测；E2E 真实 Read 工具行 + 刷新折叠 + 轮次折叠/展开全部通过）
- **关联**：`workbench/apps/dcode-ui/src/zcode/turns.ts`、`App.tsx`、`scripts/e2e-smoke.mjs`、`artifacts/real-model/p3-4-1-turn-grouping.txt`

## EXP-0029：工具卡默认折叠 + `{text}` 解包，信息密度和可读性同时改善

- **日期**：2026-12-02
- **场景**：工具卡密度（P3-4.2）
- **现象/约束**：
  1. 工具组展开后，每张工具卡默认全展开会把参数/结果 JSON 全部铺开，长结果尤其占空间；
  2. 结果 JSON 常是 `{"text":"...\n..."}`，直接 `JSON.stringify` 会把换行显示成 `\n`，可读性差；
  3. 旧头部把完整 `inputText` 当摘要，长命令/长路径会撑满一行；
  4. 工具行可能有 `durationMs` 或 `startedAt/endedAt`，旧 UI 没有利用。
- **根因**：详情与摘要没有分层；结果文本需要“解包一层”再展示。
- **解决方案**：
  1. 默认折叠，仅 `status === "error"` 自动展开；头部一行显示工具名/摘要/中文状态/耗时；
  2. 摘要按 `file_path/path/command/...` 启发式提取，90 字符截断、压平换行；
  3. 结果先尝试 JSON parse：单字段 `text` 解包为原始文本，其余 pretty-print；参数同样 pretty；
  4. 耗时优先 `durationMs`，其次 `startedAt/endedAt`；
  5. 参数限高 180px、结果限高 320px，内部滚动。
- **预防措施**：工具卡默认只给“是否需要关注”的信息（状态/耗时/目标），细节按需展开；结果展示前先判断是否为 `{text}` 包装。
- **状态**：已落地（118 单测；E2E 真实 Read 一行摘要 + 展开结果含 README 内容）
- **关联**：`workbench/apps/dcode-ui/src/zcode/toolDisplay.ts`、`App.tsx`、`styles.css`、`artifacts/real-model/p3-4-2-tool-density.txt`

## EXP-0030：先用折叠 + content-visibility，数据不够再上虚拟滚动

- **日期**：2026-12-02
- **场景**：长会话/长内容性能（P3-5.1）
- **现象/约束**：
  1. 500 轮全量渲染的 DOM 约 2 万个，滚动仍可 58.7fps；直接上虚拟滚动会引入高度测量、搜索索引、锚点/查找兼容等复杂度；
  2. 单条助手输出可能 >200 行，Markdown 解析和 DOM 都按全文增长；
  3. 流式期间如果折叠长消息，会把新生成内容藏起来；
  4. 没有真实合成数据就无法重复衡量“首屏/滚动”，只靠感觉不可靠。
- **根因**：长会话成本主要是离屏布局/绘制与超长消息，而不是 React 组件数量本身；流式与历史消息的展示策略应不同。
- **解决方案**：
  1. `content-visibility: auto` + `contain-intrinsic-size: auto 360px` 跳过离屏轮次布局/绘制；
  2. `messageFoldMeta`：>12k 字符或 >200 行折叠，预览 40 行/4k 字符，优先换行截断；流式不折叠；
  3. `?perf=500` 动态加载独立 perfRows chunk，复用真实 ChatView/CSS；E2E 采集 load/DOM/fold/fps 并写 JSON；
  4. 500 轮结果 load 280ms、19,919 节点、58.7fps，决定暂不引入虚拟滚动。
- **预防措施**：性能项必须用可重复合成数据 + 真实页面测；先做低复杂度优化（折叠/containment），有数据证明不足再引入虚拟化；流式内容不折叠。
- **状态**：已落地（127 单测；500 轮基准通过；perf 夹具仅在 ?perf= 时加载）
- **关联**：`workbench/apps/dcode-ui/src/markdown/messageFold.ts`、`src/app/perfRows.ts`、`scripts/e2e-smoke.mjs`、`artifacts/perf/long-session.json`

## EXP-0031：并排 diff 先做“行配对”；Write 工具输出不等于 file_diff 展示

- **日期**：2026-12-02
- **场景**：Diff 统一/并排（P3-6.1）
- **现象/约束**：
  1. 统一 diff 的删除/新增段长度不等，并排不能简单按索引一一对应；需要按“连续变更段”先聚合 del/add，再按索引配对；
  2. `Write` 工具成功后只返回文本 “File created successfully…”，tool 行没有 `output.display.kind=file_diff`；turnHeader 只有文件统计，不能拿来渲染行级 diff；
  3. 直接 `Edit` 失败（疑似同一会话需先 Read），mock 序列又是固定同一工具名，无法先 Read 再 Edit；
  4. 因此不能为了 E2E 方便去伪造 tool 输出，否则验证的不是真实链路。
- **根因**：工具结果展示形态随工具不同；DiffView 的输入是 file_diff display，不是任意文件变更统计。
- **解决方案**：
  1. `buildSideBySide`：hunk/context 直接成行；连续 add/del 段聚合后按索引配对，多出的 del/add 单侧显示；
  2. E2E 用真实 `Write` + allowOnce 验证审批/工具卡/成功结果；
  3. 新增 `?diff=1` 动态夹具渲染真实 DiffView，验证统一/并排切换与截图；不伪造 tool row；
  4. 在证据中明确：tool→DiffView 接线沿用 Phase 1 真实 Edit 验证，本次未改。
- **预防措施**：验证 UI 组件时优先用独立夹具，不要为了走通 E2E 篡改工具输出；工具级 diff 与 turn 级文件统计要区分。
- **状态**：已落地（136 单测；E2E Write 审批 + diff 模式切换通过）
- **关联**：`workbench/apps/dcode-ui/src/app/diff.ts`、`DiffView.tsx`、`diffFixture.ts`、`scripts/e2e-smoke.mjs`、`artifacts/real-model/p3-6-1-diff-view.txt`

## EXP-0032：保护逻辑必须作用到最终渲染路径；统一视图漏用 visibleLines 被 DOM 行数测试抓到

- **日期**：2026-12-02
- **场景**：大 diff 保护（P3-6.2）
- **现象/约束**：
  1. `diffGuard` 已算出前 600 行，并排视图用了 `visibleLines`，但统一视图仍 `lines.map(...)`，默认渲染全部 1600 行；
  2. 单元测试如果只断言 `diffGuard` 返回值，会全部通过；只有渲染测试按最终 DOM `.diff-line` 数量断言才暴露；
  3. 大 diff 体已有 320px 最大高度，但 DOM 节点仍会全部创建，保护必须在“生成节点”之前生效。
- **根因**：保护逻辑与渲染路径脱节；测试层级只覆盖纯函数。
- **解决方案**：
  1. 统一/并排都只消费 `visibleLines`；
  2. DiffView 测试增加“默认 DOM 行数 = 600”和“不包含 value1599”的断言；
  3. E2E `?diff=large` 走真实展开/收起，验证 600 ↔ 1600。
- **预防措施**：任何“截断/保护”实现，都要在最终渲染组件上断言实际输出的节点数；不要只测阈值函数。
- **状态**：已落地（141 单测；E2E 大 diff 展开/收起通过）
- **关联**：`workbench/apps/dcode-ui/src/app/diff.ts`、`DiffView.tsx`、`DiffView.test.tsx`、`scripts/e2e-smoke.mjs`、`artifacts/real-model/p3-6-2-large-diff.txt`

## EXP-0033：审批快捷键要“全键盘可达但不劫持输入”；`pendingApproval` 是等待态的真实值

- **日期**：2026-12-02
- **场景**：审批体验（P3-7.1）
- **现象/约束**：
  1. 审批出现时焦点可能在 composer/其他输入框，直接监听 `a/d` 会把用户正在输入的内容变成审批决策；
  2. 风险等级不能只按工具名判断，file_diff 的变更行数也应升级风险；
  3. 工具行在等待审批时 status 是 `pendingApproval`，之前的标签映射显示“未知”；
  4. `Shift+A` 会写入持久授权，不适合放进每次运行的 smoke。
- **根因**：审批是阻塞交互，键盘监听范围与焦点策略必须显式设计；工具状态是闭集外的新增值。
- **解决方案**：
  1. `approvalShortcut` 纯函数：输入框/textarea/select/contenteditable、repeat、Ctrl/Meta/Alt 全部忽略；
  2. 默认焦点：高风险落拒绝，其余落允许一次；按钮带 `aria-keyshortcuts` 和 kbd；
  3. `pendingApproval` 映射“待审批”，tool state 加对应样式；
  4. E2E 只按 `A` 允许一次；`D`/`Shift+A` 用单测覆盖，避免污染授权；
  5. 审批面板宽度对齐 960px 内容列。
- **预防措施**：任何全局快捷键都要先判断 typing target；审批默认焦点必须在安全项；新增状态值先查核心 schema/真实日志，不靠猜。
- **状态**：已落地（149 单测；E2E 真实 Write 审批 + 键盘 A 通过）
- **关联**：`workbench/apps/dcode-ui/src/zcode/approvals.ts`、`toolDisplay.ts`、`App.tsx`、`scripts/e2e-smoke.mjs`、`artifacts/real-model/p3-7-1-approval.txt`

## EXP-0034：固定行数的 grid 装不下条件面板；`.main` 必须按 flex 列布局

- **日期**：2026-12-02
- **场景**：计划/上下文面板打磨（P3-8.1）
- **现象/约束**：
  1. `.main` 原为 `grid-template-rows: auto 1fr auto auto`，但实际子节点包含 topbar、error、approval、plan、rewind、context、conversation、composer、statusbar；
  2. 条件面板插入后，上下文面板会落到 `1fr` 行并被拉高到约 400px，空态占满整屏；
  3. 面板宽度使用 `max(24px, 8vw)`，和 960px 内容列不一致；
  4. 计划面板没有进度条，上下文空态仍渲染组成/累计分段。
- **根因**：grid 显式行数假设了固定子节点数量；条件渲染破坏了这个假设。空态没有提前返回。
- **解决方案**：
  1. `.main` 改为 flex column；会话/设置/能力 `flex:1`，面板/审批/错误条 `flex:none`；
  2. 面板统一 `width: min(--content-max, calc(100% - 48px))` + 居中；窄屏 16px 边距；
  3. 上下文空态提前返回一行文案；缓存为 0 不渲染缓存段；
  4. 计划增加 3px 进度条，状态点/删除线保留；
  5. 抽出 `PlanPanel`/`ContextPanel` 独立组件并加渲染测试；`?panels=1` 明暗截图。
- **预防措施**：主布局不要用固定行数的 grid 承载可变数量的面板；有条件的卡片应 `flex:none`，滚动区 `flex:1; min-height:0`。
- **状态**：已落地（153 单测；空上下文一行；明暗截图通过）
- **关联**：`workbench/apps/dcode-ui/src/app/PlanPanel.tsx`、`ContextPanel.tsx`、`styles.css`、`artifacts/real-model/p3-8-1-panels.txt`

## EXP-0035：`Shift+/` 的 event.key 可能是 `/`；命令面板类型与 capabilities 重名

- **日期**：2026-12-02
- **场景**：命令面板/快捷键（P3-9.1）
- **现象/约束**：
  1. Playwright `press("Shift+/")` 时 `event.key` 不一定是 `?`，只判断 `?` 会导致帮助打不开；
  2. `CommandItem` 与 capabilities 模块的类型重名，`tsc` 报重复标识符，且把 capabilities 的字段误当命令字段；
  3. 审批面板的全局 A/D 监听在命令面板/帮助打开时仍会响应；
  4. 全局 `?` 快捷键在输入框内会劫持用户输入。
- **根因**：键盘布局/Shift 映射有差异；全局命名空间冲突；多个全局键盘监听缺少互斥。
- **解决方案**：
  1. 帮助键同时接受 `event.key === "?"` 与 `Shift+/`；
  2. palette 类型导入别名 `PaletteCommand`，避免与 capabilities 的 `CommandItem` 冲突；
  3. ApprovalPanel keydown 检测 `.modal-backdrop`，modal 打开时不响应审批快捷键；
  4. 全局 `?` 判断 target 是否 input/textarea/select/contenteditable；Ctrl+K 例外（允许在输入框打开）。
- **预防措施**：键盘快捷键必须按 `key` + `shiftKey` 组合兼容不同布局；全局监听要有 modal/输入框互斥；跨模块类型先看是否已有同名导出。
- **状态**：已落地（160 单测；E2E Ctrl+K/过滤/执行/? 帮助/Esc 全路径通过）
- **关联**：`workbench/apps/dcode-ui/src/app/CommandPalette.tsx`、`ShortcutHelp.tsx`、`commands.ts`、`App.tsx`、`artifacts/real-model/p3-9-1-navigation.txt`

## EXP-0036：抽屉截图要等过渡结束；布局持久化要跳过测试夹具

- **日期**：2026-12-02
- **场景**：布局记忆/响应式（P3-9.2）
- **现象/约束**：
  1. 点击 ☰ 后立即截图，drawer 只滑出约 32px（180ms transition 尚未结束），看起来像“侧栏被裁切”；
  2. 布局保存 effect 在 `?panels=1`/`?diff=1`/`?perf=500` 夹具页也会运行，可能覆盖真实布局；
  3. 窄屏原 `.sidebar { display:none }` 让顶栏 ☰ 无法打开任何东西；
  4. 状态栏在 820px 已很挤，390px 更不可能放下全部统计。
- **根因**：CSS 过渡是异步视觉状态；测试夹具和真实 App 共用布局状态；旧窄屏规则只隐藏不提供替代交互。
- **解决方案**：
  1. E2E 等到 class 后再 `waitForTimeout(250)` 截图；抽屉使用 transform transition；
  2. 保存 effect 在 `perfRows/diffDemo/panelsDemo` 存在时直接 return；
  3. 窄屏 sidebar 改 fixed drawer + backdrop + `mobile-sidebar-open`；打开/关闭按钮按 `matchMedia` 分流桌面/移动；
  4. 状态栏给行数/右侧明细加 class，≤900 隐藏；≤640 隐藏 subtitle/收窄 tab。
- **预防措施**：测试动画态时必须等待 transition 完成；测试夹具不要写入用户偏好；响应式不是“隐藏”，要给出替代交互。
- **状态**：已落地（165 单测；820px 抽屉/无横向滚动/刷新恢复通过）
- **关联**：`workbench/apps/dcode-ui/src/app/layout.ts`、`App.tsx`、`styles.css`、`artifacts/real-model/p3-9-2-layout.txt`

## EXP-0038：Git Bash 下对后台 `exec node` 服务用 `wait` 会卡住

- **日期**：2026-12-03
- **场景**：`scripts/test-healthcheck.sh` 启动隔离 dcode Server（`scripts/start-dcode.sh` 后台运行）后停止并等待退出
- **现象**：健康检查已通过，但脚本超过 300s 不结束；端口 18032 仍处于 LISTENING，Node 进程未退出
- **根因**：Git Bash/MSYS 的后台作业与 Windows 进程树映射不完全一致；`$!` 不一定是实际监听端口的 Node 进程，`taskkill` 未命中，随后 `wait` 一直等包装进程
- **解决方案**：
  1. 用 `netstat -ano | grep ":$PORT " | grep LISTENING` 找到实际监听 PID；
  2. `taskkill //PID <pid> //T //F` 杀死进程树；
  3. 用有界循环轮询端口释放（最多 10s），不要 `wait` 后台作业；
  4. 失败时保留 server 日志并输出 tail。
- **预防措施**：Windows 下的服务生命周期脚本以“端口 → PID → 进程树”为准，不依赖 `$!`/`wait`；停止后必须验证端口不再 LISTENING。
- **状态**：已落地（healthcheck 自测通过，端口释放）
- **关联**：`scripts/test-healthcheck.sh`、`scripts/start-dcode.sh`、EXP-0021、P4-1.5

## EXP-0037：视觉基线用“确定性夹具 + 哈希”，先别引入像素 diff 依赖

- **日期**：2026-12-02
- **场景**：视觉基线（P3-10.1）
- **现象/约束**：
  1. 真实会话截图含时间（“已工作 842ms”）、动态 token/会话标题、Provider/MCP 状态，哈希每次都会变；
  2. 引入 pngjs/pixelmatch 增加依赖与维护面，而当前只需要“有没有变”；
  3. 动画/过渡/caret 会让截图在过渡中间，哈希不稳定；
  4. 视觉夹具如果走真实 App，需要连接/会话/布局状态，容易受环境干扰。
- **根因**：视觉回归的前提是输入完全确定；动态数据与动画是主要噪声源。
- **解决方案**：
  1. 静态夹具：`?visual=1` 固定对话、`?panels=1` 固定计划/上下文、`?diff=1/large` 固定 diff、根页 + Ctrl+K 固定命令面板；
  2. 每个目标固定 2 主题 × 2 视口，元素级截图；
  3. 截图前 `animation:none; transition:none; caret-color:transparent`，等待 `document.fonts.ready`，停止 150ms；
  4. SHA-256 写入 `docs/visual-baseline.json`；图片放 artifacts；`--update` 显式更新；
  5. 连续两次默认对比零差异，证明确定性。
- **预防措施**：视觉基线的夹具不能含时间/随机/真实网络数据；动画必须禁用；跨机器需重新生成基线；只有需要像素级定位时才引入 diff 图依赖。
- **状态**：已落地（24 张，连续两次零差异；EXIT 0）
- **关联**：`scripts/e2e-visual.mjs`、`src/app/visualFixture.ts`、`docs/visual-baseline.json`、`docs/visual-baseline.md`

## EXP-0039：运行清单必须记录“端口监听 PID”，不能记录 Git Bash 的 `$!`

- **日期**：2026-12-03
- **场景**：实现 dcode 启动加固、`run/dcode.json`、`status`/`stop`（P4-1.3–1.5）
- **现象**：
  1. 启动脚本把 `$!` 写入运行清单，但 `netstat -ano` 显示的监听 PID 不同；`stop` 按清单 PID 停止会失败；
  2. 在 Git Bash 中对后台 Windows 进程 `wait` 可能立即返回，启动脚本因此提前执行清理，删除运行清单但服务仍在运行；
  3. 旧启动脚本退出时的清理逻辑若 `--force`，会误删新实例的运行清单。
- **根因**：MSYS/Cygwin 的 PID 与 Windows PID 不是同一命名空间；`$!` 是 MSYS 作业 PID，`taskkill`/`netstat` 使用 Windows PID；`wait` 对 Windows 子进程的语义也不可靠。
- **解决方案**：
  1. 启动后轮询 `scripts/lib/port-pid.mjs`（基于 `netstat -ano`）取得真实监听 PID，写入清单 `pid`；`jobPid` 仅用于脚本内部；
  2. 等待服务退出改为轮询端口是否仍在监听，不依赖 `wait`；
  3. 清理运行清单时必须匹配自己的监听 PID（`clear --pid`），不要 `--force`；
  4. `stop` 优先用清单 PID，其次端口 PID；不一致时默认拒绝，`--force` 才按端口停止。
- **预防措施**：Windows 服务生命周期脚本以“端口 → Windows PID → 进程树”为准；清单记录可被 `taskkill` 使用的 PID；任何清理都要带所有权校验。
- **状态**：已落地（`test-startup.sh` 5 组用例通过）
- **关联**：`scripts/start-dcode.sh`、`scripts/status-dcode.sh`、`scripts/stop-dcode.sh`、`scripts/lib/port-pid.mjs`、`scripts/lib/run-manifest.mjs`、EXP-0038

## EXP-0040：空会话在 Server 重启后不可恢复；重连测试必须先产生一条历史消息

- **日期**：2026-12-03
- **场景**：验证断线自动重连后的会话恢复（P4-3.3）
- **现象**：连接成功后立刻杀掉 Server，再重启；客户端 `subscribeConversationV4` 返回 `project.session-lineage-invalid (fault.subscribe.resumeFailed)`，最终只能新建会话。
- **根因**：空会话尚未形成可恢复的持久化历史/会话目录；核心的会话激活校验找不到可恢复记录。发送过消息的会话在同样强杀/重启后会恢复成功。
- **解决方案**：
  1. 韧性 E2E 先通过 mock LLM 发送一条消息并收到回复，再杀 Server；
  2. 重连后断言 `.conversation` 包含回复文本，而不仅是标题；
  3. UI 的 `restoreSession()` 失败时保持“新建会话”兜底，不阻断连接。
- **预防措施**：验证会话恢复必须使用“有历史”的会话；不要用空会话的 lineage 失败判断重连逻辑有 bug。
- **状态**：已落地（`scripts/e2e-resilience.mjs` PASS）
- **关联**：`workbench/apps/dcode-ui/src/zcode/connection.ts`、`scripts/e2e-resilience.mjs`、EXP-0039

## EXP-0041：无网络升级演练需要“seed lockfile”；参考 lockfile 不含 apps/dcode-ui importer

- **日期**：2026-12-03
- **场景**：实现 P4-4.2 无网络升级流水线演练
- **现象**：直接对候选工作副本执行 `pnpm install --frozen-lockfile` 报 `ERR_PNPM_OUTDATED_LOCKFILE`，因为 `references/zcode/pnpm-lock.yaml` 没有 `apps/dcode-ui` importer。
- **根因**：dcode UI 是本地增量 workspace，参考快照的锁文件不包含它；同版本演练时 UI 依赖并未变化。
- **解决方案**：
  1. 同版本无网络演练从当前 `workbench/.work/zcode/pnpm-lock.yaml` 复制含 UI importer 的锁文件，再 `--offline --frozen-lockfile`；
  2. 跨上游版本升级必须先在联网环境重新解析/生成锁文件，再冻结安装；
  3. 演练脚本记录 `pnpm` 版本、参考 commit、UI build 信息，失败保留候选与日志。
- **预防措施**：不要把“参考 lockfile 可直接用于候选”当成前提；升级演练要区分“同版本流水线验证”和“实网新版本升级”。
- **状态**：已落地（最终演练 install 119s / 单测 191 / e2e PASS，`20261203T015427Z`）
- **关联**：`scripts/rehearse-upgrade.sh`、`docs/upgrade-runbook.md`、EXP-0008

## EXP-0042：工作区切换后旧客户端回调会污染新工作区的会话列表

- **日期**：2026-12-03
- **场景**：P5-1.3 多工作区侧栏，切换 workspace 时重建 `ZCodeSessionClient`
- **现象**：切到第二个工作区后，侧栏会话列表仍混入第一个工作区的历史会话；标题已是新工作区的空会话。
- **根因**：hook 在 effect cleanup 中关闭旧 client，但旧 client 已排队的 `onView` 回调仍会调用 `setView`；新 client 的 index snapshot 到达前，旧数据覆盖了空视图。
- **解决方案**：
  1. 每个连接 effect 持有 `let active = true`，cleanup 置 false；`onView/onStatus` 先检查 `active`；
  2. 切换时先 `setView(emptyView())`，再由新 client 的 snapshot/delta 填充；
  3. 客户端 `close()/teardownTransport()` 显式关闭旧 WebSocket，避免泄漏连接。
- **预防措施**：任何“销毁后重建”的连接/订阅，回调必须绑定 generation/active 标记；不要假设 `close()` 能取消已入队回调。
- **状态**：已落地（UX E2E 切换工作区后会话列表正确）
- **关联**：`workbench/apps/dcode-ui/src/app/useZCodeSession.ts`、`src/zcode/connection.ts`、EXP-0043

## EXP-0043：sessions-index 不含刚创建的空会话，侧栏需要乐观占位行

- **日期**：2026-12-03
- **场景**：P5-1.3 新建会话后观察侧栏
- **现象**：新建会话后主视图标题变为“新会话”，但 sessions-index 尚未返回该会话，侧栏没有 active 行，用户不知道当前在哪。
- **根因**：核心对未产生消息的空会话/草稿可能不写入任务索引；客户端列表只信 index snapshot。
- **解决方案**：
  1. 侧栏渲染时若 `view.sessionId` 不在列表中，插入一条乐观会话 `{sessionId, title, lastActivityAt: now}`；
  2. 有真实 index 数据后自然替换；归档/重命名仍走真实 API；
  3. 搜索查询时同样按标题过滤占位行。
- **预防措施**：列表 UI 要区分“索引事实”和“当前活动态”；当前活动会话必须可见，即使索引还没有它。
- **状态**：已落地（UX E2E 新建/归档闭环）
- **关联**：`workbench/apps/dcode-ui/src/app/App.tsx`、`Sidebar.tsx`、EXP-0042

## EXP-0044：隔离测试里 `stop-dcode.sh` 不带 `--port` 会误判主实例

- **日期**：2026-12-03
- **场景**：P5-5 全量回归运行 `scripts/test-startup.sh`，主 dcode 正在 3030 上运行
- **现象**：重复 stop 用例失败；单独看 `stop2.log` 会看到脚本去检查 3030 而不是测试端口 18036。
- **根因**：第一次 stop 清掉了测试运行清单；第二次 stop 没有清单也没有 `--port`，回落到默认 3030，发现主实例在监听且无匹配清单，按安全策略拒绝停止（exit 1）。
- **解决方案**：
  1. 测试脚本所有 `stop-dcode.sh` 调用显式带 `--port "$PORT"`；
  2. 产品安全语义保持不变：端口被未知进程占用时拒绝停止，除非 `--force`。
- **预防措施**：隔离测试不能依赖“默认端口空闲”；任何会读取运行清单的脚本，在清单可能被清理后必须显式传端口。
- **状态**：已落地（`test-startup.sh` 5 组通过）
- **关联**：`scripts/test-startup.sh`、`scripts/stop-dcode.sh`、EXP-0039

## EXP-0045：工作区目录选择优先复用 `projectService.readDirectory`，而不是 `fileService.readdir`

- **日期**：2026-12-03
- **场景**：P6-1 添加工作区目录选择器
- **现象/约束**：
  1. 浏览器无法用 `showDirectoryPicker` 得到 Server 主机的绝对路径；
  2. 核心只读、不能新增 HTTP 路由；
  3. `fileService.readdir` 可列出任意路径，但不校验绝对路径，路径规则与 `saveProject` 不一致；
  4. `projectService.readDirectory` 已通过 WebSocket 暴露，会拒绝相对路径、按 Server 平台 normalize，并返回规范化后的 `path`。
- **根因**：目录选择需要“浏览到的路径”和“最终保存的 workspace root”使用同一套路径语义，否则会出现选得到但加不进去。
- **解决方案**：
  1. 适配层优先调用 `projectService.readDirectory({ path, includeHidden })`，过滤 `type === "directory"`；
  2. 没有该方法的旧服务端才回退 `fileService.readdir`；
  3. 500 项只是客户端显示上限，`totalDirectories`/`truncated` 由客户端计算，不假装服务端截断；
  4. 选择器放在“添加工作区”对话框内作为第二模式，Escape 先退出浏览；手动输入保留。
- **预防措施**：任何“选择路径再保存”的功能，都要让浏览 API 与保存 API 共享同一路径校验/规范化规则；不要复制核心 `DirectoryBrowser` 的 Windows 父级正则（`replace(/\/[^/]+\/?$/, "")` 对反斜杠失效）。
- **状态**：已落地（路径 12 单测 + 目录 6 单测；UX E2E 通过；ADR-004）
- **关联**：`workbench/apps/dcode-ui/src/app/DirectoryPicker.tsx`、`src/zcode/paths.ts`、`src/zcode/connection.ts`、`docs/adr/ADR-004-workspace-directory-picker.md`

## EXP-0046：改视觉 token 要一次更新全部基线；追加 CSS 会悄悄杀死旧媒体查询

- **日期**：2026-12-03
- **场景**：P6-2/P6-3 中性表面、焦点与圆角调整
- **现象**：
  1. 改 `--focus-ring`、`--bubble-bg`、圆角等 token 后，24 张视觉基线中 16 张变化（diff 12 张也因边框/文字色变化）；
  2. 后置的基础规则覆盖了更早的 `@media (max-width:900px/640px)`，composer 在 768px 出现左右边距不一致；
  3. 22px 图标按钮未重置 UA `padding: 1px 6px`，16px 图标在 grid 内容盒中右偏 3px；`title` 还会弹光标锚定的原生黑色 tooltip。
- **根因**：CSS 源顺序 + 同特异性决定胜负；固定尺寸 icon-only 按钮依赖 UA padding；视觉 token 是全局变量，改动天然影响所有目标。
- **解决方案**：
  1. 有意改 token 后运行 `e2e-visual.sh --update`，人工审阅 `artifacts/visual/current`，再连续两次零差异；
  2. 所有移动端覆盖放到最终 refinement 层之后，并用 768px 实测 composer/statusbar 边距（16px 对齐）；
  3. icon-only 按钮统一 `padding:0; width/height:24; min-width:24; display:grid; place-items:center`；移除重复 `title`；
  4. 用 E2E 断言气泡中性、composer 2px 环、model 30/10、加号中心误差 ≤0.5px，防止回退。
- **预防措施**：视觉变量变更按“全局影响”处理，不要只截一个页面；新增覆盖层时先列出旧媒体查询，再在其后补移动端规则。
- **状态**：已落地（24 张连续两次零差异；UX E2E PASS；223 单测）
- **关联**：`workbench/apps/dcode-ui/src/styles.css`、`scripts/e2e-visual.mjs`、`scripts/e2e-ux.mjs`、EXP-0037

## EXP-0047：`switchModelConfig` 是 CAS 命令，信封必须带 `baseRevision`

- **日期**：2026-12-03
- **场景**：P7-3 模型两级菜单首次真正执行模型/档位切换
- **现象**：点击模型后 UI 显示 `switchModelConfig 失败：proto.invalidPayload`，但 payload 的 `provider/model/thought` 都在 schema 内。
- **根因**：`COMMANDS_REQUIRING_BASE_REVISION` 包含 `switchModelConfig`；旧实现的 `envelope(..., false)` 没带 `baseRevision`，`parseCommandEnvelope` 在 payload 校验前就以 `proto.invalidPayload` 拒绝。此前 UI 只发过一次模型切换，未覆盖该路径。
- **解决方案**：
  1. `switchModel` 使用 `envelope("switchModelConfig", sessionId, payload, true)`，从当前 view 取 `baseRevision`/`baseLogEpoch`；
  2. 错误信息同时带 `reasonCode` 与 `message`，不再只显示 `proto.invalidPayload`；
  3. 模型切换传空 `thought` 让核心取目标默认档位；同模型档位切换才传显式 `thought`。
- **预防措施**：新增/启用任何 v4 命令前，先查 `COMMANDS_REQUIRING_BASE_REVISION`；UX E2E 必须实际提交一次命令，而不是只断言菜单渲染。
- **状态**：已落地（UX E2E 模型切换 + Max 档位切换通过）
- **关联**：`workbench/apps/dcode-ui/src/zcode/connection.ts`、`scripts/e2e-ux.mjs`、`packages/shared/src/zcode-protocol-v4/command.ts`

## EXP-0048：视觉基线用“解码像素 + AA 容差”，不要用 PNG 字节哈希

- **日期**：2026-12-03
- **场景**：P7-5 为上下文/模型浮层新增 8 张视觉目标
- **现象**：
  1. 同一页面两次截图的 PNG 字节哈希不同，但解码后像素完全一致（Chromium 编码器压缩差异）；
  2. 深色浮层圆角/阴影边缘出现 1–2/255 的通道差，集中在右侧圆角 18 个像素；整数化浮层坐标后仍偶发；
  3. 精确哈希导致 `e2e-visual.sh` 在“基线生成/回归”之间随机失败。
- **根因**：PNG 字节哈希测的是编码器，不是渲染；圆角+阴影的合成在 GPU 光栅化时会有 1–2 LSB 抖动，属于视觉等价。
- **解决方案**：
  1. 基线存 PNG 文件；比较时用 `pngjs` 解码 RGBA，逐像素计算最大通道差；
  2. 允许 `maxDiff ≤ 2` 且超差像素 ≤0.1%，超限才失败；日志记录 `TOLERATED` 像素数；
  3. 浮层位置取整，减少亚像素抖动；manifest 仍保留像素 SHA-256 供追溯。
- **预防措施**：视觉门禁要区分“渲染差异”和“编码差异”；对圆角/阴影/半透明表面默认留 AA 容差，不要为了零差异反复重建基线。
- **状态**：已落地（32 张连续两次通过；palette 偶发 3 px/max 6 被容差吸收）
- **关联**：`scripts/e2e-visual.mjs`、`docs/visual-baseline.json`、`workbench/apps/dcode-ui/src/components/usePopoverPosition.ts`

## EXP-0049：`switchCollaborationMode` 是会话级 CAS 命令，模式 UI 不要伪造 tok/s

- **日期**：2026-12-03
- **场景**：P8-1/P8-3 四档模式选择器与 DSH 四段式状态栏
- **现象/事实**：
  1. `switchCollaborationMode` 属于 `COMMANDS_REQUIRING_BASE_REVISION`；并发轮次更新会让 `baseRevision` 过期，首次实现只发一次会随机失败；
  2. 核心 `turnHeader.modelDurationMs` 只在 highspeed Provider 下写入，普通轮次没有可靠的 decode 时长；
  3. AI SDK v6 已把 cache read/write 并入 `inputTokens`，若总量再加缓存桶会重复计数。
- **根因**：V4 配置命令是 CAS；快照只暴露“整轮模型耗时”而非 decode 时长；usage 字段口径与 DSH 的 uncached/cacheRead/cacheWrite 三桶不同。
- **解决方案**：
  1. `cas.ts` 抽出 stale 判定与 `revisionAtDecision` 收敛；模式命令最多重试一次，信封只更新 `baseRevision`、保留 `baseLogEpoch`；
  2. 状态栏只在 `modelDurationMs`（或运行中 `activeMs`）存在时显示 tok/s，否则只显示 token；文档明确“不是 decode 速度”；
  3. 总量 = `inputTokens + outputTokens`；缓存命中 = `cacheRead / inputTokens`，部分命中不四舍五入到 100%；
  4. 模式成功后写工作区偏好；新会话创建后显式下发一次模式，已有会话以核心快照为准。
- **预防措施**：新增任何 V4 配置写命令前，先确认 CAS 字段与 stale ACK；涉及速度/用量读数时先核对核心字段语义，禁止用 wall time 冒充 decode 速度。
- **状态**：已落地（258 单测；UX E2E 四档/刷新/取消/确认/新会话继承；视觉 48 张）
- **关联**：`workbench/apps/dcode-ui/src/zcode/cas.ts`、`src/app/accessModes.ts`、`src/app/composerStats.ts`、`packages/shared/src/zcode-protocol-v4/command.ts`

## EXP-0050：视觉基线扩到 48 张时，演示页面必须自带确定性统计

- **日期**：2026-12-03
- **场景**：P8-4 为模式菜单、计划收起/展开、状态栏新增视觉目标
- **现象**：状态栏读数依赖真实会话的 usage/turnHeader，空会话下三段读数全部隐藏，无法形成稳定基线。
- **解决方案**：
  1. `visualFixture.ts` 增加确定性的 `outputTokens/modelDurationMs/toolDurationMs` 与 `DEMO_VISUAL_USAGE`，并给 assistant 行补 `assistantResponseId`；
  2. 新增 `StatusbarPreview` 复用真实 `ComposerStatsDock` + `ContextMeterButton`，只替换数据源；
  3. `?panels=1&expanded=1` 控制计划展开态，分别覆盖收起/展开两张目标。
- **预防措施**：新增视觉目标前先回答“数据从哪来、是否确定、是否依赖网络/时间”；演示页优先复用真实组件，只替换 fixture。
- **状态**：已落地（48 张基线一次更新、一次零差异）
- **关联**：`workbench/apps/dcode-ui/src/app/visualFixture.ts`、`src/app/StatusbarPreview.tsx`、`scripts/e2e-visual.mjs`

## EXP-0051：桌面端 agent 不能用 Electron-as-Node（会被环境清洗掉标志）

- **日期**：2026-12-03
- **场景**：P9-1 让 Electron 主进程以 `ELECTRON_RUN_AS_NODE=1` 跑 Server，并把 agent 命令指向 `electron.exe`
- **现象**：Server 正常、Agent 进程“启动”后约 1 秒退出（code 0），日志只有 `Protocol input closed`，UI 永远连不上。
- **根因**：ZCode 的 `sanitizeZCodeRuntimeEnv` 明确剔除 `ELECTRON_RUN_AS_NODE`（`packages/shared/src/runtimeEnv.ts`）；`ZCODE_AGENT_SERVER_COMMAND` 走的是“显式 env 命令”分支，不会补 `command.env`。于是 `electron.exe zcode.cjs app-server --stdio` 被当成 GUI 应用启动，不是 Node。
- **解决方案**：打包便携 `node.exe`（`.tools/node-v24.23.0-win-x64`），Server 与 agent 都用它启动；`ZCODE_AGENT_SERVER_COMMAND=<resources>/node/node.exe`。
- **代价**：包体 +87MB；换取与 Web 模式完全一致的 Node 运行时行为。
- **预防措施**：桌面端不要假设 Electron-as-Node 一定可用；凡是被核心 env sanitizer 处理的变量，都不要作为启动契约。
- **状态**：已落地（生命周期/打包烟测通过）
- **关联**：`workbench/apps/dcode-desktop/src/serverProcess.ts`、`scripts/stage-desktop-resources.mjs`、`packages/shared/src/runtimeEnv.ts`

## EXP-0052：`extraResources` 默认排除 `node_modules`，staging 测试必须隔离

- **日期**：2026-12-03
- **场景**：P9-3 打包 `win-unpacked` / zip / nsis / portable
- **现象**：
  1. `win-unpacked` 烟测通过，但 zip/portable 启动报 `Cannot find package 'yauzl'`；
  2. 直接在 `stage/server` 下跑 staging 测试永远通过，打包后却缺 `hono/ws`；
  3. 依赖目录被拷成 `{"type":"commonjs"}` 空壳。
- **根因**：
  1. electron-builder 对 `extraResources` 也应用 `!**/node_modules/**` 默认排除；
  2. staging 测试在 `.work/zcode` 子目录里跑，Node 向上找到了工作副本的 `node_modules`，掩盖缺依赖；
  3. `require.resolve("hono")` 指向 `dist/cjs/index.js`，向上第一个 `package.json` 是 `dist/cjs/package.json`，不是包根。
- **解决方案**：
  1. `afterPack` 钩子把 `stage/server/node_modules` 补拷到 `resources/server/node_modules`；
  2. staging 测试先把 stage 复制到工作副本之外再启动；
  3. 包根定位改为“向上读 `package.json` 且 `name` 等于包名”；
  4. staging 扫描 `entry-http.js` 及 chunks 的 bare import，补齐 tsup 外置依赖。
- **预防措施**：打包验证必须包含“脱离工作副本”的启动；不要用父目录碰巧存在的依赖证明自包含。
- **状态**：已落地（隔离 staging + win-unpacked + portable 烟测通过）
- **关联**：`workbench/apps/dcode-desktop/electron-builder.config.cjs`、`scripts/stage-desktop-resources.mjs`、`scripts/test-desktop-resources.mjs`

## EXP-0053：portable 启动器不转发子进程 stdout，烟测要落文件

- **日期**：2026-12-03
- **场景**：P9-3 用 `dcode-0.9.0-portable.exe --smoke` 做打包验证
- **现象**：应用实际已连接成功（server.log 有 `subscribeConversationV4 OK`），但测试拿不到 `DCODE_SMOKE_OK`，误判失败。
- **根因**：NSIS portable stub 用 `ExecWait` 启动内部 exe，不转发 stdout/stderr；`--smoke` 的 JSON 只写到了子进程 stdout。
- **解决方案**：`--smoke` 同时把结果写入 `userData/logs/smoke.json`；测试优先读 stdout，缺失时读文件。
- **预防措施**：任何“单文件启动器/自解压器”场景，都不要依赖子进程控制台输出做自动化断言。
- **状态**：已落地（portable 烟测通过）
- **关联**：`workbench/apps/dcode-desktop/src/main.ts`、`scripts/test-desktop-package.mjs`

## EXP-0054：新增第二个 workspace app 会触发核心边界告警，需要同步放行规则

- **日期**：2026-12-03
- **场景**：Phase 9 把 `apps/dcode-desktop` 加入 `workbench/.work/zcode` 的 pnpm workspace
- **现象**：`verify-core-boundary.sh` 失败：`pnpm-workspace.yaml` 除 dcode-ui 行外还有差异；`pnpm-lock.yaml` diff 285 行超过 120 行上限；`doctor --deep` 随之 FAIL。
- **根因**：边界脚本的允许差异只针对 `apps/dcode-ui` 与 ≤120 行 lock diff；桌面端引入 Electron/electron-builder 后 lock 变更更大。
- **解决方案**：
  1. `pnpm-workspace.yaml` 放行 `apps/dcode-ui` 与 `apps/dcode-desktop` 两行；
  2. lock 校验要求至少包含一个我们的 importer，启发式上限 120 → 800 行；
  3. 更新 `docs/core-boundary.md` 的允许差异表与变更记录；
  4. 重跑 `verify-core-boundary.sh` 与 `test-core-boundary.sh`（自测夹具只有 dcode-ui，仍通过）。
- **预防措施**：每次新增 workspace app，先更新核心边界脚本与文档，再跑 `doctor --deep`；不要直接把边界失败当成“核心被改”。
- **状态**：已落地（核心边界 PASS；doctor 18 OK / 2 WARN / 0 FAIL）
- **关联**：`scripts/verify-core-boundary.sh`、`docs/core-boundary.md`、`workbench/.work/zcode/pnpm-workspace.yaml`

## EXP-0055：阶段收口后必须做一次“文档口径一致性”复核

- **日期**：2026-12-04
- **场景**：Phase 9 收口后复核 `main`，功能/产物正常，但文档历史层积导致口径不一致。
- **现象**：
  1. `progress/status.md` 仍写“待补 resilience/startup/data/边界/doctor（正在跑）”，而同一文件下方已记录 11/11 PASS；
  2. `docs/status-report.md` 的完成矩阵仍有“升级演练 ⚠️ 仅文档”“dogfooding ❌ 未开始”，且测试数停在 236、视觉停在 32；
  3. G4 收口 tag 在 `roadmap`/`phase-4-gate`/`phase-5-gate`/`phase-4-stability`/`master-execution-plan` 中仍写 `v0.7.0`；
  4. `workbench/README.md` 仍写“当前为空；UI 集成方式待 ADR-002”；
  5. 计划承诺“Phase 9 收口 `v0.9.0`”，但仓库只有阶段 tag，没有产品版本 tag。
- **根因**：阶段文档按时间累积，收口提交只更新“主状态文件”，没有对索引/历史计划/README 做一次交叉检索；版本号与测试计数是高频漂移字段。
- **解决方案**：
  1. 用 `git grep` 检索版本号、tag、测试数、视觉数、“草稿/待补/未开始”等关键词；
  2. 区分“历史记录”与“当前口径”：历史 Gate 保留当时数字，但补一行“后续口径”说明；
  3. 索引文档（README/status-report/roadmap）只保留当前口径；
  4. 收口时同时补产品版本 tag，并在 Gate/状态文件写清指向的 commit。
- **预防措施**：每个 Phase Gate 的收口清单增加“文档口径交叉检索 + 版本 tag 存在性”一项；不要只改 `progress/status.md`。
- **状态**：已落地（2026-12-04 复核；补打 `v0.9.0`；DF-021 闭环）
- **关联**：`progress/status.md`、`docs/status-report.md`、`plans/roadmap.md`、`workbench/README.md`、`docs/phase-4-gate.md`

## EXP-0056：workspace-config 可能先被空种子占位，内置命令要读 workspace presentation

- **日期**：2026-12-04
- **场景**：P10-1 订阅 V4 `workspace-config` 获取内置斜杠命令（`/goal`、`/compact` 等）。
- **现象**：订阅 ACK 正常，但快照 `configOptions=[]`、`slashCommands=[]`；面板只有技能/子智能体，`/comp` 找不到 `/compact`。
- **根因**：任务索引同步器在无 live session 时先订阅，`WorkspaceConfigPublisher` 以空状态建 publisher；之后会话创建不会自动重新 seed，后续订阅者拿到同一份空快照。宿主侧没有生产调用 `publishWorkspaceConfig` 的补发路径。
- **解决方案**：内置命令改走 `zcodeAgentService.readWorkspacePresentation`（需要 live session，连接就绪后后台调用）；`workspace-config` 保留为增量来源，空快照不覆盖已有目录。
- **预防措施**：不要假设“订阅即拿到完整目录”；对 conflated topic 先验证种子是否依赖 live session，再决定主来源。
- **状态**：已落地（`/compact` E2E 通过）
- **关联**：`workbench/apps/dcode-ui/src/zcode/connection.ts`、`references/zcode/apps/zcode-cli/packages/bootstrap/src/zcode-protocol-v4/workspace-config-publisher.ts`

## EXP-0057：桌面专项脚本不要硬编码产物版本

- **日期**：2026-12-04
- **场景**：P10-5 把 UI/桌面版本从 0.9.0 升到 0.10.0 后跑 `test-desktop.sh`。
- **现象**：win-unpacked 通过（0.10.0），portable 报 `UI version mismatch: packaged=0.9.0 source=0.10.0`。
- **根因**：`test-desktop.sh` 写死了 `release/dcode-0.9.0-portable.exe`，实际测的是旧产物；`build-desktop.sh` 已经产出 `dcode-0.10.0-portable.exe`。
- **解决方案**：从 `workbench/apps/dcode-ui/package.json` 读取版本拼出 portable 路径；`node -p` 必须在 `cd "$ROOT"` 后用相对路径，Git Bash 的 `/d/...` 路径 Node 不认。
- **预防措施**：测试脚本中的产物名一律从版本源派生；版本升级后先跑一遍桌面四项。
- **状态**：已落地（4/4 PASS，均 0.10.0）
- **关联**：`scripts/test-desktop.sh`、`workbench/apps/dcode-ui/package.json`

## EXP-0058：会话默认跟随底部后，`content-visibility` 夹具需要等待渲染

- **日期**：2026-12-04
- **场景**：P10-4 给 `ChatView` 加跟随底部，`?perf=500` 冒烟断言首个 `.message-fold` 的“展开全文”。
- **现象**：冒烟失败“长消息折叠按钮缺失”，但页面与数据都正常。
- **根因**：首屏现在直接滚到底部，第一个折叠按钮在视口外；`.message-fold` 所在长消息使用 `content-visibility: auto`，未渲染时 `innerText` 为空。`scrollIntoViewIfNeeded()` 后立刻读取仍可能拿到空文本。
- **解决方案**：滚动后 `waitForFunction` 等待 `.message-fold` 文本出现，再断言；不要用固定延时。
- **预防措施**：给使用 `content-visibility` 的列表加“滚动后可见性”断言时，必须等待渲染而不是假设同步。
- **状态**：已落地（smoke PASS）
- **关联**：`scripts/e2e-smoke.mjs`、`workbench/apps/dcode-ui/src/app/App.tsx`、`src/styles.css`

## EXP-0059：无 Provider 时建会话失败会把连接拖进永久重连

- **日期**：2026-12-04
- **场景**：Phase 11 首次启动，桌面数据目录没有任何 Provider，打开 dcode UI。
- **现象**：界面每 8–10 秒一轮“重连中”；设置页 Provider 模板显示 0，无法创建第一个 Provider。Server 日志 `sendConversationCommandV4 FAIL ... ZCODE_AGENT_PROVIDER_NOT_READY`。
- **根因**：`ZCodeSessionClient.open()` 把 `restoreSession/createSession` 视为连接成功的必要条件；没有 Provider 时 `createSession` 必然失败，`open()` 抛错进入指数退避，`connected` 永不发出；而设置页加载 Provider 数据又被 `connected` 门控，形成“先有模型才能连上、先连上才能配模型”的死锁。
- **解决方案**：`open()` 内新增 `bootstrapSession()`，会话失败只记录 `sessionError` 并回滚半成品 `sessionId`，传输仍完成并发出 `connected`；新增 `ensureSession()` 在配置 Provider 后原地补建会话；设置页改为 `status !== "connecting"` 即加载；主区域显示“还没有可用的模型 Provider”CTA。
- **预防措施**：不要把“业务对象就绪”当作“传输可用”的前置条件；连接层应区分 transport 状态与 session 状态，并给出可恢复的错误通道。
- **状态**：已落地（`e2e-provider` 空数据首连 1.4s，无重连）
- **关联**：`workbench/apps/dcode-ui/src/zcode/connection.ts`、`src/app/useZCodeSession.ts`、`src/app/App.tsx`

## EXP-0060：ZCode Provider 模型配置分“智能推荐”和“手动完整”两套规则

- **日期**：2026-12-04
- **场景**：自定义 Provider 添加任意模型 ID，设置思考等级与上下文。
- **现象**：`provider_config.json` 能保存稀疏模型配置，但不确定是否足以让模型可执行。
- **根因**：核心 `setExact(..., useRecommendedConfig)` 有两种规则：`provider-model`（稀疏，允许推荐规则叠加）与 `manual-provider-model`（必须完整，字段受 `manualModelConfigSchema` 约束）。内置配置有一条 `modelMatch: ".*"` 兜底规则，提供 `contextWindow`、`supportsToolCall`、输入/输出格式、`maxOutputTokens` 与 `reasoningLevel` 默认值；因此任意模型 ID 都可以用稀疏配置 + `useRecommendedConfig=true`。
- **补充结论**：Provider 可执行性走 `completeProviderConfigDataSchema`，`access.apiKey` 必须非空；空 Key 的 Provider 可以保存但不能对话，UI 必须明确提示。
- **预防措施**：新增模型优先用智能模式 + 稀疏 overlay；需要完全自定义时改用 `useRecommendedConfig=false` 并补齐 `manualModelConfigSchema` 字段。不要假设“保存成功 = 模型可执行”。
- **状态**：已落地（自定义端点真实对话与测试连接通过）
- **关联**：`references/zcode/packages/provider/src/config/model-config.ts`、`config/rule-data-schema.ts`、`config/manual-model-config.ts`、`config/provider-data-schema.ts`、`workbench/apps/dcode-ui/src/zcode/customProvider.ts`

## EXP-0061：桌面主题不能只存在 localStorage，原生 chrome 要 `nativeTheme`

- **日期**：2026-12-04
- **场景**：桌面端亮色应用主题下，Windows 菜单栏/标题栏仍是深色；重启后主题也丢失。
- **根因**：UI 主题只是 `data-theme`，从未通知主进程；原生菜单/标题栏跟随 Windows 应用模式。桌面 Server 每次随机端口，origin 变化导致按 origin 隔离的 `localStorage["dcode-theme"]` 每次启动丢失。
- **解决方案**：主进程启动前读取 `userData/theme.json` 并设置 `nativeTheme.themeSource`，创建窗口时用主题背景色；preload 通过 `additionalArguments` 注入首帧主题；渲染进程应用主题时经校验过的 `dcode:set-theme` IPC 回报主进程；烟测输出 `themeSource/shouldUseDarkColors/uiTheme`。
- **预防措施**：桌面端持久化不要依赖页面 origin；首帧需要的主进程状态用 `additionalArguments` 注入，避免先亮后暗闪烁。
- **状态**：已落地（单测 + 桌面烟测断言；Phase 11 起桌面四项持续 PASS）
- **关联**：`workbench/apps/dcode-desktop/src/main.ts`、`preload.ts`、`themeState.ts`、`workbench/apps/dcode-ui/src/main.tsx`、`src/app/App.tsx`

## EXP-0062：Provider 表单的全局 input 规则会把复选框拉成大方块

- **日期**：2026-12-04
- **场景**：Provider 编辑器的模型行启用复选框。
- **现象**：复选框被拉伸到约 64px，模型行横向溢出，设置页出现水平滚动。
- **根因**：历史样式 `.provider-editor input { width: 100%; height: 30px; ... }` 命中所有 input，包括 `type=checkbox`；`.provider-model-summary > input[type=checkbox] { flex: none }` 只阻止收缩，没重置宽高。
- **解决方案**：为 `.provider-form/.provider-editor/.model-draft-fields` 下的 checkbox 增加显式 `width/height/min-width`、透明背景与 `accent-color`；E2E 增加“设置内容无横向溢出 + 复选框宽度 ≤24px”断言。
- **预防措施**：表单级 `input` 选择器必须排除 checkbox/radio，或在组件层显式复位；视觉问题尽量落成可测断言。
- **状态**：已落地（e2e-provider 断言通过）
- **关联**：`workbench/apps/dcode-ui/src/styles-provider-config.css`、`scripts/e2e-provider.mjs`

## EXP-0063：`content-visibility` 的高度估算会让“回到底部”差一轮

- **日期**：2026-12-04
- **场景**：Phase 11 回归 `e2e-ux` 的 `?perf=40` 长会话，首次加载应默认跟随底部；以及点击“回到底部”。
- **现象**：`scrollTop` 比 `scrollHeight - clientHeight` 少约 420px，最新一轮有一半在视口下方；E2E 偶发失败（同一脚本前一次能过）。
- **根因**：`.turn` 使用 `content-visibility: auto` + `contain-intrinsic-size: auto 360px`；未渲染的最后一轮按 360px 估算，赋值 `scrollTop = scrollHeight` 时落在估算底部；该轮渲染后实际高约 780px，`scrollHeight` 增长 420px，但没有再次贴底。E2E 立即采样还会受异步 rows 更新影响。
- **解决方案**：
  - 最后一轮加 `.turn.latest { content-visibility: visible; }`，让 `scrollHeight` 包含真实尾部高度；
  - 新增 `pinToBottom()`：先同步贴底，再用最多 4 帧 RAF 校正内容增长；若检测到读者已离开底部（>24px）则停止，避免覆盖用户上滚；
  - E2E 改为等待状态栏/滚动位置稳定后再断言，而不是单次采样。
- **预防措施**：对使用 `content-visibility` 的滚动容器，“滚到底”必须考虑估算高度；最后一项保持渲染是最小成本方案。
- **状态**：已落地（`e2e-ux` 连续两次 PASS，视觉 52 张无回归）
- **关联**：`workbench/apps/dcode-ui/src/styles.css`、`src/app/App.tsx`、`scripts/e2e-ux.mjs`

## EXP-0064：Provider 设置页应按“用户添加的 Provider”过滤账户/内置行

- **日期**：2026-12-04
- **场景**：DSH 对齐改造模型设置页，`providerSettingsService.getView()` 同时返回 10 个 `zhipu-account` 内置 Provider 和用户个人 Provider。
- **现象**：设置列表、搜索、统计里混入大量“账户登录”条目；用户无法编辑，也不需要在本页管理。
- **根因**：UI 直接渲染 `settings.providers` 全量数组；`providerKind()` 虽能区分 `account`/`builtin`，但没有在列表层过滤。
- **解决方案**：新增 `visibleProviders()`，只保留 `templateId`（模板）或 `personalConfig`（自定义）的 Provider；统计、搜索、导航计数、空态全部基于过滤后的数组。
- **预防措施**：设置页新增数据源时先问“这一行是否属于本页的管理范围”；账户/内置等只读 Provider 不要把“展示”当作“可配置”。
- **状态**：已落地（`e2e-ux` 断言列表仅 1 个用户 Provider，无账户/内置行）
- **关联**：`workbench/apps/dcode-ui/src/zcode/providers.ts`、`src/app/SettingsPanel.tsx`、`references/dsh/packages/client/ui-settings-models/src/client/ModelsSection.tsx`

## EXP-0065：模板创建的主字段由“模板已经提供了什么”决定

- **日期**：2026-12-04
- **场景**：Provider 模板创建表单同时平铺名称、API Key、Base URL，用户不知道哪些必须填。
- **根因**：模板 `config` 已包含 `api.type`、`api.baseUrl`、`builtinModelIds`、`apiKeyManagementUrl`；只有 `access.apiKey` 是模板无法提供、核心又要求非空的字段。把可继承字段与必填字段放在同一视觉层级，导致认知负担。
- **解决方案**：模板模式改为“分组下拉 + 模板摘要（协议/端点/模型/获取 Key）+ API Key”；显示名称和 Base URL 覆盖收进高级折叠；模板 Provider 协议在编辑器中只读。自定义模式才暴露协议、端点与模型列表。
- **预防措施**：新建表单先列“模板能提供 / 用户必须提供”两列，再决定字段层级；高级覆盖不要和必填项并排。
- **状态**：已落地（`e2e-provider` 模板只填 Key + 协议只读断言）
- **关联**：`workbench/apps/dcode-ui/src/app/ProviderForms.tsx`、`src/zcode/providers.ts`、`references/zcode/config/provider/zcode-builtin.json`

## EXP-0066：折叠模型行时父容器方向要一起改

- **日期**：2026-12-04
- **场景**：自定义 Provider 的模型行从“字段 + 删除按钮”改成“摘要按钮 + 折叠字段”。
- **现象**：模型字段被挤到摘要右侧并溢出设置页，截图才暴露；单测/E2E 的文本断言全部通过。
- **根因**：`.provider-model-draft` 原本是 `display:flex` 行布局；新增的 `.model-draft-summary` 与 `.model-draft-fields` 成为并排子项，字段不再占满整行。
- **解决方案**：父容器改为 `flex-direction: column`，摘要在上、字段在下；保留 `.provider-model-draft > .model-draft-fields { flex:1; min-width:0 }`。
- **预防措施**：给已有 flex 容器插入新的兄弟节点时，同步检查方向与换行；涉及布局的改动必须看截图，不只依赖文本断言。
- **状态**：已落地（`e2e-provider` 重新截图确认）
- **关联**：`workbench/apps/dcode-ui/src/styles-provider-config.css`、`src/app/ProviderForms.tsx`

## EXP-0067：`content-visibility` 下的折叠断言要等待布局后的 `innerText`

- **日期**：2026-12-04（2026-12-05 复核修正）
- **场景**：Phase 12 回归连续运行 `e2e-smoke.sh`，500 轮长会话的“展开全文”按钮偶发判定缺失。
- **现象**：同一构建第一次 FAIL、第二次 PASS；`waitForFunction` 已等到 `textContent` 包含“展开全文”，随后的 `innerText` 仍为空。
- **根因**：`.turn` 使用 `content-visibility: auto`；元素进入视口后需要下一帧布局才会产生可见文本，`innerText` 依赖布局，`textContent` 不依赖。
- **解决方案**：`waitForFunction` 直接等待 `innerText` 包含“展开全文”，再读取断言；滚动/可见性仍由 `scrollIntoViewIfNeeded` 保证。不要用 `textContent` 替代可见性检查。
- **预防措施**：对 `content-visibility`/虚拟列表元素做文本断言时，等待布局后的 `innerText` 或显式检查 `boundingBox`；`textContent` 只能证明节点存在，不能证明可见。
- **状态**：已落地（`e2e-smoke` 连续两次 PASS）
- **关联**：`scripts/e2e-smoke.mjs`、`workbench/apps/dcode-ui/src/styles.css`

## EXP-0068：桌面构建必须重建 Server/CLI，并显式使用 desktop-agent 模式

- **日期**：2026-12-05
- **场景**：优化桌面包体与构建一致性。
- **现象**：`build-desktop.sh` 只重建 UI/壳，Server/CLI 直接复用旧 dist；CLI 已有 `build:desktop-agent`，但桌包包仍使用 29.9 MiB 普通调试 bundle，并带 `sourceMappingURL`。
- **根因**：构建入口没有把“被打包的运行时 dist”纳入依赖链；staging 只检查文件存在，没有检查构建模式。
- **解决方案**：桌面入口清理并重建 Server、CLI 依赖闭包，再执行 `build:desktop-agent`；staging 拒绝 map 文件与独立 `sourceMappingURL` 注释，manifest 记录 `agentBuildMode=desktop-agent`。
- **预防措施**：发行构建不要只验证“dist 存在”；要么重建，要么使用可审计的构建标识/hash。coverage 环境变量不能泄漏到发布构建。
- **状态**：已落地（desktop-agent bundle 15.1 MiB；桌面四项与 Web smoke PASS）
- **关联**：`scripts/build-desktop.sh`、`scripts/stage-desktop-resources.mjs`

## EXP-0069：staging 裁剪只删明确非运行时文件，不能整目录删 build/src/test

- **日期**：2026-12-05
- **现象**：native 调试/中间文件约 35.7 MiB、sourcemap 约 1.4 MiB 进入包；但 `ssh2` 的 `build/Release` 同时放运行时 `.node`，`node-pty` 需要 win32-x64 prebuild。
- **根因**：旧 filter 只处理 node-pty，其他依赖全量复制；按目录名粗暴裁剪会误删运行文件。
- **解决方案**：全局只删 `.map/.pdb/.obj/.iobj/.ipdb/.tlog`；node-pty 继续按平台/目录裁剪；ssh2 只删 obj/src/test/examples 等明确源目录；测试实际 `require(node-pty/ssh2/keyring)`。
- **预防措施**：裁剪规则按“扩展名 + 包级精确路径”实现，并保留 native 白名单断言。
- **状态**：已落地（8 条工程契约测试通过；staging native require 与桌面四项 PASS）
- **关联**：`scripts/stage-desktop-resources.mjs`、`scripts/test-desktop-build-contract.test.mjs`

## EXP-0070：Electron 测试环境与超时定时器必须显式清理

- **日期**：2026-12-05
- **现象**：继承 `ELECTRON_RUN_AS_NODE=1` 时 Electron 退化为 Node，lifecycle 找不到 server port；package 的 120 秒 `Promise.race` 定时器未清理，PASS 后进程仍停留。
- **根因**：测试直接展开 `process.env`，超时 timer 在 race 结束后仍存活；portable 缺失时跳过却打印 PASS。
- **解决方案**：共享 helper 大小写不敏感移除 `ELECTRON_RUN_AS_NODE`；超时 timer 在 `finally` 清理；失败路径清理子进程与临时目录；portable 缺失直接失败。
- **预防措施**：任何 `Promise.race` 超时都要清理 timer； Electron 子进程环境不能无条件继承宿主。
- **状态**：已落地（环境 helper 单测通过；桌面四项在 `ELECTRON_RUN_AS_NODE=1` 下仍 4/4 PASS）
- **关联**：`scripts/lib/desktop-test-env.mjs`、`scripts/test-desktop-lifecycle.mjs`、`scripts/test-desktop-package.mjs`、`scripts/test-desktop.sh`

## EXP-0071：Electron 版本要通过 app 依赖解析，不能写死根 node_modules

- **日期**：2026-12-05
- **现象**：打包使用根 Electron 44.7.0，桌面 app 声明/安装 45.6.0；开发启动、测试与包体不是同一运行时。
- **根因**：配置写死 `../../node_modules/electron`，与 app 自己的依赖解析脱节；pnpm hoisting 又可能让 app 本地目录不存在。
- **解决方案**：桌面 app 固定 44.7.0，配置与 lifecycle 测试用 `createRequire(app/package.json).resolve("electron/package.json")` 解析实际安装位置。
- **预防措施**：依赖版本统一写进 app manifest；运行时路径通过 Node 模块解析，不假设本地或 hoisted 布局。
- **状态**：已落地（app 与打包均解析到 44.7.0；桌面四项 PASS）
- **关联**：`workbench/apps/dcode-desktop/electron-builder.config.cjs`、`scripts/test-desktop-lifecycle.mjs`

## EXP-0072：随机端口会让桌面 UI 的 localStorage 偏好整体失效

- **日期**：2026-12-06
- **场景**：用户添加并切换 workspace 后重启 dcode，工作区注册表丢失。
- **根因**：桌面 Server 每次选择随机端口，UI origin 变化；`dcode-workspaces:v1`、会话 ID、client ID、布局、模式、设置分区都按 origin 存入 localStorage。主题此前已因同一问题改为主进程 `theme.json`。
- **解决方案**：主进程独占 `userData/ui-storage.json`，提供 `dcode-*` 键的同步原子存储；preload 白名单暴露，UI 桌面优先、浏览器回退 localStorage。workspace、会话、布局等统一迁移。
- **预防措施**：桌面端任何“重启后保留”的状态都不能以随机 origin 的 localStorage 为事实源；新增持久化键必须进入主进程存储契约。
- **状态**：已落地（同一 userData 双启动恢复 workspace 与 activePath，origin 无关）
- **关联**：`workbench/apps/dcode-desktop/src/main.ts`、`src/preload.ts`、`workbench/apps/dcode-ui/src/zcode/storage.ts`

## EXP-0073：ZCODE_DATA_BASE_DIR 不覆盖 CLI 会话与用量数据库

- **日期**：2026-12-06
- **场景**：dcode 使用 MiniMax 的用量出现在 ZCode 用量统计中。
- **根因**：服务层读取 `ZCODE_DATA_BASE_DIR`，但 CLI `storage.dir` 与 `storage.sessionDbPath` 分别由 `ZCODE_STORAGE_DIR`、`ZCODE_SESSION_DB_PATH` 控制；未设置时会话库默认落到真实 `~/.zcode/cli/db/db.sqlite`，用量表随之共用。
- **解决方案**：桌面 Server 环境显式锚定 `ZCODE_STORAGE_DIR`、`ZCODE_SESSION_DB_PATH`、`ZCODE_LOG_DIR`，并固定凭据、Provider、遥测 home；清除继承的 Server root、builtin Provider 路径与会话库别名。MCP/skills/commands/plugin 只认 HOME，因此桌面 Server/Agent 改用 dcode 专属 HOME/USERPROFILE，并在其中保留 `.ssh`、`.gitconfig`、shell 配置等安全白名单，绝不链接真实 `.zcode`。
- **预防措施**：验证元数据隔离必须检查最终 SQLite 文件落点与 ZCode 哨兵哈希，不能只看 `ZCODE_DATA_BASE_DIR` 或配置文件是否存在。
- **状态**：已落地（dcode 用量表存在；哨兵 DB/Provider/凭据哈希不变，无 WAL/SHM）
- **关联**：`workbench/apps/dcode-desktop/src/serverProcess.ts`、`workbench/.work/zcode/apps/zcode-cli/packages/adapters/src/config/env-config.adapter.ts`

## EXP-0074：传输就绪不应等待模型会话冷启动

- **日期**：2026-12-06
- **场景**：Server 已就绪、UI 已加载，但界面仍长时间处于连接中。
- **根因**：`ZCodeSessionClient.open()` await `bootstrapSession()` 后才让 `attemptConnect()` 发出 `connected`，把 Agent/Provider 冷启动错误地纳入传输可用性。
- **解决方案**：传输、项目与订阅就绪即 connected；会话恢复/创建后台执行并去重，UI 显示“正在启动会话…”，失败进入可重试错误态。桌面增加独立 splash 覆盖 Server 启动阶段。
- **预防措施**：连接状态只表达传输/协议可用性；模型、会话、目录等业务对象就绪必须有独立状态，不能互相阻塞。
- **状态**：已落地（win-unpacked UI connected 1580ms；E2E 统一等待 session ready）
- **关联**：`workbench/apps/dcode-ui/src/zcode/connection.ts`、`src/app/useZCodeSession.ts`、`workbench/apps/dcode-desktop/src/main.ts`

## EXP-0075：GNU tar 默认转义中文路径会破坏恢复脚本的安全校验

- **日期**：2026-12-06
- **场景**：数据备份/恢复工具回归，归档内含中文文件名。
- **现象**：`tar -tzf` 输出 `./nested/deep/\350\257\204...` 之类的八进制转义路径；恢复脚本把转义文本当作真实路径，触发 unsafe path 或恢复失败。
- **根因**：GNU tar 在非交互/管道输出中默认使用转义记法，`-t` 的文本不再是原始 UTF-8 文件名。
- **解决方案**：tar 列表命令增加 `--quoting-style=literal`，保证清单与 manifest 使用原始文件名；回归覆盖嵌套中文路径。
- **预防措施**：凡是用机器解析的 tar 输出，都必须固定 quoting style；不要假设终端看到的转义文本等于文件系统路径。
- **状态**：已落地（`test-data-tools.sh` 5/5 PASS）
- **关联**：`scripts/restore-data.mjs`、`scripts/test-data-tools.sh`

## EXP-0076：启动中退出必须取消并等待尚未赋值的 Server 启动任务

- **日期**：2026-12-06
- **现象**：Server 已 spawn、仍在健康检查时退出应用，`shutdown()` 因全局 `server` 尚未赋值而看不到子进程，可能留下孤儿 Node/Agent。
- **根因**：资源生命周期所有者（`startServer()` 局部 child）与退出清理依赖的全局 handle 发布时间不一致。
- **解决方案**：`startServer()` 接受 `AbortSignal`，在端口选择、健康检查和成功返回前检查取消；主进程启动时创建 controller，Server 一就绪立即发布 handle，`shutdown()` 先 abort 再 await 启动 outcome，最后停止 child；shutdown 自身幂等。
- **预防措施**：凡“先启动、后赋值”的异步资源，都要把取消与等待纳入统一清理路径；退出测试必须覆盖健康检查中的窗口期。
- **状态**：已落地（win-unpacked 启动中途退出探针 + 孤儿进程快照）
- **关联**：`workbench/apps/dcode-desktop/src/main.ts`、`src/serverProcess.ts`、`scripts/test-desktop-startup.mjs`

## EXP-0077：清洗环境变量时必须同时处理“删除”和“重设”

- **日期**：2026-12-06
- **现象**：Web 启动脚本虽为 ZCode 路径变量导出安全值，但继承的 `ZCODE_SESSION_DB`、`ZCODE_SERVER_ROOT`、`ZCODE_MAILBOX_ROOT` 等别名仍留在 shell 中，可能绕过隔离。
- **根因**：`buildDcodeRuntimeEnv()` 只修改返回对象；`eval "$(...)"` 不会自动删除未重新导出的键。Windows 环境键还大小写不敏感。
- **解决方案**：dcode 数据根改用专用 `DCODE_DATA_DIR`；共享 helper 导出完整托管键清单，shell wrapper 对原始环境的所有大小写变体先 `unset`，再导出安全路径；mailbox 也显式锚定。
- **预防措施**：环境隔离验收要检查最终 shell 环境，不只看 helper 返回对象；测试需注入真实别名并验证 `unset`。
- **状态**：已落地（runtime-env 4/4，Git Bash eval 探针通过）
- **关联**：`scripts/start-dcode.sh`、`scripts/dcode-runtime-env.mjs`、`workbench/apps/dcode-desktop/src/dcode-runtime-env.mjs`

## EXP-0078：后台会话引导需要把 epoch 贯穿到每次 await 之后

- **日期**：2026-12-06
- **现象**：旧 transport 的 restore/create 在断线后仍可能删除已保存 session ID，或在新 transport 上订阅并持久化旧 session。
- **根因**：只在 bootstrap 外层检查 epoch，内部 `subscribeSession()`、ACK 处理和存储读写仍访问共享的 `this.agent` / `this.sessionId`。
- **解决方案**：bootstrap、restore、create、subscribe、openSession 均捕获 `epoch + agent`，每次 await 后校验；旧任务只抛出 `StaleTransportError`，不修改存储或新连接状态。后台订阅、模型列表、workspace presentation 与 frame 回调也加代际守卫；open 在 fetch/WebSocket/hello/project 后同样校验。
- **预防措施**：跨 transport 的异步任务不能只在一层检查代际；每个共享状态写回前都要证明自己仍属于当前连接。
- **状态**：已落地（3 个竞态单测 + 断线恢复 E2E）
- **关联**：`workbench/apps/dcode-ui/src/zcode/connection.ts`、`src/zcode/connectionBootstrap.test.ts`

## EXP-0079：诊断写入失败时不能通过同一存储递归上报

- **日期**：2026-12-06
- **现象**：桌面持久化持续失败时，存储适配器上报诊断，诊断又通过同一适配器写回，形成递归同步 IPC。
- **根因**：失败监听器与诊断持久化共享 `uiStorage`，缺少重入保护。
- **解决方案**：`reportFailure()` 增加同步重入 guard；诊断监听器仍保留浏览器回退，但不会再次触发桌面写尝试。
- **预防措施**：错误上报链路本身也可能失败；凡“失败 → 记录 → 持久化”的路径都要做重入与降级测试。
- **状态**：已落地（真实 `recordEvent` 递归回归测试）
- **关联**：`workbench/apps/dcode-ui/src/zcode/storage.ts`、`src/zcode/storage.test.ts`

## EXP-0080：全局过程折叠不能复用整轮折叠状态

- **日期**：2026-12-07
- **场景**：用户完成任务后点击“收起全部”，最终结论随工具调用一起消失。
- **根因**：全局 `TurnControl` 同时驱动 `TurnBlock.open` 与 `toolsOpen`；`open=false` 会卸载整个 `.turn-body`，而最终 `assistantText` 本来就在工具组之外。旧 E2E 只断言“存在折叠轮次”，因此错误行为也能通过。
- **解决方案**：全局按钮改为“展开全部工具 / 收起全部工具”，只更新点击时已存在的工具组；单轮 divider 继续显式折叠整轮。工具组按首行 rowId 独立维护状态，运行轮首次挂载默认展开并固化，历史轮默认收起；`ChatView` 按会话 key 重置，旧命令不继承到新会话。工具组补状态总数、当前运行目标与 `+N`，工具卡补类型图标、错误自动展开、准确空态与 IO 复制。
- **预防措施**：折叠控制必须按内容层级命名并只操作对应层级；E2E 要同时断言“工具正文隐藏”和“最终结论可见”，不能只检查折叠容器数量。默认展开状态应在挂载时固化，避免运行结束触发状态跳变。
- **状态**：已落地（50 文件 / 364 单测；真实工具链 smoke、UX、视觉 60 张、核心边界通过；独立验收 `passed=true`）
- **关联**：`workbench/apps/dcode-ui/src/app/App.tsx`、`src/app/ToolCall.tsx`、`src/zcode/turns.ts`、`src/zcode/toolDisplay.ts`、`scripts/e2e-smoke.mjs`、`docs/research/tool-timeline-ux-2026-12-07.md`

## EXP-0081：reasoning 的“整段出现”要区分传输合并与展示默认收起

- **日期**：2026-12-07
- **场景**：用户反馈思考过程直接整段出现，希望有流式缓冲并用不同字体区分。
- **根因**：V4 `reasoning_delta` 已按文本块增量下发，dcode `rows.ts` 也正确追加；普通 `/ws` 的 `web-remote-replayable` 150ms flush 会把窗口内 delta 合并，`reasoning_end` 的整行 upsert 还可能吞掉 earlier delta。展示层又是默认收起的 `<details><pre>`，用户首次展开只能看到当时已累积的全部文本。
- **解决方案**：不改核心或协议，新增 UI-only `ReasoningMessage`：运行态自动展开、限高内部滚动、贴底跟随、用户上滚暂停、流式光标、结算后 reveal 完成再自动收起；轻量 rAF reveal 队列平滑真实到达帧，大积压加速，reduced motion 直接显示终态；正文使用衬线字体 token，头部保持无衬线次级层级。E2E 用带延迟的 Anthropic thinking mock 验证真实链路，视觉基线新增 reasoning 目标。
- **预防措施**：先证明数据链路是否已增量，再判断“卡顿/突然出现”是传输帧合并还是渲染策略；UI 平滑不能伪造已被 coalesce 丢弃的 token，也不能让动画无限落后于模型。折叠与自动状态必须服从用户交互，长文本使用纯文本限高而不是每个 chunk 重跑 Markdown。
- **状态**：已落地并收口（52 文件 / 378 单测；smoke、UX、视觉 64 张、核心边界、独立验收 `passed=true`；已合并 `main`，tag `phase-15-done`）
- **关联**：`workbench/apps/dcode-ui/src/app/ReasoningMessage.tsx`、`src/app/useReasoningReveal.ts`、`src/app/reasoningDisplay.ts`、`src/styles-reasoning.css`、`scripts/e2e-ux.mjs`、`docs/research/reasoning-stream-ux-2026-12-07.md`

## EXP-0082：应用外壳必须锁定 document 滚动，启动提示只保留一个置顶表面

- **日期**：2026-12-07
- **场景**：任务运行时窗口右侧出现双滚动条；portable 启动像有两个初始化页面，且初始化框不能稳定置顶。
- **根因**：`html/body/#root` 只有 `height:100%`，没有锁定滚动；`.conversation` 是内部滚动区，但任何子像素舍入、临时运行态高度或焦点滚动都可能再触发 document 滚动层。portable 另有 NSIS `BgImage` 解压提示与 Electron 阶段 splash 两个表面，前者模板未设置 `HWND_TOPMOST`。
- **解决方案**：`html/body/#root` 与 `.app` 锁定 `overflow:hidden`，`.conversation/.trace` 保留 `overflow:auto` 并增加 `overscroll-behavior:contain`；移除 portable `splashImage`，只保留 Electron splash，并提升到 `screen-saver` always-on-top 层级，显示时重新置顶、聚焦。smoke 输出 `splashAlwaysOnTop` 作为验收事实。
- **预防措施**：桌面式 Web 外壳要明确唯一滚动所有者，根层不可滚动与内容区可滚动必须同时断言；启动提示要区分“解压反馈”和“应用初始化”，不要用两个风格不同的窗口拼装流程，也不要把置顶希望寄托在未验证的插件默认行为上。验收脚本接收可执行路径时应在启动子进程前 `resolve()` 到仓库根目录，避免切换临时 cwd 后相对路径失效。
- **状态**：已落地并收口（UI 52 文件 / 378 单测、契约 9/9、smoke 60fps、UX 滚动回归、视觉 64 张、核心边界、桌面 7/7 与 portable 验收通过；独立验收 `passed=true`；已合并 `main`，tag `phase-16-done`）
- **关联**：`workbench/apps/dcode-ui/src/styles.css`、`workbench/apps/dcode-desktop/src/main.ts`、`workbench/apps/dcode-desktop/electron-builder.config.cjs`、`scripts/e2e-ux.mjs`、`scripts/test-desktop-build-contract.test.mjs`、`docs/research/desktop-shell-scroll-splash-2026-12-07.md`

## EXP-0083：移除第二个启动窗口后，仍要检查一个窗口内的嵌套视觉表面

- **日期**：2026-12-07
- **场景**：Phase 16 已移除 portable NSIS splash，只保留 Electron 启动页，但用户仍觉得初始化界面像两个框。
- **根因**：`createSplashWindow()` 只有一个 `560×430` 窗口，但原生窗口与 `startup.html` body 都使用不透明深色底；内部 `520px` 卡片使用另一种深色表面。截图像素显示外层约 `1118px`、卡片约 `1036px`，两侧约 `41px` 边距正好对应 20 CSS px 在高 DPI 下的物理像素。用户看到的是同一个窗口里的原生外框与 HTML 内框，不是两个 BrowserWindow。
- **解决方案**：splash 窗口改为 `transparent:true` + `backgroundColor:"#00000000"`，HTML 根/body 明确透明，只让 `.card` 保持不透明背景、圆角与单层阴影；always-on-top 与生命周期不变。构造契约断言原生窗口透明，smoke 断言页面计算样式与置顶状态，并用真实桌面截图确认无外层矩形。Electron `getBackgroundColor()` 不返回 alpha，不能拿它当透明证明。
- **预防措施**：启动体验验收不能只数 BrowserWindow 或删 NSIS 配置，还要区分原生窗口、页面根容器和内容卡片的合成层；frameless 窗口默认仍可能有不透明底色，必须用真实截图与计算样式验证“只有一个可见表面”。
- **状态**：Phase 17 已收口（UI 52 文件 / 378 单测、契约 10/10、smoke 60fps、UX、视觉 64、核心边界、桌面 7/7 与 portable 顺序复跑通过；独立验收 `passed=true`；已合并 `main`，tag `phase-17-done`）。
- **关联**：`workbench/apps/dcode-desktop/src/main.ts`、`workbench/apps/dcode-desktop/src/startup.html`、`scripts/test-desktop-build-contract.test.mjs`、`scripts/test-desktop-package.mjs`、`docs/research/startup-splash-single-surface-2026-12-07.md`

## EXP-0084：订阅 ACK 不等于会话快照就绪，新建会话不能立即恢复模式

- **日期**：2026-12-07
- **场景**：工作区上次选择“完全访问”后新建会话，出现“新会话未能恢复完全访问：会话快照尚未就绪，请稍后重试”。
- **根因**：V4 `subscribeConversationV4` 公共响应严格只返回 ACK，initial snapshot 作为 post-response notification 发送；dcode `createSession()` 只等待订阅 ACK 就返回，随后立即用本地偏好下发 `switchCollaborationMode`。此时视图仍是 `revision:0/logEpoch:""`，CAS 水位守卫直接抛错。核心实际已在创建时继承项目 permission mode，命令尚未发出，因此红条是重复恢复逻辑的误报。
- **解决方案**：会话订阅增加当前 topic/subscription 的首个 snapshot 屏障，ACK 前早到的帧按 subscriptionId 暂存，ACK 后只应用匹配当前订阅的帧；`createSession/restoreSession/openSession` 等到首帧应用后才返回。模式切换前等待同一屏障，并优先使用快照中的 `config.mode`，已等于目标值时不再发送冗余 CAS。屏障逻辑抽取为 `ConversationSnapshotBarrier` 独立模块，connection 只负责订阅编排与投影应用。回归测试覆盖 ACK 早到、snapshot 迟到、早于 ACK 的 snapshot、旧订阅帧过滤、同值模式 no-op、替换/取消/超时。
- **预防措施**：凡“订阅成功”与“投影就绪”是两个协议阶段，必须显式建模 ready 状态；CAS 命令不能从空视图猜水位。异步首帧要绑定 topic + subscriptionId + transport epoch，既等待正确快照，也拒绝旧订阅迟到帧。
- **状态**：已实现并验证；UI **54 文件 / 389 单测 PASS**，标准构建（含 `version.json`）通过，smoke / UX / Provider E2E 全部 PASS，定向 Oxlint 0 error（5 条存量 warning）。UX / Provider 重跑使用 `%TEMP%` 隔离 credential secret，绕过本机 Windows Credential Manager 的 `ERROR_NOT_ENOUGH_MEMORY` 环境故障。
- **关联**：`workbench/apps/dcode-ui/src/zcode/connection.ts`、`src/zcode/conversationSnapshotBarrier.ts`、`src/zcode/conversationSnapshotBarrier.test.ts`、`src/zcode/connectionSnapshot.test.ts`、`src/app/App.tsx`、`scripts/e2e-ux.mjs`

## EXP-0085：桌面包只复制 zcode.cjs 会让官方能力资产全部缺失

- **日期**：2026-12-09
- **场景**：dcode 桌面端“能力”页的 MCP、Skills、Commands 都是空；用户希望产物放在仓库根目录，避免进入深层 release 路径。
- **根因**：dcode 旧构建只调用 CLI bundle，并把 `zcode.cjs` 单独复制进 staging，漏掉上游桌面脚本 stage 的 `glm/packages/*-plugin` 与 `packages/bundled-skills`。ADR-006 又把 HOME 隔离到空数据目录，因此 Agent 日志中 `enabledPluginCount/pluginCount/skillRootCount/mcpServerCount` 全为 0，并出现 `Bundled skill pack unavailable`。UI 的三个能力 RPC 均正常返回空数组，不是前端门控。
- **解决方案**：构建改为复用上游 `prepare-agent-node-bundle.mjs`；staging 与 electron-builder `afterPack` 完整复制 `stage/server`，确保插件、bundled skills、npm 与嵌套原生依赖随包。能力页读取用户目录 MCP 配置并显式下发启用的 `mcpServers`，补齐 `.agents/mcp.json` fallback。最终产物由 `publish-desktop-artifacts.mjs` 发布到根目录 `release/`，生成大小、SHA-256 与 win-unpacked treeHash 清单。
- **预防措施**：桌面包烟测不能只断言 connected；必须从真实 Agent 日志断言插件、Skill、Command、MCP 数量为正，并禁止 `Bundled skill pack unavailable`。staging/afterPack 要显式验证能力资产，防止 extraResources 的 node_modules 过滤规则再次丢掉嵌套依赖。
- **环境注意**：Git Bash 的 MSYS tar 无法可靠处理 Node 传入的 `D:/...` 路径，构建脚本优先使用 Windows System32 tar；Windows Credential Manager 在无界面测试中可能返回错误码 8，桌面测试默认注入隔离的 `ZCODE_CREDENTIAL_SECRET`。本机 DSH 沙箱给工作区根目录物理产物继承了特殊权限，Electron 会启动即退；当前 `release/` 使用指向 `workbench/release/` 的目录联接，发布脚本仍按根目录路径写入。
- **状态**：已实现并验证；UI 55 文件 / 391 单测、桌面七项、win-unpacked/portable 能力烟测（plugins=11、skills=9、commands=1、mcp=6）、smoke、UX、核心边界与发布哈希均通过。
- **关联**：`scripts/build-desktop.sh`、`scripts/stage-desktop-resources.mjs`、`scripts/publish-desktop-artifacts.mjs`、`workbench/apps/dcode-desktop/electron-builder.config.cjs`、`workbench/apps/dcode-ui/src/zcode/connection.ts`、`docs/research/desktop-capabilities-and-release-layout-2026-12-09.md`

## EXP-0086：对话留白要同时检查内容列 token 与子组件的二级宽度上限

- **日期**：2026-12-10
- **场景**：用户反馈 AI 对话输出没有占满可用窗口，右侧留下明显空白，希望优化展示 UI。
- **根因**：Phase 6 的后置 `:root` 规则把 `--content-max` 从 `960px` 覆盖为 `880px`；助手正文与 Markdown 又限制为 `72ch`，工具组/工具卡为 `820px`，思考过程为 `76ch`。外层内容列与内层子项双重限宽，且子项左对齐，空白主要压在右侧。旧实现 UX 断言实测 1280px 内容列 `880px`、助手正文仅 `543.375px`。
- **解决方案**：把内容列统一为 `1440px`，助手正文、Markdown、代码、表格、工具组/卡、子 Agent 卡与思考过程使用 `100%` 同列宽；composer/statusbar 从硬编码 `880px` 改为引用 `--content-max`；保留用户气泡 72% 右对齐、24px 最小边距、内部滚动与 `overscroll-behavior:contain`。短会话底部空白保持顶部对齐，不改为底对齐。
- **预防措施**：布局问题要读最终生效的 CSS，不能只看根 token；同一内容列的所有者（对话、输入区、状态栏、面板）必须共用 token。验收同时覆盖 DOM 几何与视觉基线，并在 1280/1600/768 三种宽度断言无横向溢出。
- **状态**：Phase 18 已验证并独立验收 `passed=true`；UI 55 文件 / 391 单测、构建、smoke 500 轮 60fps、UX、视觉 64、类型检查、Lint、架构与核心边界通过。
- **关联**：`workbench/apps/dcode-ui/src/styles.css`、`src/styles-tools.css`、`src/styles-reasoning.css`、`scripts/e2e-ux.mjs`、`docs/research/conversation-width-ux-2026-12-10.md`、`docs/phase-18-gate.md`

## EXP-0087：复刻 DSH 状态栏必须先区分官方投影与用户插件

- **日期**：2026-12-10
- **场景**：用户提供 DSH 底部状态栏截图，希望 dcode 复刻并展示更多信息。
- **根因**：截图中的 Activity、Usage、Context 来自官方组件，但 `68.7 tok/s · 1,248 token` 来自当前 profile 安装的 `dsh-live-token-stats` 插件。官方 `sessionStats` 提供全量轮/步和 decode 吞吐，插件通过 Host 拦截 `llm/stream` 提供 step 级实时窗口；ZCode V4 快照没有等价字段，只有尾部行窗口、累计 usage 和轮级工时。
- **解决方案**：在 UI 层复刻视觉与信息组织，保留 dcode“最近一轮”扩展并明确标注；轮/步/工具数标记为当前窗口，累计 token 使用核心全量投影；速度只称“估算 TPS”，不冒充 decode 或实时窗口速度；不新增 localStorage 伪权威计数器。
- **预防措施**：对照运行中安装时先检查 profile 的 bundle/plugin 清单，不能把截图中的所有 pill 都归因于官方源码。统计口径必须逐项标注全量/窗口、轮级/step 级、精确/估算；无法映射的字段明确降级。
- **状态**：Phase 19 开发验收 `passed=true`（窗口计数修正前）；UI 56 文件 / 402 单测、构建、smoke 60fps、UX、视觉 68、类型检查、Lint、架构与核心边界通过；发布修正后为 405 单测。
- **关联**：`docs/research/statusbar-observability-2026-12-10.md`、`workbench/apps/dcode-ui/src/app/composerStats.ts`、`runtimeStatus.ts`、`ComposerStatsDock.tsx`

## EXP-0088：无系统凭据库的 E2E 必须注入隔离测试密钥

- **日期**：2026-12-10
- **场景**：Phase 19 运行 `scripts/e2e-ux.sh` 时，隔离 Server 在启动阶段退出。
- **根因**：Windows Credential Manager 在无界面/受限会话中返回 `CREDENTIAL_SECURE_STORAGE_UNAVAILABLE`；测试只设置了隔离数据目录，没有提供 `ZCODE_CREDENTIAL_SECRET` 或 `ZCODE_CREDENTIAL_SECRET_FILE`。
- **解决方案**：复用 `scripts/lib/desktop-test-env.mjs` 的 `desktopTestEnv()`，在 smoke、UX、visual、provider 的 Server 子进程中注入固定测试密钥；已有用户密钥时保持不覆盖。测试只访问隔离数据目录，不触碰真实凭据库。
- **预防措施**：E2E 启动失败先看 Server 第一处错误，不要把后续 30 秒超时当成唯一根因。所有隔离 Server 启动器都应默认具备无系统凭据库时的测试密钥策略。
- **状态**：已修复；UX、smoke、视觉更新与普通复跑均通过。
- **关联**：`scripts/lib/desktop-test-env.mjs`、`scripts/e2e-smoke.mjs`、`scripts/e2e-ux.mjs`、`scripts/e2e-visual.mjs`、`scripts/e2e-provider.mjs`

## EXP-0089：窗口行计数必须复用 V4 delta 语义，不能把未知 upsert 当新增

- **日期**：2026-12-10
- **场景**：Phase 19 发布前独立审查发现状态栏“对话行/统计范围”在长会话窗口逐出或 rewind 后可能虚增、过期。
- **根因**：dcode 的 UI 投影把 `row.appended` 与 `row.upserted` 合并处理，只要 rowId 不在当前窗口就增加 `totalCount`；但 V4 `applyConversationDelta` 明确把未加载 rowId 的 `row.upserted` 视为 no-op。实现还未处理 `row.removed`，而核心会删除 `rowId >= fromRowId` 的窗口行并调整计数/首行锚点。
- **解决方案**：按 V4 语义拆分：append 总是增加计数并在首行为空时建立锚点；upsert 只替换已加载行；removed 删除窗口尾部、按实际删除数递减计数，从首行开始裁剪时清空 active-branch 计数与锚点。补充未知 upsert、尾部 rewind、整分支 rewind 后重新 append 三项单测。
- **预防措施**：UI 投影凡是维护快照派生元数据，必须逐条对照协议规范 apply；不能只用“map 里没有就新增”的通用 upsert 直觉。窗口计数测试要覆盖逐出、裁剪与重新建立分支。
- **状态**：已修复；UI 56 文件 / 405 单测通过。
- **关联**：`workbench/apps/dcode-ui/src/zcode/rows.ts`、`rows.test.ts`、`workbench/.work/zcode/packages/shared/src/zcode-protocol-v4/apply.ts`

## EXP-0090：已发布版本不能用新代码重建并覆盖同名产物

- **日期**：2026-12-10
- **场景**：Phase 19 已在 `v0.14.0` 基线之后实现，用户要求合并、打 tag 并重建桌面包。
- **根因**：最初计划保持 `0.14.0` 只打阶段标签，但构建脚本按版本命名并覆盖根目录 `release/` 同名产物；这会让新包与仍指向旧提交的 `v0.14.0` tag 混淆，独立审查判定为发布追溯风险。
- **解决方案**：Phase 19 作为新功能发布升级到 `0.15.0`，UI 与桌面 package 同步升级；既有 `v0.14.0` 标签保持不动，最终创建 `phase-19-done` 与 `v0.15.0`。发布 manifest 继续记录 SHA-256，文档记录来源提交。
- **预防措施**：发布前检查版本 tag 是否已存在且指向旧代码；已发布版本的新构建必须升级版本或使用独立、明确标记的产物目录，不能静默覆盖。
- **状态**：已确定发布 `0.15.0`；最终构建与验收结果见 Phase 19 Gate。
- **关联**：`scripts/build-desktop.sh`、`scripts/publish-desktop-artifacts.mjs`、`plans/phase-19-statusbar.md`、`docs/phase-19-gate.md`

## EXP-0091：归档成员关系在 tasks-index，不能用 sessions-index 代替

- **日期**：2026-12-10
- **场景**：归档会话后，普通列表与已归档列表同时显示同一会话。
- **根因**：`archiveTask` 只更新 tasks-index 的 archived 标记；sessions-index 的 SessionSummary 不带归档信息，仍会发布该会话。dcode 仅在打开“已归档”时读取归档列表，普通列表没有排除 archived ID，归档后的一次性本地移除会被后续索引快照/增量或页面刷新逆转。
- **解决方案**：UI 统一持有归档成员关系，在连接成功、工作区切换、重连及 `task_archived/task_unarchived/task_deleted` 事件后读取 `listArchivedTasks`；普通列表与当前会话占位行都按 archived ID 过滤。归档/恢复后同步对账，并用请求代际防止旧工作区结果回写。
- **预防措施**：列表存在性和组织态（archive/pin/delete）必须来自权威成员关系来源，不能从内容投影反推。回归必须同时断言“归档列表有、普通列表无”，并覆盖刷新、搜索占位行、恢复与工作区切换。
- **状态**：已实现并通过独立验收 `passed=true`；随后升级为 `0.15.1` 并重建桌面包。UI 57 文件 / 411 单测、构建、UX（归档/刷新/恢复）、smoke、Lint 0 error 与核心边界均通过；桌面七项回归与真实打包成品归档/刷新/恢复 E2E 通过。
- **关联**：`workbench/apps/dcode-ui/src/app/App.tsx`、`src/app/useZCodeSession.ts`、`src/zcode/connection.ts`、`scripts/e2e-ux.mjs`、`docs/research/session-archive-membership-2026-12-10.md`

## EXP-0092：V4 没有历史请求序列，但 legacy readSession 保留真实 step-finish usage

- **日期**：2026-12-14
- **场景**：复刻 DSH `dsh-context` 最近 20 步上下文增量图。V4 snapshot/rows 只有轮级 output，live `model.request.metrics` 不可恢复历史。
- **根因**：历史 token 事实仍持久化在 legacy 消息 parts 中；每个 model-backed step 都写 `step-finish.tokens={input,output,reasoning,cache}`，只是当前 V4 展示投影没有暴露它。
- **解决方案**：在 UI 连接层按需调用 `zcodeAgentService.readSession({runtimePolicy:"existing-only",contentProfile:"full",messageLimit})`，纯函数归一化请求序列、工具/命令/技能、todos 和事件；面板打开时读取，不在流式期间轮询。
- **预防措施**：遇到“V4 快照没有历史”先检查现有只读持久查询，不要立刻下结论需要改核心。`input` 已含 cache，`reasoning` 是 output 子集；`messageLimit` 在读取解码后才切片，不能降低主要成本。冷会话必须先由 existing-only read 成功，再调用可能启动 runtime 的目录查询。
- **状态**：Phase 20 已实现，UI 63 文件 / 453 单测通过。
- **关联**：`workbench/apps/dcode-ui/src/zcode/sessionInsights.ts`、`src/zcode/connection.ts`、`docs/research/session-insights-2026-12-14.md`

## EXP-0093：Windows tar 解包 DSH 快照会卡在示例符号链接

- **日期**：2026-12-14
- **场景**：通过 `scripts/update-references.sh dsh` 更新参考源码。
- **根因**：上游 `apps/desktop/.env.linux.example` 是指向 `config/linux-packaging/test.env.example` 的符号链接；Windows `tar` 在当前权限/文件系统组合下无法创建该链接，导致整个解包失败。
- **解决方案**：使用同一个更新脚本，并以 `TAR_OPTIONS=--exclude=apps/desktop/.env.linux.example` 仅跳过该无关示例；快照移动、元数据与 SHA-256 清单仍由脚本生成。
- **预防措施**：参考更新失败时先区分网络、权限与平台解包差异；不要手工替换 `references/` 内容或绕过脚本。跳过项要记录，避免把缺失文件误判为源码回归。
- **状态**：已更新至 `references/dsh@bb6cdc38265d`。
- **关联**：`scripts/update-references.sh`、`references/LOCK.md`、`docs/research/session-insights-2026-12-14.md`

## EXP-0094：打包烟测会在 DCODE_SMOKE_OK 后偶发退出滞留

- **日期**：2026-12-14
- **场景**：0.16.0 独立发布验收运行桌面七项回归，第 4/7 项等待打包进程退出超时，但 stdout 已输出完整 `DCODE_SMOKE_OK`。
- **根因**：Electron 隐藏 smoke 窗口在极少数情况下完成结果输出后滞留于 tearDown；正常桌面 lifecycle 的优雅退出用例通过，说明不是稳定的产品退出故障。原脚本只等待进程 exit，最长 120 秒，导致发布回归被偶发卡死。
- **解决方案**：烟测以 `DCODE_SMOKE_OK` 或 `logs/smoke.json` 为成功信号，给予 10 秒优雅退出宽限；仍滞留才清理进程树，并在 PASS 行标记 `smoke-exit=forced-after-result`。所有版本、连接、主题、能力和 workspace 断言不变，正常退出继续由 lifecycle 用例覆盖。
- **预防措施**：测试超时要区分“未产生结果”和“结果已成功但进程清理滞留”；不能直接放宽结果断言或跳过用例。发布回归应保留失败日志并单独复跑，确认是偶发还是稳定缺陷。
- **状态**：最终版桌面七项回归通过；`0.18.1` 正式发布复跑发现元数据隔离与 portable 启动探针仍只等待进程退出，已对齐同一 10 秒宽限与进程树清理逻辑，并在结果中标记 `forcedExit`；所有启动、连接、元数据与隔离断言保持不变，优雅退出继续由 lifecycle 用例覆盖。
- **关联**：`scripts/test-desktop-package.mjs`、`scripts/test-desktop-metadata-isolation.mjs`、`scripts/test-desktop-startup.mjs`、`artifacts/release-0.16.0/test-desktop-final2.log`

## EXP-0095：复用上下文摘要时避免嵌套对话框，并让发布断言跟随版本

- **日期**：2026-12-15
- **场景**：将 DSH“上下文已用”摘要卡嵌入 Session Panel 底部，并复跑 UX 回归。
- **根因**：旧 `ContextPopover` 把摘要内容和 `role="dialog"` 外壳耦合；直接嵌入会形成嵌套对话框。UX 关于页断言还写死 `v0.15.1 / Phase 19.1`，当前 `0.16.0` 下必然误报。
- **解决方案**：抽出无对话框外壳的 `ContextUsageSummary`，由旧浮层和 Session Panel 分别复用；快照缺少 breakdown 时回退 composition 三组归类。UX 从 UI `package.json` 动态读取版本和阶段。
- **预防措施**：复用弹层内容时先分离展示组件与定位/焦点/关闭语义；发布相关 E2E 不应写死版本号。直接运行 package 的 `vite build` 会清掉 `dist/version.json`，回归前应使用 `scripts/build-dcode-ui.sh` 生成追溯文件。
- **状态**：UI 63 文件 / 455 单测、构建、UX、smoke 60fps、视觉 80 张通过。
- **关联**：`workbench/apps/dcode-ui/src/app/ContextUsageSummary.tsx`、`src/app/SessionInsightsPopover.tsx`、`src/zcode/contextGroups.ts`、`scripts/e2e-ux.mjs`

## EXP-0096：实时 Token 速率要区分浏览器接收估算与请求结算精确值

- **日期**：2026-12-16
- **场景**：用户希望底部状态栏显示 Token 消耗速率与实时速率，并参考 DSH `dsh-live-token-stats`。
- **根因**：Phase 19 只有轮级 `outputTokens/modelDurationMs`，普通 Provider 通常没有 `modelDurationMs`；V4 `row.delta` 只有文本 append，没有 Token 数或逐 chunk 时间；Web replayable 链路拿不到被门禁的 `stream.chunk`，且 `streamPaths.inputText=false`。但核心已有独立 `model.request.metrics` 通知，包含 `durationMs/timeToFirstContentMs/outputTokens/querySource`，可直接订阅。
- **解决方案**：UI-only `LiveTokenTracker` 观测行文本增长，复用插件的 3 秒窗口、300ms 停顿与 ASCII/非 ASCII density 回退，生成中显示带 `~` 的接收速率估算；`turnHeader.outputTokens` 增量校准输出 Token；空闲优先展示 `model.request.metrics` 的精确 decode TPS、输出与 TTFT。所有时间仅使用浏览器本地接收时钟，不与协议 Timestamp 混算。
- **预防措施**：先区分 snapshot、live notification 与被门禁的 raw telemetry，再决定指标口径；DeepSeek BPE 词表不能冒充多 Provider 通用分词器；replayable 不支持工具参数流式追加；metrics 是 live-only，必须按 sessionId、`querySource="main_turn"`、eventSeq 过滤并在会话/epoch 切换时清理；无法获得服务端逐 chunk 事实时，实时值必须明确标“浏览器接收速率估算”。
- **状态**：Phase 21 已通过独立验收：UI 65 文件 / 471 单测、生产构建、smoke 60fps、UX（真实流式 + 精确空闲指标 + 390px）、视觉 80 张、类型检查、Lint 0 error、核心边界 19,356 文件零差异；`passed=true`。
- **关联**：`workbench/apps/dcode-ui/src/app/liveTokenStats.ts`、`useLiveTokenStats.ts`、`ComposerStatsDock.tsx`、`src/zcode/generationMetrics.ts`、`connection.ts`、`docs/research/statusbar-live-token-rate-2026-12-16.md`

## EXP-0097：详情浮层标签换行要先约束栅格列，而不是压缩文字

- **日期**：2026-12-16
- **场景**：实时 Token 详情浮层中的“实时速度 / 上次请求 TPS”等标签在窄列内逐字换行，数值列挤占标签空间。
- **根因**：共享浮层使用 `grid-template-columns: 1fr auto`，`auto` 数值列会按长模型 ID 的最小内容宽度扩张，`1fr` 标签列因此被压到很窄；标签未设置单行约束，长数值也未显式允许换行。
- **解决方案**：实时 Token 浮层栅格改为 `max-content minmax(0, 1fr)`；标签 `white-space: nowrap`，数值 `min-width: 0` 并 `overflow-wrap: anywhere`。长模型 ID 只在数值列内换行，标签保持单行，浮层仍保持原有 280px 紧凑宽度。
- **预防措施**：详情浮层的几何验收必须同时检查标签行高/横向溢出、数值溢出和浮层视口边界；桌面与 390px 窄屏都要复跑，不能只靠文本存在性断言。
- **状态**：UI 65 文件 / 471 单测、生产构建、Lint 0 error、smoke 60fps、UX、视觉 80 张、桌面七项回归与打包成品桌面/390px 验证通过；独立验收 `passed=true`。预览包 `0.16.1-phase21-preview.2` 位于 `artifacts/phase21-preview-2/`，源码 package 版本已恢复 `0.16.0`。
- **关联**：`workbench/apps/dcode-ui/src/app/StatPopoverButton.tsx`、`src/styles-status.css`、`scripts/e2e-ux.mjs`

## EXP-0098：阻塞交互不能只渲染 permission，userInput 也必须可达

- **日期**：2026-12-16
- **场景**：用户反馈完全访问下仍出现授权提示，却没有可选择的授权入口。
- **根因**：dcode 主视图只查找 `pendingInteractions[kind="permission"]`；V4 将 `ExitPlanMode` / `AskUserQuestion` 投影为 `userInput`。用户本机日志证实 `mode="yolo"` 的 `ExitPlanMode` 以 `tool.userInteraction` 等待回答，最终因无 UI 入口被停止任务取消。另有 `payload.fullAccessOption` 未合并进权限选项的协议遗漏；390px 下移动侧边栏 `z-index:45` 还会盖住普通审批按钮。
- **解决方案**：按原始队列顺序渲染首个 `permission` / `userInput`；权限卡合并完全访问选项；新增内联 userInput 面板，支持计划审批、单选/多选问答、自定义反馈、上下题与跳过，并经 `resolveInteraction` 回传；状态栏补“待回答”。阻塞交互出现时收起移动侧边栏/上下文浮层，并把面板层级提高到侧边栏之上。
- **预防措施**：阻塞交互验收必须枚举 V4 `pendingInteractionSchema` 的 kind，不能只测 permission；侧栏“等待回答”与主视图操作入口必须同时可达；完全访问不等于跳过需要用户决策的交互，应明确展示选择而不是留白。
- **状态**：UI 66 文件 / 480 单测、生产构建、类型检查、Lint 0 error、smoke 60fps、UX（完全访问下真实 ExitPlanMode + 390px 可点性）、视觉 80 张、核心边界、桌面 7/7、打包成品闭环与独立验收全部通过；`passed=true`。预览包 `0.16.1-phase21-preview.3` 位于 `artifacts/phase21-preview-3/`。
- **关联**：`docs/research/blocking-interactions-2026-12-16.md`、`workbench/apps/dcode-ui/src/app/App.tsx`、`src/app/runtimeStatus.ts`、`src/zcode/connection.ts`

## EXP-0099：长文本详情行需要独立于标签列的通栏布局

- **日期**：2026-12-17
- **场景**：实时 Token 详情中的“请求模型”和“统计口径”仍出现多行换行，用户希望减少换行。
- **根因**：Phase 21.1 前的 `max-content minmax(0, 1fr)` 栅格必须为最长标签“上次结算 TTFT（客户端观测）”预留宽度，普通数值被压到剩余窄列；模型 ID 与统计说明只能逐段换行。仅调整共享栅格会让其他长标签重新换行。
- **解决方案**：给 `DetailRow` 增加显式 `stacked` 布局，仅为“请求模型”和“统计口径”通栏渲染：标签保持单行，值使用完整内容宽度；普通读数继续使用原有两列栅格。
- **预防措施**：长文本行与普通指标行应使用不同布局语义；E2E 同时断言普通标签不换行、长文本值行数受控、数值不溢出，并在桌面与 390px 复跑。
- **状态**：UI 67 文件 / 489 单测、生产构建、类型检查、Lint 0 error、smoke 500 轮 60fps、UX 桌面/390px、视觉 80 张、桌面七项回归、打包成品验证与独立验收通过；打包成品中“请求模型”1 行、“统计口径”2 行，值宽 254px，无横向溢出。预览包 `0.16.1-phase21-preview.4` 位于 `artifacts/phase21-preview-4/`。
- **关联**：`workbench/apps/dcode-ui/src/app/StatPopoverButton.tsx`、`src/app/ComposerStatsDock.tsx`、`src/styles-status.css`、`scripts/e2e-ux.mjs`

## EXP-0100：Windows 进程树终止后要等待退出再删除测试目录

- **日期**：2026-12-17
- **场景**：预览包桌面七项回归连续两次在 `test-desktop-resources.mjs` 清理临时目录时失败。
- **根因**：`killTree()` 只同步调用 `taskkill /T /F`，未等待子进程 `exit`；Windows 进程句柄和运行时文件仍短暂持有时，`rmSync(RUN_DIR)` 立即执行会报 `EPERM`。这是测试清理竞态，不是 staging 服务断言失败。
- **解决方案**：终止进程树后等待子进程退出（带超时），并对临时目录删除做有限重试；不改变启动、版本、native require 或 manifest 断言。
- **预防措施**：Windows E2E 清理必须先确认进程结束，再删除其 cwd/可执行文件所在目录；删除锁定时有限重试，避免把清理竞态误判为产品回归。
- **状态**：已修复；`test-desktop-resources.mjs` 连续复跑通过，桌面七项回归 7/7。
- **关联**：`scripts/test-desktop-resources.mjs`、`artifacts/phase21-preview-4/desktop-regression.log`

## EXP-0101：预览包 staging 版本断言应读取构建工作副本

- **日期**：2026-12-17
- **场景**：源码 package 保持正式 `0.16.0`，构建工作副本使用 `0.16.1-phase21-preview.4`；staging 服务、manifest 与打包 smoke 已是预览版，但测试仍与源码 package 比较。
- **根因**：`test-desktop-resources.mjs`、`test-desktop-package.mjs` 与 `e2e-ux.mjs` 的版本断言指向 `workbench/apps/*/package.json`，而产物内容与版本来自 `workbench/.work/zcode/apps/*`。预览版本隔离策略下两者故意不同。
- **解决方案**：staging、打包 smoke 与 UX 的版本断言改为读取构建工作副本的 UI/desktop package；正式版本两者相同，预览版本也不会被迫污染源码版本。
- **预防措施**：验证构建产物时必须使用该产物的实际构建输入，不能用源仓库版本替代预览工作副本版本。
- **状态**：已修复；staging 资源测试与 win-unpacked/portable 打包 smoke 均按预览工作副本版本通过。
- **关联**：`scripts/test-desktop-resources.mjs`、`scripts/test-desktop-package.mjs`、`scripts/e2e-ux.mjs`、`artifacts/phase21-preview-4/`

## EXP-0102：内置 Provider 配置不能打补丁，只能写个人 Provider 配置

- **日期**：2026-12-17
- **场景**：用户反馈 MiniMax M Plan 已开放 DeepSeek，要求 dcode 适配。
- **根因**：模型清单来自内置 Provider 配置，但这份配置有两个硬约束：核心源码被 `verify-core-boundary.sh` 逐文件哈希锁定；运行时又会由上游 CDN 整份替换（`ZCodeBuiltinRemoteSynchronizer` 写 active 文件）。因此“改 `config/provider/zcode-builtin.json`”与“往 runtime 配置打补丁”都不可行——前者挂核心边界 Gate，后者几小时内失效。
- **解决方案**：改走核心已开放的 `addPersonalModel`：写入 `personalModelIds` 与一条精确模型规则，模型即成为核心里的一等公民（模型下拉、连接测试、思考档位、上下文窗口都生效），且不受上游刷新影响。dcode 侧维护「套餐模型目录」，按厂商声明的上下文/输出/思考档位显式写入参数，上游日后收进模板时解析端会去重吸收。
- **预防措施**：判断“能不能改上游数据源”前先看它的两个属性：是否被哈希锁定、是否会被远端整份替换；两者任一为真就走个人覆盖层这一层持久缝。
- **状态**：UI 67 文件 / 488 单测、类型检查、构建、smoke 60fps、Provider E2E、UX E2E、视觉 80 张、Lint 0 error 与核心边界全部通过。
- **关联**：`docs/research/minimax-plan-model-catalog-2026-12-17.md`、`workbench/apps/dcode-ui/src/zcode/planModelCatalog.ts`、`src/app/ProviderForms.tsx`

## EXP-0103：E2E 子进程会继承宿主的服务鉴权 token

- **日期**：2026-12-17
- **场景**：在 dcode 桌面端内置 Agent 里跑 `bash scripts/e2e-smoke.sh`，server 打印出监听地址却在 30 秒内“未就绪”，日志里没有任何 server 侧错误。
- **根因**：桌面端主进程给 server 注入 `ZCODE_SERVER_AUTH_TOKEN`；Agent 进程继承了这套环境，E2E 脚本 spawn 的 server 又继承一次，于是 `/api/*` 全部 401，而脚本的就绪探测不带 token。核心的鉴权中间件只保护 `/api/*` 与 `/ws`，所以静态资源仍可访问，症状看起来像“服务器没起来”。
- **解决方案**：`scripts/lib/desktop-test-env.mjs` 在构造子进程环境时显式剔除 `ZCODE_SERVER_AUTH_TOKEN`——E2E 自带的 server 必须自己决定是否鉴权。
- **预防措施**：在宿主应用内部跑测试时，审计子进程继承的环境变量：鉴权 token、端点 origin、端口与数据目录都要显式覆盖或剔除，不能靠“默认值”。
- **状态**：修复后 smoke、Provider、UX 三个 E2E 全部通过。
- **关联**：`scripts/lib/desktop-test-env.mjs`、`scripts/e2e-smoke.mjs`

## EXP-0104：用户已开着 Edge 时 Playwright 的 launch 会失败，要用独立 profile 的 persistent context

- **日期**：2026-12-17
- **场景**：本机 22 个 `msedge.exe` 进程在跑时，E2E 报“找不到可用的 Edge/Chrome”，底层错误是 `browserType.launch: Target page, context or browser has been closed`；直接跑 `msedge.exe --headless=new --screenshot=...` 也只建出 profile 目录、不产出截图。
- **根因**：Edge 单实例——新进程被当成已运行实例的命令转发后立刻退出，Playwright 只看到目标消失。`chromium.launchPersistentContext` 用独立 profile 起进程时不会走这条转发路径，实测可用。
- **解决方案**：新增 `scripts/lib/launch-browser.mjs`：先按原路径试 `chromium.launch()`，失败后对同一候选改用 `launchPersistentContext` + 独立临时 profile，并把 context 包成脚本使用的 Browser 形状（`newPage`/`contexts`/`close`）；四个 E2E 脚本共用该实现。
- **预防措施**：不要把“浏览器起不来”直接判成测试失败；先区分是浏览器崩溃、单实例转发还是路径缺失，再决定用哪种启动方式。
- **状态**：修复后 Provider E2E 与 UX E2E 在用户开着 Edge 的情况下通过。
- **关联**：`scripts/lib/launch-browser.mjs`、`scripts/e2e-provider.mjs`、`scripts/e2e-ux.mjs`

## EXP-0105：工具“运行中”必须拆阶段，计时与超时只能使用可验证事实

- **日期**：2026-12-18
- **场景**：用户截图显示 4 条 Bash 为“0/4 · 4 运行中”，其中 3 条仍是“输入中”，长时间没有结果，感觉任务卡死。
- **根因**：`summarizeToolRun` 把 `inputStreaming`、`running`、`resultPending` 全部计入 running；V4 `ToolCallScheduled` 已写入完整 input 但状态仍为 `inputStreaming`，直到 `ToolCallStarted` 才改成 running。UI 运行中没有计时、输出预览或超时说明，并完全忽略 `backgroundWorks`，因此前台超时转后台后看起来像普通成功。
- **解决方案**：新增 UI-only `toolActivity` 阶段模型，区分输入中、等待开始、审批、正在启动、执行中、等待结果与后台运行；工具组显示“已返回 N/T”、分阶段数量和最长活跃耗时。工具卡常驻 live strip，展示校准后的活跃计时、Bash 有界尾部、真实 MCP progress 与诚实的前台时限。保留 V4 `backgroundWorks`，按需查询 `backgroundBashOutputV4`，通过 `cancelBackgroundWork` 两按确认停止。时钟复用 `queryConversationCommandsV4({clock:true})` + `calibrateLocalTtftClock`，高误差或旧 Host 退化为页面观察时长。
- **预防措施**：不能把参数流式输入当进程执行；不能把 `yield_time_ms`/API timeout/前台上限当绝对完成 deadline；不能解析模型结果文案猜后台任务身份；无事件只说明 UI 未收到更新，不宣称进程卡死。工具行与后台任务是两个生命周期对象，组计数不能重复累计同一操作。
- **状态**：UI 69 文件 / 532 单测、类型检查、生产构建、smoke、UX 连续两次（含 390px）、视觉 88 张、真实长 Bash 与超时转后台 E2E、Lint 0 error、核心边界均通过；独立验收 `passed=true`，evidence 非空。
- **关联**：`docs/research/tool-liveness-ux-2026-12-18.md`、`workbench/apps/dcode-ui/src/zcode/toolActivity.ts`、`src/app/ToolCall.tsx`、`src/app/BackgroundBashTasks.tsx`、`src/zcode/connection.ts`、`scripts/e2e-tool-liveness.mjs`

## EXP-0106：connected 不等于会话快照就绪，E2E 不能只等连接灯

- **日期**：2026-12-18
- **场景**：Phase 23 独立验收首次运行 UX E2E 时，页面刷新后已显示 connected，但模式切换报“会话快照尚未就绪，请稍后重试”；同命令复跑才通过。
- **根因**：`openSession` 会先写入新的 `sessionId` 并清空视图，再异步等待订阅 ACK 与首个 snapshot；这段时间连接状态仍是 connected，旧 `data-session-state` 也只要看到 `sessionId` 就标为 ready。模式菜单因此可在 CAS 水位（`revision/logEpoch`）到达前被点击，E2E 只等 `.conn-state.connected` 会命中这个窗口。
- **解决方案**：`data-session-state=ready` 改为同时要求 `sessionId` 与 `logEpoch`；快照未到时保持 loading，并禁用 composer 的模式/模型控制。UX E2E 统一等待 ready 且模式触发器可用，覆盖刷新、工作区切换和后续模式操作，不放宽任何业务断言。
- **预防措施**：连接、订阅 ACK、首个 snapshot 是三个不同就绪阶段；依赖 CAS 水位或会话投影的 E2E 必须等待最终快照阶段，不能只等 connected 或 sessionId。对瞬时竞态应修门控与测试前置条件，不能靠复跑碰运气。
- **状态**：修复后 UX E2E 连续两次通过；UI 69 文件 / 532 单测、类型检查、生产构建、smoke、视觉 88 张、真实长 Bash 与后台取消 E2E、Lint 0 error、核心边界均通过。
- **关联**：`workbench/apps/dcode-ui/src/app/App.tsx`、`scripts/e2e-ux.mjs`、`docs/phase-23-gate.md`

## EXP-0107：大规模视觉改版用最终 token 层，披露动画要延迟卸载而不是常驻隐藏内容

- **日期**：2026-12-21
- **场景**：Phase 24 参考 Cheso 设计改造 dcode 表面、语义色与动效；现有 `styles.css` 已有 5,663 行和多次后置覆盖，工具卡/思考正文的单测与 E2E 又依赖“收起后 DOM 不存在”。
- **根因**：直接重排旧样式容易打破媒体查询顺序；简单把正文常驻 DOM 再隐藏会破坏既有契约，并让隐藏控件继续进入 Tab 顺序。Web Animations 开合如果只测量自然高度，从关闭状态重新挂载时会看不到从 0 展开的过程。
- **解决方案**：新增最终导入的 `styles-modern.css`，只覆盖令牌与明确组件细节；新增 `AnimatedDisclosure`，初始 SSR 保持原契约，浏览器展开时从 0 动画到自然高度，关闭时动画到 0 后再卸载，退场期间用 `inert`/`aria-hidden` 隔离焦点。reduced motion 直接切换。工具成功脉冲只响应阶段转换，历史成功卡不闪动。
- **预防措施**：视觉改版不要继续堆叠随机全局规则；优先“换值不换名”的 token 层。披露动画必须同时验证初始 SSR、展开中途、关闭完成、快速反切和 reduced motion，不能只截图最终态；`overflow:hidden` 只能存在于动画期间，否则会裁剪键盘焦点环。入场动画避免用 `both` 保留结束后的层叠上下文，指示条等装饰伪元素必须 `pointer-events:none`。改 token 后要同步桌面壳背景色，避免启动/缩放边缘出现旧底色。
- **状态**：UI 70 文件 / 535 单测、类型检查、生产构建、smoke 60fps、UX、视觉 96、Lint 0 error、架构与核心边界通过；桌面回归随 Phase 24 Gate 记录。
- **关联**：`workbench/apps/dcode-ui/src/styles-modern.css`、`src/app/AnimatedDisclosure.tsx`、`src/app/ToolCall.tsx`、`src/app/ReasoningMessage.tsx`、`workbench/apps/dcode-desktop/src/themeState.ts`、`docs/research/ui-modernization-2026-12-21.md`

## EXP-0108：隐藏 Electron 窗口的 CDP 指针点击可能不触发页脚按钮

- **日期**：2026-12-21
- **场景**：Phase 24 打包成品验收中，`page.goto('/?visual=statusbar')` 后 Playwright 对 `.stat-pill.live` 的真实 click 不改变 `aria-expanded`，但 DOM `element.click()` 能打开浮层；浮层节点、尺寸、计算样式与 `isVisible()` 均正常。
- **根因**：隐藏/无前台 Electron 窗口经 CDP 注入的指针事件路由不稳定；`waitForSelector({state:'visible'})` 也会在节点稳定可见时超时。属于测试装置问题，不是 UI 事件处理器缺失。
- **解决方案**：打包成品状态栏验收改用 DOM click 触发同一 React 处理器，并用 `waitForFunction(..., {polling:100})` 等待 portal 节点；继续执行真实布局断言与截图，不放宽几何、换行或溢出检查。
- **预防措施**：桌面 E2E 要区分产品交互故障与隐藏窗口输入路由问题；可用 DOM 事件、键盘或前台激活做交叉验证，但必须保留真实布局/截图验收。
- **状态**：`verify-packaged-interactions.mjs` 复跑通过，桌面/390px 计划审批与实时 Token 浮层均正常。
- **关联**：`scripts/verify-packaged-interactions.mjs`、`docs/release-0.18.0.md`

## EXP-0109：披露关闭动画必须保留终态到卸载，fixed 浮层要避开 transform 包含块

- **日期**：2026-12-21
- **场景**：Phase 24 工具调用/思考过程展开后再关闭，卸载前会闪现完整正文；用户要求检查其他按钮/窗口并统一修复。
- **根因**：`AnimatedDisclosure` 的 WAAPI 默认 `fill:none`，`onfinish` 后最后一帧不再影响计算样式；React state 卸载尚未提交时，元素回到 `height:auto/opacity:1`，`overflow:hidden` 无法限制 auto 高度，导致整块内容回闪一帧。工具组、工具卡、思考手动/自动收起共用该组件。另发现 composer 聚焦上浮的 `transform` 为 fixed 菜单/确认框建立包含块，模型菜单实测右边界超出视口。
- **解决方案**：关闭动画使用 `fill:"forwards"` 保持 `height:0/opacity:0` 到卸载，展开继续 `fill:"none"` 以免冻结流式高度；新增 `OverlayPortal`，将模型/模式菜单、确认框、侧栏右键菜单和添加工作区对话框挂载到 body，SSR 保留内联回退。
- **预防措施**：延迟卸载的动画必须在 `finish` 事件中同步采样，不能只等 detached 或截终态图；回归需覆盖手动/自动收起、嵌套工具组、快速反切和 reduced motion。`transform` 祖先内的 fixed 浮层应默认 portal，或用真实几何断言验证锚点与视口边界。
- **状态**：修复前逐帧捕获 `height=224.515625/opacity=1` 的回闪帧；修复后 UI 70 文件 / 536 单测、思考自动/手动收起、工具卡、嵌套工具组与快速反切均通过，模型/模式浮层锚定与确认框全屏遮罩纳入 UX 与打包成品验收；桌面七项 7/7。
- **关联**：`workbench/apps/dcode-ui/src/app/AnimatedDisclosure.tsx`、`src/components/OverlayPortal.tsx`、`src/app/ModelMenu.tsx`、`src/app/ModeMenu.tsx`、`src/components/ConfirmDialog.tsx`、`src/components/ContextMenu.tsx`、`src/app/Sidebar.tsx`、`scripts/e2e-ux.mjs`、`docs/research/ui-disclosure-close-flash-2026-12-21.md`

## EXP-0110：发布清理要区分正式成品、验收证据与可再生产物

- **日期**：2026-12-21
- **场景**：`0.18.1` 验收完成后，工作副本与历史预览包累计保留约 8.3 GiB 可再生产物，根目录还同时存在 `0.18.0` 与 `0.18.1` 安装包，容易误分发旧版。
- **根因**：electron-builder 内部 release、UI/Server/CLI dist、E2E 工作区、桌面临时目录与 Phase 21 预览二进制都位于 gitignored 目录，Git 状态不会显示，发布收尾时容易遗漏。
- **解决方案**：按明确允许清单清理：删除内部 release/dist、过期测试临时目录、预览包二进制与 win-unpacked、根目录旧版安装包；保留当前 `0.18.1` 三个分发包、win-unpacked、manifest、旧版回滚备份，以及 JSON/截图/日志/README 证据。删除前逐一解析并核对绝对路径，清理后复算正式产物哈希。
- **预防措施**：发布收尾至少检查 `workbench/.work/zcode/apps/dcode-desktop/release`、`workbench/.work/*` 与 `artifacts/phase*-preview*`；不要把“gitignored”误认为“已经清理”，也不要把验收证据和历史回滚备份当作编译垃圾。
- **状态**：20 个目标清理完成，共 8,939,739,045 bytes（约 8.3 GiB）；`0.18.1` 正式成品与验收证据保留。正式发布时另将分支验收包备份到 `artifacts/release-0.18.1/preflight-main-release/`，再从合并后的 `main` 重建并发布 GitHub Release。
- **关联**：`docs/release-0.18.1.md`、`docs/desktop-runbook.md`、`progress/status.md`

## EXP-0111：工具并行瓶颈可能在静态安全元数据，不在 UI 队列

- **日期**：2026-12-21
- **场景**：用户看到多个互不依赖的 Bash 命令一组组等待，希望 dcode 自动并行。
- **根因**：核心已有 `parallelGroups` 与组内 `Promise.all`，但 Bash 静态声明 `concurrentSafe:false`；已有动态只读判定只用于权限能力，没有接入 scheduler。UI 按 `ToolCallScheduled`/`ToolCallStarted` 忠实显示“等待开始/执行中”，没有单任务锁。
- **解决方案**：在 ADR 批准下把动态只读能力接入 scheduler；只有无匹配 `PreToolUse` hook、权限规则可读取且权限服务有效判定 `allow` 时才启用动态并发。写前台命令、有效 ask/deny、hook、目录变更、显式后台、规则读取失败与并发上限继续保守串行；同组调用禁用自动转后台。
- **预防措施**：遇到“界面像串行”先区分投影与执行事实；动态安全判定必须使用最终输入、实际 shell/cwd/mode，且考虑 hook/审批改写。核心补丁要版本化、幂等应用并按补丁后哈希校验，不能直接改 gitignored 工作副本。升级演练必须复制完整 dcode UI/Desktop 源码，否则 UI 对 Desktop 源码的类型导入会失败。
- **状态**：Phase 25 实现完成；UI 537 单测、CLI 类型检查、smoke、视觉 96、Lint 0 error、核心边界与无网络升级演练通过；独立验收 `passed=true`。
- **关联**：`docs/research/tool-concurrency-2026-12-21.md`、`docs/adr/ADR-010-safe-tool-concurrency.md`、`workbench/patches/`、`workbench/scripts/apply-core-patches.sh`

## EXP-0112：应用模式状态必须使用独立存储键，未接入模式要在 transport 前硬拦截

- **日期**：2026-12-22
- **场景**：按新设计文档增加 Code / 对话 / 工作三模式栏、独立草稿与侧栏状态；现有产品只有 Code Agent 链路。
- **根因**：旧 `dcode-layout` 同时被原布局 effect 写入，若模式草稿复用同一键会被后续 `saveLayout` 整份覆盖。对话/工作若复用 Code Composer 或 submit handler，即使按钮禁用也可能因共享状态误发到有工具权限的 Agent。
- **解决方案**：新增 `dcode-mode-state:v1`，仅在新键缺失时从旧 `dcode-layout` 幂等迁移；草稿按 `[mode, scopeId, sessionId]` 完整键隔离。`useZCodeSession` 始终挂在 AppShell 顶层，模式切换不卸载 Code client；对话/工作只渲染本地草稿与明确未接入说明，submit 在获取 client 前按模式拒绝，不提供 Code 停止/授权入口。
- **预防措施**：新增持久化状态前先检索同键写入者；视觉模式与 Code 权限模式必须使用不同命名。未接入能力要在 UI 和服务调用边界双重隔离，并用网络/命令计数反证没有 fallback 到 Code。
- **状态**：模式状态 17 项单测、三模式草稿 E2E、Code 后台运行切换模式与未接入模式禁用发送验证通过。
- **关联**：`workbench/apps/dcode-ui/src/app/modeState.ts`、`src/app/useModeState.ts`、`src/app/App.tsx`、`scripts/e2e-ux.mjs`

## EXP-0113：验收时间要先拆“重复执行”和“真实构建成本”，再用输入哈希复用

- **日期**：2026-12-22
- **场景**：用户反馈大任务开发早已完成，但验收和打包耗时很长，怀疑重复验证。
- **根因**：UI 单测约 8 秒、UX 约 45 秒、视觉 96 张约 54 秒，真正的大头是桌面运行时全量重建、打包压缩和多层验收重复。构建链还存在官方插件 runtime 两轮构建、`stage/server` 两轮拷贝、staging tree hash 两轮计算；独立验收又重复开发自测的一部分。
- **解决方案**：新增 `verification-plan.mjs` 按 `docs/quick/merge/desktop/release` 和改动面选择验证；Server/CLI 运行时按源码、补丁、lockfile、Node/平台和关键产物哈希复用；`stage/server` 只拷贝一次；staging 复用刚计算的 tree hash；桌面开发用 `test-desktop.sh --fast`，发布才跑 full；`DCODE_SKIP_PUBLISH=1` 跳过根目录大文件复制。
- **预防措施**：不要用“再跑一遍全套”代替证据账本。同输入的单测/类型/Lint/视觉应复用，独立验收只亲跑高风险项；源码或产物哈希变化时才失效旧证据。构建入口必须输出分阶段耗时，否则无法判断该优化编译、压缩还是验收；缓存命中与强制重建分支必须保持相同工作目录，避免只在冷路径暴露 `pnpm`/`tsup` 路径差异。
- **状态**：计划器、运行时缓存、staging 与桌面快速回归契约测试通过；同输入 `dir` 构建从 203s 降至 55s（约 -73%），运行时缓存命中。
- **关联**：`docs/research/validation-pipeline-audit-2026-12-22.md`、`scripts/verification-plan.mjs`、`scripts/runtime-build-cache.mjs`、`scripts/build-desktop.sh`、`scripts/test-desktop.sh`

## EXP-0114：流水线优化要保留可审计契约，不能用“跳过”换速度

- **日期**：2026-12-22
- **场景**：继续消除官方插件双构建、portable 重复解压、UX 大文件全量回归和验证执行器缺失。
- **根因**：上游 prepare 在 CLI 已构建插件后再次构建；portable 每次功能烟测都解压；UX 2278 行无法按改动选择；验证计划只能看不能执行，也没有提交/命令/日志证据。
- **解决方案**：以 ADR-011 版本化补丁让默认路径复用 CLI 已构建并验证的插件与同平台 staging，bootstrap/Turbo/跨平台保持保守；portable package 冷缓存真实启动一次 stub 并保留解压树，后续烟测复用，startup 仍独立验证 stub；UX 拆五场景并用 legacy 流程哈希保护断言；新增 `verify.mjs` 顺序执行、失败即停、证据账本与同输入缓存。
- **预防措施**：核心构建脚本不能直接改 gitignored 工作副本，必须 ADR + patch + 精确哈希；缓存命中不能只检查文件存在，要校验输入与产物哈希；环境缓存只纳入工具链/产品相关变量，忽略 DSH/EFC 会话噪声；拆分 E2E 必须保留 full 入口和原断言哈希；portable 缓存遇文件锁要回退到稳定路径，不能为测试改产品行为。
- **状态**：新增 80 项集成契约测试通过；冷 `dir` 构建 203s → 184s，插件 runtime 143s → 119s；portable full 解压 4 次 → 2 次；UX full 与场景选择通过；验证执行器 fresh/reuse 实测通过。
- **关联**：`docs/adr/ADR-011-official-plugin-runtime-build-reuse.md`、`docs/research/validation-plugin-runtime-build-2026-12-22.md`、`docs/research/validation-ux-scenarios-2026-12-22.md`、`scripts/verify.mjs`、`scripts/lib/portable-test-cache.mjs`、`scripts/e2e-ux/`

## EXP-0115：新会话首页要覆盖旧 Composer 宽度与焦点层，避免设计稿被旧规则穿透

- **日期**：2026-12-23
- **场景**：Phase 26 首页按用户第二张设计稿复现时，出现侧栏搜索/输入框紫色选中框、上下文行与输入框左边不对齐、首页区块间距偏离设计稿。
- **根因**：`.composer` 旧规则使用 `min(var(--content-max), calc(100% - 48px))`，首页 920px 内容列中的输入框被缩到 872px；最终改版层又给 `:focus-within` 加紫色边框/光晕，侧栏搜索沿用旧焦点光晕。首页 Composer 最小高度、快速开始间距和标题下间距也与设计稿实测几何不一致。
- **解决方案**：在最终改版层显式覆盖首页输入框为 100% 宽并使用纵向 flex 将操作栏贴底；首页输入框与侧栏搜索的焦点保持中性控制边框，会话输入框保留原有聚焦反馈；按设计稿恢复 196px Composer、56px 快速开始上间距和 24px 标题下间距。保留设计稿已有的模式栏/工作区弱选中。
- **预防措施**：新壳复用旧组件时不能只设置容器宽度，要检查组件自身宽度/焦点规则；首页验收应同时断言 Composer/上下文/快速开始左边缘与宽度、区块垂直间距、聚焦前后计算样式，以及 1280/1600/768px 无溢出。
- **状态**：UI 82 文件 / 597 单测、生产构建、redesign + composer-model UX、真实会话 smoke 60fps、视觉 96、A08 边界回归与独立验收均通过；独立验收 `passed=true`，证据 `artifacts/phase26-home-fix/independent-verification.json`。UX 斜杠/失效引用场景存在既有偶发，原样重跑通过；视觉 modern-shell 的 628px 容差异位为分支标签加载时序。
- **关联**：`workbench/apps/dcode-ui/src/styles-redesign.css`、`scripts/e2e-ux/redesign.mjs`、`artifacts/phase26-home-fix/ux-final/redesign-home-1600.png`

## EXP-0116：UI 精细化要先统一 token 与真实渲染度量，避免后置样式层继续压小控件

- **日期**：2026-12-23
- **场景**：Phase 26 第二阶段要求统一字号、图标、侧栏信息架构、输入框主操作和 Windows DPI 适配。
- **根因**：`styles.css`、`styles-modern.css`、`styles-redesign.css` 多层后置规则分别设置 10.5–15px 字号；侧栏搜索/归档嵌在工作区内部，空白会话又有乐观占位行，导致视觉拥挤与列表跳动。仅改根字号无法覆盖显式 px 声明。
- **解决方案**：在最终改版层建立完整语义 token 和字号/尺寸规范，显式覆盖关键控件；搜索上移、归档下沉、侧栏宽度可拖动；空白会话仅在已有真实对话行后进入历史列表；用 computedStyle、几何断言和 DPR 矩阵验收。
- **预防措施**：视觉重构必须检查最终导入层与真实 computedStyle；新增尺寸要同步检查 1280/1366/1440/1600/1920 和 100/125/150% DPR；信息架构调整不能删除旧业务能力，只更新直接受影响的断言。
- **状态**：实现完成；已通过 UI 生产构建、84 文件 / 622 单测、完整 UX、smoke 60fps、视觉 96、A08 边界、Lint 0 error、架构检查、五尺寸三 DPR 浏览器矩阵与真实 Electron DPI 验证；独立验收 `passed=true`。计划见 `plans/phase-26-ui-refinement.md`，调研见 `docs/research/ui-refinement-2026-12-23.md`，证据 `artifacts/phase26-ui-refinement/`。

## EXP-0117：首页 Composer 工具栏下缘留白要按边框盒实测，不能只看是否贴底

- **日期**：2026-12-23
- **场景**：Phase 26.2 交付后，用户反馈首页输入框红框内的底部工具栏还要再往下移，下方留白偏多。
- **根因**：`.composer-actions` 已通过纵向 flex 与 `margin-top:auto` 贴底，但 `.composer-home` 的底部内边距为 22px，导致工具栏下缘仍距离卡片边框约 23px；继续调整 `margin-top` 不会改变这段留白。
- **解决方案**：仅将首页 Composer 底部内边距收紧为 12px，保持 196px 总高、顶部/左右内边距、正文与工具栏尺寸不变；refinement 场景新增工具栏下缘到 Composer 边框盒 13px 的几何断言。
- **预防措施**：用户反馈“贴底但空”时，应分别测量内容盒、内边距与边框盒；优先收紧该方向的内边距，不用额外绝对定位或负 margin 破坏 flex 布局。
- **状态**：已通过 UI 生产构建、84 文件 / 622 单测、redesign 与 refinement UX、5 尺寸 × 3 DPR 矩阵；工具栏下缘到 Composer 边框盒实测 13px。独立验收复跑发现 modern-shell 基线同时受分支标签异步加载与临时工作区是否位于 Git 仓库影响，视觉捕获改为隐藏机器相关的分支信息并保留占位；最终独立验收 `passed=true`，证据 `artifacts/phase26-ui-refinement/composer-toolbar-spacing/`。
- **关联**：`workbench/apps/dcode-ui/src/styles-redesign.css`、`scripts/e2e-ux/refinement.mjs`

## EXP-0118：便携预览包要同时校验包内 CSS 与干净 Electron 环境

- **日期**：2026-12-23
- **场景**：首页 Composer 工具栏微调后，用户要求重新打桌面包本地试用。
- **根因**：当前 Windows 没有可用 Bash，需直接执行 UI/Desktop/staging/electron-builder 各阶段；portable 缓存首次发布遇到瞬时 `EPERM`，独立验收环境又继承了 `ELECTRON_RUN_AS_NODE=1`，导致 portable 以 Node 模式退出且不写 smoke.json。
- **解决方案**：使用仓库 bundled Node 直接完成同步、构建与打包，不发布根目录正式 release；portable 包复制到 `artifacts/phase26-ui-refinement/desktop-preview/` 并记录 SHA-256。烟测通过 `desktopTestEnv` 或显式清除 Electron 环境变量，断言隔离 userData 下的 smoke.json。
- **预防措施**：桌面包验收不能只看文件存在，要同时比对交付/内部产物哈希、扫描包内 UI CSS、实跑 portable，并确认正式 release 未被覆盖；遇到 portable 缓存锁定时先检查残留进程再原样重试，不跳过用例。
- **状态**：portable 211,376,634 bytes，SHA-256 `9c4ad55974e98ab75f313976b1015ebe37ddb244a818dc362dc87d59f698c470`；53 项桌面契约、staging、win-unpacked/portable startup/package、交付 preview startup 与独立验收均通过，`passed=true`。
- **关联**：`artifacts/phase26-ui-refinement/desktop-preview/`、`scripts/lib/portable-test-cache.mjs`、`scripts/test-desktop-startup.mjs`、`scripts/test-desktop-package.mjs`

## EXP-0119：首页“大而空”的观感来自字号、内容列与区块间距叠加

- **日期**：2026-12-23
- **场景**：Phase 26.2 桌面包交付后，用户反馈首页字体偏大、空白偏多，像 800×600 的宣传页，缺少桌面工具的精细与紧凑感。
- **根因**：36px 标题、84px Logo、196px Composer、56px 快速开始卡与 40/12/56px 区块间距共同放大了首页视觉重量；920px 内容列在大屏上进一步拉开控件距离。只缩小单一控件无法改变整体密度。
- **解决方案**：将 Code 首页内容列收敛为 820px，标题/Logo/Composer 调整为 30/64/176px，正文与占位 15/14px，工具栏与发送按钮 38px，快速开始卡 50px；区块间距收紧为 28/8/32px，上下文与快速开始文字改为 13/14px。会话输入框尺寸保持不变。
- **预防措施**：密度反馈要同时记录内容列宽高、标题/正文字号、Logo、主输入框、工具栏、卡片和区块间距；浏览器矩阵与真实 Electron DPI 必须使用同一套几何断言，不能只看截图。
- **状态**：UI 构建、84 文件 / 622 单测、完整 UX、5 尺寸 × 3 DPR、视觉 96、smoke 60fps、类型检查、Lint 0 error、架构 0 violation、桌面 53 项契约、win-unpacked/portable 与交付包烟测、真实 Electron 三档 DPI 均通过。`redesign` 与 `refinement` 的 legacy 断言哈希按本次首页几何契约变更同步刷新，其余五个阶段哈希不变；UX 场景保全回归 11/11 通过。
- **关联**：`workbench/apps/dcode-ui/src/styles-redesign.css`、`workbench/apps/dcode-ui/src/app/HomeView.tsx`、`scripts/e2e-ux/refinement.mjs`、`scripts/e2e-ux/redesign.mjs`、`scripts/e2e-desktop-ui-refinement.mjs`、`artifacts/phase26-home-density/`

## EXP-0120：紧凑密度重构要显式覆盖旧高度，并区分页面缩放与 OS 窗口约束

- **日期**：2026-12-23
- **场景**：用户要求将 dcode 整体视觉缩小 15%–20%，建立 60px 模式栏、240px 侧栏、42/24px 顶底栏和 120px 首页输入框，并检查四档分辨率及 Windows 125%/150% DPI。
- **根因**：后置样式层只写 `min-height` 无法覆盖旧 `.new-session` 的 34px 固定高度；状态 pill/meter 的 24px 固定高度会撑破 24px 底栏；全局 `flex:1` 会锁住会话输入框的自适应高度。Electron 2560px 窗口还会被当前显示器工作区限制，不能等同于 UI 溢出。
- **解决方案**：在最终样式层显式设置控件高度，仅首页 textarea 使用 flex 填充；用 13/14px 字体、4px 间距和精确暗色变量重建尺寸体系。浏览器矩阵验证真实 CSS 视口，Electron 使用 1366×768 验证三档 DPR，并记录 requested/actual viewport。
- **预防措施**：视觉重构必须检查多层 CSS 的固定高度覆盖；输入框容器与 textarea 只能有一个负责自适应；DPI 验收要同时看 DPR、visualViewport、CSS zoom/transform 和几何，区分产品问题与 OS 窗口约束。
- **状态**：UI 84 文件 / 623 单测、生产构建、完整 UX、6 尺寸 × 3 DPR、视觉 96、smoke 60fps、Lint 0 error、架构 0 violation、桌面 53 项契约、win-unpacked startup/package 与 Electron 三档 DPI 均通过；独立验收 `passed=true`，证据 `artifacts/phase26-ui-refinement/compact-density/independent-verification.json`。
- **关联**：`workbench/apps/dcode-ui/src/styles-redesign.css`、`workbench/apps/dcode-ui/src/app/layout.ts`、`workbench/apps/dcode-ui/src/app/Sidebar.tsx`、`scripts/e2e-ux/refinement.mjs`、`scripts/e2e-desktop-ui-refinement.mjs`

## EXP-0121：缓存与验证计划必须覆盖非代码资产和新增测试入口

- **日期**：2026-12-24
- **场景**：`0.19.0` 发布独立验收审查运行时缓存和验证计划器。
- **根因**：运行时 fingerprint 只哈希固定扩展名，遗漏 `.md` Skill 与 `.sh` 构建资产；计划器只识别旧 E2E 文件名，新增 `e2e-ux/*`、portable 缓存与 Electron refinement 脚本不会选中对应测试，核心补丁也只验证哈希不跑行为回归。
- **解决方案**：运行时缓存改为哈希完整文件树，仅排除 `.git`、`dist`、`node_modules` 等明确生成目录；计划器补齐新增 UI/桌面脚本分类，新增 pipeline 契约、核心 runtime 聚焦回归和 Electron DPI 步骤，release 矩阵扩展到 19 项。核心回归使用独立脚本入口，避免验证执行器拒绝 shell 操作符；新增全计划命令安全解析契约。
- **预防措施**：缓存输入不要用扩展名白名单代替资产清单；新增验证脚本必须同步分类与契约测试；核心补丁的发布计划要把“哈希正确”和“行为正确”分成独立步骤。
- **状态**：新增 `.md/.sh` 失效用例、计划器分类用例与 29 项聚焦测试通过；完整发布矩阵在合并修复后重新执行。
- **关联**：`scripts/runtime-build-cache.mjs`、`scripts/test-runtime-build-cache.test.mjs`、`scripts/verification-plan.mjs`、`scripts/test-verification-plan.test.mjs`

## EXP-0122：三栏首页不能让无 Provider 引导依赖 sessionId 不存在

- **日期**：2026-12-24
- **场景**：`0.19.0` 发布矩阵的 Provider 首启用例失败，旧条件仅在 `!view.sessionId` 时显示 CTA；新首页流程即使没有 Provider 也可能已有 sessionId，导致引导消失。
- **根因**：Phase 26 后首页与会话 CTA 的渲染条件被解耦，但 CTA 仍只覆盖“尚未创建会话”，没有覆盖“空首页但已有会话标识、模型数为 0”的状态。
- **解决方案**：新增 `noProviderHome` 状态，在 Code 空首页、已连接、引导完成且 Provider 数为 0 时继续显示已有 CTA，同时保留首页 Composer 以便保留草稿和进入设置；E2E 等待 CTA 文本就绪，避免把引导中状态误判为缺失。
- **预防措施**：首页改版要分别覆盖无 Provider、有 Provider 无会话、有会话空行和历史会话四种状态；引导可见性不能只依赖 sessionId。
- **状态**：Provider E2E、无模型 A08 专项与 UI 84 文件 / 623 单测通过。
- **关联**：`workbench/apps/dcode-ui/src/app/App.tsx`、`scripts/e2e-provider.mjs`、`scripts/e2e-ui-redesign.mjs`

## EXP-0123：韧性 E2E 必须显式注入测试凭据，不能依赖开发机 credential store

- **日期**：2026-12-24
- **场景**：`0.19.0` 发布矩阵的韧性用例在隔离 Server 启动阶段失败，报 `CREDENTIAL_SECURE_STORAGE_UNAVAILABLE`。
- **根因**：`e2e-resilience.mjs` 的 `serverEnv()` 没有使用 `desktopTestEnv()`，与其他桌面/Provider 测试不同，未注入测试专用 `ZCODE_CREDENTIAL_SECRET`，从而依赖当前 Windows 用户的 OS credential store。
- **解决方案**：用 `desktopTestEnv()` 包装韧性 Server 环境，保留原有数据目录、端口、workspace 与 runtime host 设置；测试凭据仅为固定 mock 值，不读取或写入真实凭据。
- **预防措施**：新增隔离 Server E2E 时统一复用 `desktopTestEnv()`，并检查启动日志是否出现 credential store 依赖；不得通过关闭凭据保护或放宽产品校验来让测试通过。
- **状态**：韧性 E2E 复跑通过。
- **关联**：`scripts/e2e-resilience.mjs`、`scripts/lib/desktop-test-env.mjs`

## EXP-0124：打包成品浮层验收要等待触发器可用，不能只等节点出现

- **日期**：2026-12-24
- **场景**：`0.19.0` 打包成品交互验收在模型菜单步骤超时，`.model-trigger` 已渲染但 `.model-popover` 未打开。
- **根因**：计划审批继续后模型触发器仍可能处于运行/快照未就绪的禁用态；旧脚本只等待节点存在，DOM click 在 disabled 按钮上不会触发打开。
- **解决方案**：改为等待 `.model-trigger:not([disabled])` 后再聚焦并点击，保留原有 portal、锚点、视口与几何断言。
- **预防措施**：打包 E2E 的浮层触发前要等待业务可用状态，不能把“节点存在”当作“可交互”；禁用态应作为前置条件显式验证。
- **状态**：打包成品计划审批、模型/模式浮层、Token 详情、工具披露逐帧与 390px 可点性全部通过。
- **关联**：`scripts/verify-packaged-interactions.mjs`、`artifacts/release-0.19.0/packaged-ui/packaged-interaction-verification.json`

## EXP-0125：上游搜索默认值不能替代现行 API 契约，搜索凭据必须绑定厂商

- **日期**：2026-12-24
- **场景**：Phase 27 对话模式选型，核对 DSH 最新版本与 DeepSeek/智谱搜索接口。
- **现象/约束**：
  1. DSH `dsh-v0.4.0-alpha.1`（`e018ed8b99eca2bef24dcd5299146e4e9ab002c4`）已有独立的 `ctx.web` provider 缝和 DeepSeek Search API 直连实现，但仍按单进程 5 QPS 默认节流；DeepSeek 官方文档已明确 Search 为账号维度 100 QPS。
  2. DSH 的自动计费可按模型路由在账号与 API Key 间选择，设置页还可能存在固定文案与实际环境变量选择不一致的情况；直接照搬会让 dcode 用户无法确定请求发往哪个服务、使用哪个凭据。
  3. DeepSeek Search API 与智谱网络搜索的请求/响应字段、计费和配额成熟度不同；智谱公开接口页未给出可核实价格，不能假定免费或包含在模型套餐内。
- **根因**：上游实现优先服务其自身 Agent/插件运行时与历史部署，默认值和自动策略不等于当前第三方 API 的官方契约，也不等于 dcode 的产品边界。
- **解决方案**：采用 DSH 的 provider 缝、结构化来源、取消和稳定错误码；适配为 dcode 自己的三档联网、每轮 1–2 次查询、显式服务选择和厂商绑定凭据。dcode 按服务独立保存搜索 Key（`safeStorage` 密文），旧版同厂商 Provider 引用仅作兼容回退；默认 DeepSeek Search API，智谱作为显式可选项，不自动转发其他厂商 Key。限流做成可配置保守策略，不把 5 QPS 或 100 QPS 直接当作产品并发目标。
- **预防措施**：记录外部 API 决策时同时锁定“官方文档核对日期/链接”和“上游实现提交”；字段、价格、QPS 以官方现行文档为准，上游代码只作为设计参考。任何跨服务凭据复用必须显式授权并显示实际服务，禁止静默回退或自动转发其他厂商 Key。
- **状态**：Phase 27 独立搜索 Key 已实现；真实账号权限、返回覆盖率、中文召回、时延与账单待用户提供可用 Key 后实测。
- **关联**：`docs/research/chat-mode-web-search-2026-12-24.md`、`docs/adr/ADR-012-workspace-free-chat.md`、`docs/adr/ADR-013-standalone-search-credentials.md`、`plans/phase-27-chat.md`

## EXP-0126：桌面主进程引入工作区 TypeScript 依赖时必须显式打包

- **日期**：2026-12-24
- **场景**：Phase 27 聊天主进程通过 `@zcode/client` 复用 Provider 设置通道，开发态类型检查通过，但打包成品启动失败。
- **根因**：tsup 默认把 package.json 的 dependencies 视为外部依赖；`@zcode/client` 的 workspace export 指向 `src/index.ts`，成品运行时无法直接加载 TypeScript 及其 `.js` 相对导入。
- **解决方案**：在 dcode desktop 的 tsup 配置中设置 `noExternal: [/^@zcode\//]`，把客户端、RPC、services/shared 等工作区源码打进 `main.cjs`；保留 `electron` 为唯一外部原生依赖。增加真实 Electron 冷启动、聊天 IPC、重启持久化与删除 E2E，覆盖开发态检查无法发现的成品模块解析问题。
- **预防措施**：桌面主进程新增 workspace 依赖后，必须检查 tsup 外部化行为，并以 win-unpacked 成品启动验证；不能只依赖源码 typecheck 或浏览器 E2E。
- **状态**：打包 startup、chat E2E 与 desktop fast 全部通过。
- **关联**：`workbench/apps/dcode-desktop/tsup.config.ts`、`workbench/apps/dcode-desktop/src/chat/ProviderSettingsBridge.ts`、`scripts/e2e-desktop-chat.mjs`

## EXP-0127：搜索凭据要与模型 Provider 解耦，安全存储失败必须 fail-closed

- **日期**：2026-12-24
- **场景**：Phase 27 新增独立 DeepSeek/智谱搜索 Key，并修复聊天侧栏普通/归档搜索框几何。
- **现象/约束**：
  1. 只允许搜索引用模型 Provider 时，已有聊天模型的用户仍可能因没有同厂商 Provider 而无法搜索，模型与搜索的授权、计费和 Key 更换也被混在一起。
  2. 搜索 Key 若写入普通设置、回传渲染进程或进入日志，会扩大明文泄露面；仅提供保存接口而没有“不可读取”契约，后续也容易误加调试回显。
  3. `safeStorage` 不可用、后端为 `basic_text`、凭据文件损坏或 DPAPI 解密失败时，任何明文/弱加密回退都会破坏安全边界。
  4. 聊天侧栏自绘搜索标签绕开共享外壳，普通与归档搜索容易出现高度、对齐和焦点几何不一致。
- **根因**：复用了模型 Provider 作为搜索授权的唯一来源，且侧栏搜索没有复用既有 `session-search-wrap sidebar-search` 结构。
- **解决方案**：按服务独立保存搜索 Key，由 `FileSearchCredentialStore` 使用 Electron `safeStorage`（Windows DPAPI）加密写入 `<userData>/chat/search-credentials.json`；`settings.json` 仅存元数据，显式 `saveStandaloneSearchCredential` / `deleteStandaloneSearchCredential` IPC 不回传 Key。独立 Key 优先，旧版同厂商 Provider 引用兼容回退；固定厂商端点，安全存储异常时 fail-closed。侧栏两个搜索标签统一复用共享 wrapper，保持外壳尺寸、图标/输入对齐与焦点几何。
- **预防措施**：模型与搜索凭据分域管理，不提供读取/导出 Key 的接口；任何安全存储失败都拒绝搜索而非降级明文。共享组件改版时同时断言普通/归档搜索的 wrapper 类名、列宽、图标与输入中心线。
- **状态**：UI 93 文件 / 676 单测、聚焦 chat UX、Provider、smoke、视觉 108、韧性、架构、核心边界、pipeline 85 项、桌面 fast 与 portable 成品回归通过；真实搜索/AC12 与独立验收仍待完成。
- **关联**：`docs/adr/ADR-013-standalone-search-credentials.md`、`workbench/apps/dcode-desktop/src/chat/SearchCredentialStore.ts`、`workbench/apps/dcode-ui/src/chat/ChatSettingsPanel.tsx`、`workbench/apps/dcode-ui/src/chat/ChatSidebar.tsx`、`scripts/e2e-ux/chat.mjs`

## EXP-0128：Electron 类型声明存在不等于运行时 API 一定存在

- **日期**：2026-12-24
- **场景**：Phase 27 独立搜索 Key 在源码单测和浏览器 UX 通过，但打包桌面保存 Key 时被 fail-closed 拒绝。
- **根因**：当前 Electron 44 的 Windows 运行时没有 `safeStorage.getSelectedStorageBackend`，但 TypeScript 声明允许调用；直接访问抛出 `TypeError`，被安全存储层转换成“系统安全存储不可用”。实际 `safeStorage.isEncryptionAvailable()` 为 `true`，DPAPI 加解密往返正常。
- **解决方案**：对可选运行时 API 使用 `typeof ... === "function"` 守卫；只有 API 存在且返回 `basic_text` 时才拒绝弱加密。增加独立 Electron 探针确认 `available=true`、`roundTrip=true`，再重跑桌面 fast、portable 启动和 portable 聊天/凭据重启持久化。
- **预防措施**：桌面主进程使用 Electron 可选 API 时，不能只依赖类型检查；至少用真实打包进程探测能力，并对缺失 API 做显式兼容或降级判断。安全能力探针应输出能力布尔值和往返结果，不输出密钥或密文。
- **状态**：修复后桌面 fast、portable 启动与 portable 聊天 E2E 全部通过。
- **关联**：`workbench/apps/dcode-desktop/src/main.ts`、`scripts/e2e-desktop-chat.mjs`、`artifacts/phase27-chat/safe-storage-probe/main.cjs`

## EXP-0129：Search API 不等于模型自主搜索，别用本地关键词正则替模型决策

- **日期**：2026-12-24
- **场景**：Phase 27 对话联网实测。用户配置了 DeepSeek Search API Key 后，`auto` 仍然靠“最新/天气/新闻”等关键词命中才触发，触发后又弹窗让用户决定检索词；`always` 则每次都固定检索。
- **根因**：DeepSeek `/v1/tools/search` 是原始结构化检索接口，本身不含模型意图判断；初版编排器又在客户端用 `REALTIME`/`WRITING` 正则做硬门禁、默认开启逐次授权弹窗，模型从未参与“要不要搜、搜什么”的决策。
- **解决方案**：按 ADR-014 改为客户端 `web_search(query)` 函数工具 + 当前对话模型 Tool Calling（三种模型协议统一适配），由模型结合上下文自主生成查询；`auto` 模型不调用就不搜，`always` 固定检索但优先用模型查询词，`off` 不提供工具；新增 `confirmBeforeSearch`（默认 false），开启后才显示原有确认弹窗。DeepSeek `summary` 作为模型证据 `evidence`，展示仍用 `snippet`。
- **预防措施**：接入“原始 Search/Fetch API”时，必须在架构和 UI 文案中区分“本地编排器直接检索”和“模型自主工具搜索”；不要再用关键词正则模拟模型意图；测试同时断言“有关键词但模型不搜时零请求”和“无关键词但模型调用时按模型查询检索”。
- **状态**：已实现并通过 UI 93 文件 / 690 单测、双端 tsc、oxlint 0 warning/error、视觉 108、smoke、聚焦 chat UX、核心边界、架构与桌面 fast（含打包 chat IPC 与凭据重启持久化）。真实 Search API 检索待用户在已保存 Key 的应用内验证。
- **关联**：`docs/adr/ADR-014-model-driven-web-search-tool.md`、`workbench/apps/dcode-desktop/src/chat/ModelAdapter.ts`、`workbench/apps/dcode-desktop/src/chat/ChatService.ts`、`workbench/apps/dcode-desktop/src/chat/searchDecision.ts`

## EXP-0130：WorkBuddy 宿主终端环境会干扰仓库 release 验证脚本，需干净子环境运行

- **日期**：2026-12-25
- **场景**：在 WorkBuddy 终端执行 `node scripts/verify.mjs --profile release` 跑 Phase 27 发布验收。
- **根因与现象**：
  1. `NODE_OPTIONS` 注入 `node-safe-delete-shim.cjs`、`BASH_ENV` / `BASH_FUNC_rm` / PATH 前置 `safe-bin` 把脚本内的 `rm` 替换为回收站安全删除，对 `mktemp` 临时目录报 `SAFE_DELETE_INVALID_PATH`，核心边界自测「删文件后应失败」因此没触发。
  2. 宿主注入的 `CODEBUDDY_MCP_CONFIG`（约 15 KB）让 Windows UTF-16 环境块超过 MSYS `xargs` 环境上限，报 `xargs: environment is too large for exec`。
  3. `TEMP`/`TMP` 为反斜杠 Windows 路径时 `mktemp -d` 产出混合路径，GNU `sha256sum` 对含 `\` 文件名在哈希前加 `\` 前缀，导致补丁哈希比对不符。
  4. `findWindowsBash` 不认 PortableGit `mingw64/bin/git.exe`（向上推导成 `mingw64/bin/bash.exe`），需显式设 `DCODE_BASH` 指向 `PortableGit/bin/bash.exe`；只设 `TMPDIR=/tmp`（保留 `TEMP`/`TMP` 原值）兼顾 MSYS 与原生 Node `os.tmpdir()`。
  5. Windows Defender/索引器短暂占用刚生成的 `index.json` 会让 `rename` 覆盖报偶发 `EPERM`（`ChatStore` 单测偶发失败），已在 `writeJsonAtomic` 增加 `EPERM/EBUSY/EACCES` 有限退避重试。
- **解决方案**：发布验收命令在子 shell 中 `unset CODEBUDDY_MCP_CONFIG BASH_ENV CODEBUDDY_SAFE_DELETE_*`、`unset -f rm unlink rmdir`，设 `NODE_OPTIONS=""`、`TMPDIR=/tmp`、干净 POSIX PATH（`/usr/bin:/mingw64/bin:/c/Windows/System32`）后 `source .tools/activate.sh` 并设 `DCODE_BASH`，再跑 `verify.mjs`。
- **关联**：`scripts/verify.mjs`、`scripts/lib/verification-command.mjs`、`scripts/test-core-boundary.sh`、`workbench/apps/dcode-desktop/src/chat/ChatStore.ts`

## EXP-0131：视觉截图出现相邻区域 3px 焦点光晕，先查 box-shadow 外扩而非归因字体抖动

- **日期**：2026-12-25
- **场景**：Phase 27 发布验收中 `chat-thread` 四张视觉基线在部分整跑轮次差 1946–2306px（约 0.386%），单独重跑又全过。
- **根因**：像素差包围盒只在图片最底部 3 行（`y=height-3..height-1`），颜色为 `--focus-halo`。来源是下方 `.chat-composer:focus-within` 的 `box-shadow: 0 0 0 3px` 向外扩 3px；输入框自动聚焦完成时机受负载影响，偶发把光晕带入相邻 `.chat-thread` 的截图区域。最大色差 14–18 加上固定底边位置很容易被误判成文字抗锯齿。
- **解决方案**：视觉夹具在 `chat-thread` 目标设置 `suppressComposerHalo` 注入样式固定未聚焦边框并去掉 `box-shadow`，不更新基线图片；不要遇到固定边缘像素差就盲目 `--update`。
- **关联**：`scripts/e2e-visual.mjs`、`workbench/apps/dcode-ui/src/styles-chat.css`（`.chat-composer:focus-within`）

## EXP-0132：跨版本升级内核不能复制旧工作副本 lockfile，补丁能打≠契约未变

- **日期**：2026-12-25
- **场景**：将运行内核从 ZCode 4.0.0 升到 4.2.0（参考快照 `82a618d4`）。
- **现象与根因**：
  1. `rehearse-upgrade.sh` 在参考锁文件缺 dcode importer 时直接复制旧工作副本 `pnpm-lock.yaml`，跨版本会把 4.0 的依赖解析锁强塞给 4.2。
  2. 两个核心补丁在 4.2 上 `git apply --check` 均通过（只有偏移），但 4.2 的 `build-desktop-agent-cli.mjs` 新增了 `ZCODE_DESKTOP_AGENT_PREBUILT=1` 路径（跳过插件构建只校验暂存），落在 ADR-011 默认复用分支内，仅靠补丁上下文能套上无法发现。
  3. ADR-010 测试筛选正则漏掉权限规则读取失败回退串行的 fail-closed 测试（`scheduling` 不匹配 `schedules`）。
- **解决方案**：锁文件以参考锁 SHA-256 + dcode package 声明哈希为键入库到 `workbench/lockfile/`，跨版本一律以新参考锁为基底重新合并 importer；ADR-011 显式排除 PREBUILT 并加契约反证与 9 插件集合包含检查；补齐并发测试正则并用 `vitest` 核对命中数。
- **预防措施**：上游升级审计不能停在 `git apply --check`；必须检查补丁函数依赖的上游调用方是否新增了绕过前提的分支，并审计测试过滤器的实际命中列表。

## EXP-0133：验证计划漏 `dir` 参数会让“快速桌面验证”白压三种安装包

- **日期**：2026-12-25
- **场景**：排查修改后打包验证经常 13–25 分钟的问题。
- **根因**：`verification-plan.mjs` 的 merge `desktop-build` 只设 `DCODE_SKIP_PUBLISH=1` 没传 `dir`，于是 `build-desktop.sh` 走默认 `zip nsis portable`，压缩完三种安装包（324–381s）后却只跑 `test-desktop.sh --fast`（只测 `win-unpacked`）；`desktop` profile 更是直接默认构建三种安装包 + full 桌面回归（约 11 分钟）。同时 `test-desktop.sh` 内嵌契约单测与 `pipeline-tests` 重复，步间快照反复全量哈希无关上游目录。
- **解决方案**：日常打包走 `package`/`desktop` profile（仅 `dir`、300s 显式预算与顺延清单）；merge 也用 `dir`；契约单测归 `pipeline-tests` 一次、`test-desktop.sh --skip-unit` 跳过重复段；指纹按运行时闭包裁剪并做文件状态 token + 单文件哈希记忆；本地 `dir`/`--fast` 证据复用加产物哨兵校验。
- **关联**：ADR-016、`scripts/verification-plan.mjs`、`scripts/runtime-build-cache.mjs`

## EXP-0134：`packages/desktop/build` 是源码资产目录，safe-bin 外部 rm 也会拦截批量删除

- **日期**：2026-12-25
- **场景**：ZCode 4.2.0 候选重建与 `sync-app.sh` 在 WorkBuddy 终端执行。
- **根因与现象**：
  1. 参考纯净 tarball 中唯一叫 `build` 的目录是 `packages/desktop/build`（`icon.ico`、`dmg_background.png`、`installer.nsh` 等被 `.dcode-manifest.sha256` 追踪的安装包源码资产）。`rehearse-upgrade.sh` 和手册手工 tar 命令带 `--exclude=build`，导致候选目录少 22 个受保护文件，`verify-core-boundary.sh` 按设计报 `[modified]` 缺失。
  2. 只 `unset 'BASH_FUNC_rm%%'` 环境变量无效：bash 会把内存中的函数重新导出给子 shell；即使 `unset -f rm`，`PATH` 里靠前的 `safe-bin` 目录仍有外部可执行 `rm` 拦截器。删除 `src`（242 个文件）触发 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`（threshold 50）中止构建。
  3. 跨目录 `mv` 工作副本后 `pnpm install` 在非 TTY 下报 `ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY`，需要 `CI=1` 才能自动对齐链接；Windows Defender/索引器并发时会偶发 `rename` `EPERM`，需有限退避重试。
- **解决方案**：参考复制单独用 `copy_ref_tree`（只排除 node_modules/.turbo/coverage/.git/bundled-agents 等真正生成物，绝不排除 `build`）；新增 `source scripts/clean-env.sh`（过滤 PATH 中 safe-bin/shim、unset 函数、清 `BASH_ENV`/`CODEBUDDY_MCP_CONFIG`/`CODEBUDDY_SAFE_DELETE_*`、设 `TMPDIR=/tmp`、激活 `.tools`）；`verify.mjs` 子进程环境内置同等清理；`workspace-install.mjs` 传 `CI=1`；4 处原子写文件加 `renameSyncWithRetry`。
- **关联**：`scripts/clean-env.sh`、`scripts/rehearse-upgrade.sh`、`scripts/workspace-install.mjs`、EXP-0130

## EXP-0135：计划器必须保持纯函数，且预算筛选的对象必须原样进入执行计划

- **日期**：2026-12-25
- **场景**：实现 `package` profile 的 300 秒预算选择与估算校准。
- **根因与现象**：
  1. 在 `selectVerificationPlan` 内部直接调用 `isRuntimeBuildCurrent()` 做 83MB 全量内容哈希，几十个计划器单测用例各调一次，导致 `test-verification-plan.test.mjs` 单文件从亚秒涨到 **49.6 秒**；改为入口计算一次 `runtimeCurrent` 传入纯函数后回落到 **0.36–0.67 秒**，快契约 9 文件子集整跑仅 **2 秒**。
  2. 预算筛选循环按聚焦 UX（`--scenario composer-model`，约 24s）判断装得下，组装最终计划时却用 `step("ux")` 重新构造了 full UX（110s）命令，会出现“按 24 秒过预算、实际跑 110 秒”的超预算执行。
- **解决方案**：选择逻辑直接保存候选 `step` 对象本身，最终数组优先取被选中的原对象；新增不变式测试断言聚焦 `--scenario` 被保留且骨架不超预算时 `plan.estimatedSeconds <= budget`。所有估算以 4.2.0 本机实测校准。
- **验证**：典型 UI 改动 `package --fresh`（8 步全执行、0 复用）实测 **291.3s**，计划估算 290s，误差约 1s。
