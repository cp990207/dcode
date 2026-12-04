# Phase 9：桌面端（2026-12-03）

> 目标：交付自包含、可分发、双击即用的 Windows 桌面端：Electron 壳托管 ZCode Server 与 dcode UI，具备进程生命周期、原生目录选择、窗口状态与安装包。
> 分支：`phase/9-desktop`（基于 Phase 8 收口后的 `main`，tag `p9-start`）。
> 决策：[ADR-005](../docs/adr/ADR-005-electron-desktop-shell.md)。
> 证据：`artifacts/p9/`（gitignored）。

## 0. 范围与非目标

**范围内**

- Electron 主进程：单实例、窗口状态、菜单/托盘、外链处理、日志。
- Server 生命周期：自动选空闲端口、启动/健康检查/退出清理（Windows 进程树）、崩溃提示与日志路径。
- 自包含资源：便携 Node 运行时、Server dist + 外部原生依赖、`zcode-runtime-host.exe`、UI dist、第三方声明。
- 原生目录选择：桌面桥 `window.dcodeDesktop.pickDirectory()`，Web 目录选择器保留兜底。
- 打包产物：Windows `win-unpacked` + zip（便携版）；在环境允许时产出 NSIS 安装包。
- 烟测：`dcode.exe --smoke` 无界面启动、健康检查、加载 UI、输出 JSON、退出。
- 单测/脚本测试/打包验证/文档/Gate。

**非目标**

- 不修改 ZCode 核心与 V4 协议。
- 不做自动更新、代码签名、macOS/Linux 安装包（结构保持跨平台，但只验证 Windows）。
- 不内置模型密钥；Provider 配置仍走现有设置页与 `provider_config.json`。
- 不把 4GB 工作副本整体打包；只打包运行所需产物。
- 不做多窗口、多工作区并行实例（同一时刻单实例、单 Server）。

## 1. 任务拆分

### P9-0 决策与基线

- 写 ADR-005：Electron + 便携 Node + 资源分层；对比 Tauri/瘦壳。
- 记录当前构建链：`build-dcode-ui.sh`、`entry-http.js` 外部依赖、runtime host、`.tools` Node。
- 建立分支、tag `p9-start`。
- **验收**：ADR 状态“接受”；依赖清单与资源布局明确；回滚路径清晰。

### P9-1 Electron 骨架与生命周期

#### P9-1.1 应用骨架

- 新增 `workbench/apps/dcode-desktop`：`package.json`、`tsconfig`、`src/main.ts`、`src/preload.ts`、`src/serverProcess.ts`、`src/paths.ts`、`src/windowState.ts`。
- `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`；preload 只暴露白名单 API。
- 开发/生产路径解析：`DCODE_*` 环境变量覆盖；生产从 `process.resourcesPath` 读取。
- **验收**：`pnpm --filter @dcode/desktop build` 通过；主进程可启动并打开空白窗口（资源缺失时给可读错误）。

#### P9-1.2 Server 托管

- `serverProcess.ts`：
  - 选空闲端口（默认 3030，占用则 ephemeral）；
  - 以打包 Node 启动 `entry-http.js`，注入 `ZCODE_SERVER_WORKSPACE`、`ZCODE_DATA_BASE_DIR`、`ZCODE_WEB_STATIC_ROOT`、`ZCODE_RUNTIME_HOST_PATH`、`PORT`；
  - 轮询 `/api/server-info`，超时 30s 失败并附日志尾部；
  - 退出时先 `taskkill /PID /T /F`（Windows）后等待；异常退出弹窗并提供“查看日志/重启”。
- **验收**：启动后窗口加载 `http://127.0.0.1:<port>`；关闭窗口后无残留 node 进程；端口冲突自动换端口。
- **验证**：`scripts/test-desktop-lifecycle.sh`（启动→健康→退出→无残留）；日志含启动参数与退出码。

#### P9-1.3 窗口与原生集成

- 单实例锁；第二实例聚焦已有窗口。
- 窗口状态（bounds/maximized）持久化到 `userData/window-state.json`，校验收缩到屏幕外。
- 菜单：文件（选择工作区目录→IPC 通知渲染层）、视图（重载/缩放/开发者工具仅 dev）、帮助（日志/关于）。
- 托盘：显示/退出；关闭窗口默认退出（可后续改为最小化托盘）。
- 外链用系统浏览器打开；阻止 `will-navigate` 离开本地 origin。
- preload API：`platform`、`pickDirectory()`、`openLogs()`、`getInfo()`。
- **验收**：第二实例不新开窗口；窗口位置重启恢复；外链不覆盖应用窗口。

### P9-2 原生目录选择接入

- `DirectoryPicker` 在检测到 `window.dcodeDesktop?.pickDirectory` 时显示“系统选择”按钮；选中后直接回填/确认工作区，Web 浏览保留。
- 类型声明 `vite-env.d.ts` 增加桌面桥接口。
- **验收**：桌面内点“系统选择”打开 Windows 目录对话框；取消无副作用；Web 构建无该按钮。
- **验证**：E2E（桌面烟测脚本注入 bridge 模拟）+ 手动截图。

### P9-3 自包含打包

#### P9-3.1 资源 staging

- 新增 `scripts/stage-desktop-resources.mjs`：
  - `resources/ui` ← `workbench/.work/zcode/apps/dcode-ui/dist`；
  - `resources/server` ← `packages/server/dist` + 外部依赖生产安装（固定版本）与 `THIRD-PARTY-NOTICES.md`；
  - `resources/runtime-host` ← `ZCODE_RUNTIME_HOST_PATH`；
  - `resources/node` ← `.tools/node-v24.23.0-win-x64/node.exe`；
  - 写 `resources/manifest.json`（版本、来源、哈希）。
- **验收**：staging 目录可在裸 Node 下启动 `entry-http.js` 并通过健康检查（不依赖 `.work`）。
- **验证**：`scripts/test-desktop-resources.sh` 在临时目录启动 staging server。

#### P9-3.2 electron-builder 与产物

- `electron-builder.config.js`：appId `dev.dcode.desktop`，productName `dcode`，Windows `nsis` + `portable`，`asar` + `asarUnpack`（原生模块），`extraResources` 指向 staging。
- `scripts/build-desktop.sh`：构建 UI → 构建 Server（若缺）→ staging → tsc/tsup → electron-builder。
- **验收**：产出 `win-unpacked/dcode.exe` 与 zip；安装包若网络/工具链允许则产出并记录。
- **验证**：`scripts/test-desktop-package.sh` 在临时 `userData` 下运行 `dcode.exe --smoke`，断言 JSON 中 `serverReady: true`、`windowLoaded: true`、`version` 正确。

### P9-4 回归与收口

- UI/桌面版本 `0.9.0`，关于页阶段 `Phase 9 · 桌面端`。
- 全量回归 + 桌面专项：生命周期、资源隔离、打包烟测、窗口状态。
- 文档：`docs/desktop-runbook.md`、`docs/runbook.md`、`README.md`、`progress/status.md`、`plans/roadmap.md`、`AGENTS.md`、`experience/log.md`。
- Gate `docs/phase-9-gate.md`：交付矩阵、产物哈希、回归结果、自评分、限制。
- 合并回 `main`，tag `p9-done`。

## 2. 依赖与顺序

```
P9-0 → P9-1.1 → P9-1.2 → P9-1.3 → P9-2 → P9-3.1 → P9-3.2 → P9-4
```

P9-2 可与 P9-3.1 并行；P9-3.2 依赖 staging 与壳构建。

## 3. 验收清单（Gate 前）

- [x] 双击 `dcode.exe` 自动起 Server、打开 UI，无外部 Node/ZCode 安装要求。
- [x] 关闭应用后无残留 node/server 进程；端口冲突可自愈。
- [x] 单实例、窗口状态、外链、菜单、托盘可用。
- [x] 原生目录选择可用，Web 端不受影响。
- [x] staging server 独立启动通过；打包烟测 `--smoke` 通过。
- [x] 全量回归绿；文档/Gate/版本/合并/tag 完成（Gate G9 / `v0.9.0`）。

## 4. 回滚策略

- 桌面壳独立于 Web/Server：删除 `workbench/apps/dcode-desktop`、`scripts/*desktop*` 与 ADR-005 即可回到 Phase 8 的 Web 形态。
- 不改核心、不改协议、不迁移 Web 数据；桌面数据目录独立（`userData/zcode-data`），删除不影响 Web。
- 打包失败不阻塞 Web 回归；Gate 记录失败原因与替代产物（zip/win-unpacked）。

## 5. 进度

| 任务 | 状态 | 证据 |
| --- | --- | --- |
| P9-0 | ✅ 完成 | ADR-005、本计划；tag `p9-start` |
| P9-1.1 | ✅ 完成 | `workbench/apps/dcode-desktop`（main/preload/paths/logger/windowState）；tsup 产出 `dist/main.cjs` + `preload.cjs` |
| P9-1.2 | ✅ 完成 | `serverProcess.ts`；`test-desktop-lifecycle.sh` PASS（启动/健康/退出/端口释放） |
| P9-1.3 | ✅ 完成 | 单实例/窗口状态/菜单/托盘/外链拦截/崩溃提示/preload 桥 |
| P9-2 | ✅ 完成 | `DirectoryPicker` “系统选择”；`DcodeDesktopBridge` 类型；Web 端不显示 |
| P9-3.1 | ✅ 完成 | `stage-desktop-resources.mjs`；隔离目录 staging 启动 PASS；44 个外部依赖 |
| P9-3.2 | ✅ 完成 | `zip` 199MB / `nsis` 154MB / `portable` 138MB；win-unpacked 与 portable 烟测曾 PASS |
| P9-4 | ✅ 完成 | 258 单测；11/11 回归 PASS；桌面四项全 PASS；Gate `docs/phase-9-gate.md`；tag `p9-done` / `phase-9-done` / `v0.9.0` |

## 6. 实现偏差与决策补记（2026-12-03）

- **Agent 运行时改用便携 Node，而不是 Electron-as-Node**：ZCode 的 `sanitizeZCodeRuntimeEnv` 会从 agent 子进程环境剔除 `ELECTRON_RUN_AS_NODE`，导致以 `electron.exe` 作为 `ZCODE_AGENT_SERVER_COMMAND` 时 agent 变成 GUI 进程并立即退出。现统一用 `stage/node/node.exe` 同时启动 Server 与 agent；代价是包体 +87MB。
- **Electron 版本固定为本机 44.7.0**：`electron-builder` 使用 `electronDist` 指向 `node_modules/electron/dist`，避免联网下载 45.6 超时。
- **`extraResources` 默认排除 `node_modules`**：新增 `afterPack` 钩子把 `stage/server/node_modules` 补拷到 `resources/server/node_modules`，保证 zip/nsis/portable 都带依赖。
- **Server 外置依赖自动发现**：`stage-desktop-resources.mjs` 扫描 `entry-http.js` 及 chunks 的 bare import，补齐 tsup 外置的 `hono/ws/zod` 等；按 `package.json.name` 定位真实包根（避免 `dist/cjs/package.json` 空壳）。
- **staging 测试必须复制到隔离目录**：否则 Node 会向上找到工作副本的 `node_modules`，掩盖缺依赖。
- **portable 启动器不转发 stdout**：`--smoke` 结果同时写入 `userData/logs/smoke.json`，打包测试优先读文件。
- **未启用 `signAndEditExecutable`**：当前 exe 图标/版本元数据未写入、无代码签名；Gate 记录为已知限制。
- **Electron 版本口径**：打包通过 `electronDist` 固定使用工作副本根 `node_modules/electron`（44.7.0）；`apps/dcode-desktop/package.json` 的开发依赖仍为 `^45.6.0`，仅影响 `pnpm start`，建议 Phase 10 统一。
- **桌面默认工作区**：`userData/workspace`（不是用户主目录）；可用 `DCODE_WORKSPACE` 覆盖。
