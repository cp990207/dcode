# ADR-005：桌面端采用 Electron + 自包含资源

- **状态**：接受
- **日期**：2026-12-03
- **决策者**：caope
- **相关**：[ADR-001](ADR-001-integration-architecture.md)、[ADR-002](ADR-002-ui-integration.md)、[Phase 9 计划](../plans/phase-9-desktop.md)

## 背景

dcode 目前是“ZCode Server 托管构建后的 Web UI”，通过 `scripts/start-dcode.sh` 启动，浏览器访问 `http://127.0.0.1:3030`。日常使用仍需要终端、Node、已安装 ZCode 的 runtime host，不符合“双击即用的桌面工作台”目标。

约束：

- 不修改 ZCode Agent 核心与 V4 协议。
- UI 已由 Vite 构建为静态产物；Server 是 Node HTTP/WS 服务，入口 `packages/server/dist/entry-http.js`。
- Server 运行时需要外部原生依赖（`node-pty`、`ssh2`、`@napi-rs/keyring` 等）与 `zcode-runtime-host.exe`。
- 单人在 Windows 10/11 维护；Node 24 便携版已在 `.tools/`。
- 数据本地优先；密钥仍只放本地配置；安装包不携带 Key。
- 工作副本约 4GB，不能整体打包；必须按运行所需产物 staging。

## 候选方案

| 方案 | 优点 | 缺点 | 风险 | 结论 |
| --- | --- | --- | --- | --- |
| **Electron + 便携 Node + 资源 staging** | 与 ZCode/DSH 桌面端同栈；Node server 原样运行；TS 单语言；electron-builder 成熟；Windows 安装包/便携版现成 | 包体大（Electron + Node + Server 约 200MB+）；需要处理原生模块与进程树 | 中 | **采用** |
| Tauri + Node sidecar | 包体小、WebView2 系统自带 | 需要 Rust 工具链；sidecar 打包/签名/权限更复杂；团队无 Rust 经验 | 中高 | 拒绝（本阶段） |
| 瘦壳，依赖已安装 ZCode | 开发量最小 | 换机/分发不可用；版本受已装 ZCode 影响；不满足“自包含可分发” | 高 | 拒绝 |
| 浏览器 PWA/快捷方式 | 最轻、零新依赖 | 无进程托管、托盘、原生对话框；仍需先启 Server | 低但体验不达标 | 拒绝 |
| 重写为原生/其他 UI 壳 | 理论最优体验 | 违背“复用 ZCode 能力 + 现有 UI”的架构方向 | 极高 | 拒绝 |

## 决策

1. **Electron 主进程作为桌面壳**，加载本机 Server 托管的 dcode UI（`http://127.0.0.1:<port>`），不复制 UI 逻辑。
2. **自包含运行栈**：打包便携 Node 24、Server dist 与外部依赖、`zcode-runtime-host.exe`、UI dist 到 `resources/`；不要求用户预装 Node/ZCode。
3. **进程模型**：单实例、单 Server；Electron 启动时选空闲端口、spawn Server、健康检查后开窗；退出时按进程树清理。
4. **数据目录**：`app.getPath("userData")/zcode-data`；默认工作区 `app.getPath("userData")/workspace`（可用 `DCODE_WORKSPACE` 覆盖），可在应用内切换；与 Web 模式的数据目录隔离。
5. **安全默认**：`contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`；preload 仅暴露 `pickDirectory/openLogs/getInfo` 白名单；阻止导航离开本地 origin。
6. **产物**：Windows `win-unpacked` + zip 为必交付；NSIS 安装包在工具链/网络允许时产出，不作为硬门控。
7. **版本**：桌面端与 UI 共用产品版本（Phase 9 为 `0.9.0`）；Server/核心版本写入 `resources/manifest.json` 与关于页。

## 后果

- 正面：
  - 双击可用，不再依赖终端与全局 Node；
  - Web 模式完全保留，桌面壳是独立 app，可单独回滚；
  - 资源分层清晰，升级 Server/UI 只需替换对应目录；
  - 与 ZCode/DSH 桌面端架构一致，后续可借鉴托盘、更新、原生能力。
- 负面：
  - 安装包体积大（Electron + Node + 原生依赖，优化后压缩产物约 126–180 MiB）；
  - 需要维护 staging 脚本与原生模块 ABI/平台差异；
  - Windows 进程树清理、路径含空格/中文、杀软误报需要实测；
  - 无自动更新与签名，首版靠手动替换 zip。
- 实现补记（2026-12-03）：
  - **Agent 未使用 Electron-as-Node**：ZCode 的 `sanitizeZCodeRuntimeEnv` 会从 agent 子进程剔除 `ELECTRON_RUN_AS_NODE`，以 electron.exe 作为 agent 命令会变成 GUI 进程并立即退出。实际用便携 `node.exe` 同时启动 Server 与 agent，代价是 +87MB。
  - `electron-builder` 的 `extraResources` 默认排除 `node_modules`，用 `afterPack` 补拷 `server/node_modules`。
  - Electron 统一固定为 44.7.0：桌面 app 的 `package.json`、pnpm lock、打包配置与 lifecycle 测试使用同一版本；配置通过 app 的 `createRequire` 解析 Electron，避免本地/hoisted 安装差异。
  - 当前 `signAndEditExecutable: false`：未做代码签名，exe 图标/版本元数据未写入。
- 后续动作：
  - 自动更新（需发布基础设施与签名）另立 ADR；
  - macOS/Linux 打包在 Windows 验证通过后评估；
  - 若包体成为问题，再评估 Tauri/系统 Node 方案。

## 验证

- `scripts/test-desktop-resources.sh`：staging 目录在裸 Node 下启动并通过 `/api/server-info`。
- `scripts/test-desktop-lifecycle.sh`：启动→健康→退出→无残留进程；端口冲突自愈。
- `scripts/test-desktop-package.sh`：`dcode.exe --smoke` 输出 `serverReady/windowLoaded/version` 全为真。
- 手工：双击 `win-unpacked/dcode.exe`，切换工作区、发送 mock/真实请求、关闭后任务管理器无 node 残留。

失败信号：

- 打包后因原生模块 ABI/路径失败无法启动；
- 退出后残留 node/server 进程；
- 用户数据写入安装目录导致无权限；
- 资源缺失但 UI 静默空白（必须有可读错误与日志路径）。

## 回滚

- 删除 `workbench/apps/dcode-desktop`、桌面 staging/打包脚本与 ADR-005，即回到 Phase 8 的 Web 形态。
- 不修改核心/协议，不迁移 Web 数据；桌面数据目录独立，可直接删除。
