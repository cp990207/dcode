# 桌面启动、工作区持久化与元数据隔离优化

> 状态：已完成（2026-12-06，独立验收 passed=true）
> 分支：`fix/desktop-startup-workspace-isolation`（基于 `main` @ `3a31015`）
> 目标版本：`0.13.0`

## 背景与目标

用户反馈三个问题：

1. 双击 dcode 后长时间无提示，不知道是否正在启动；
2. 添加并切换 workspace 后重启丢失；
3. dcode 的 MiniMax 用量出现在 ZCode 用量统计中，存在元数据串库风险。

本次只修改 `workbench/` 产品代码与仓库辅助脚本，不修改 ZCode Agent 核心和 `references/`。

## 已确认根因

- 桌面 Server 每次使用随机端口，UI 的 `localStorage` 按 origin 隔离；workspace 注册表、会话 ID、布局、模式偏好都会随端口变化丢失。
- 桌面启动在 Server 健康检查完成后才创建窗口；双击到首次可见反馈之间完全静默。
- UI 的 `connected` 状态在 `bootstrapSession()` 完成后才发出，模型/Agent 冷启动被错误地算进“连接中”。
- `ZCODE_DATA_BASE_DIR` 只覆盖 ZCode 服务层数据根；CLI 的 `storage.dir` 与 `storage.sessionDbPath` 仍默认解析到真实 `~/.zcode/cli`，用量表 `model_usage/turn_usage/tool_usage` 因此会写入 ZCode 共用数据库。

## 实施任务

### P0：调研、计划与分支

- [x] 读取现状、路线图、历史经验与 ADR。
- [x] 建立分支与验收标准。
- [x] 记录调研、ADR 与经验条目。

### P1：启动提速与过程提示

- [x] portable 增加 NSIS 解压 splash，并改用 ZIP 直接展开，避免 7z 临时目录 + CopyFiles 双写。
- [x] 增加独立 Electron splash 窗口，双击后尽快显示阶段、当前步骤与进度。
- [x] 主窗口预创建、Server 启动与 splash 加载并行，减少串行等待。
- [x] 健康检查缩短轮询间隔并增加请求超时。
- [x] UI 传输/项目/订阅就绪即发出 `connected`；会话恢复/创建改为后台任务并去重。
- [x] 会话启动期间显示“正在启动会话…”，失败时保留可重试错误态。
- [x] 记录 `splashShownMs/serverReadyMs/windowLoadedMs/uiConnectedMs/totalMs`。

### P2：workspace 与 UI 偏好持久化

- [x] Electron 主进程拥有 `userData/ui-storage.json`，提供同步、原子、大小受限的 `dcode-*` 键值存储。
- [x] preload 暴露白名单存储 API；UI 增加桌面优先、浏览器回退的存储适配层。
- [x] workspace 注册表、会话 ID、client ID、布局、模式、设置分区和诊断事件统一迁移到稳定存储。
- [x] 旧 `localStorage` 数据在当前 origin 仍可读；跨随机端口的历史数据无法自动迁移，文档明确首次升级需重新添加 workspace。

### P3：ZCode 元数据隔离

- [x] 显式设置 `ZCODE_STORAGE_DIR` 与 `ZCODE_SESSION_DB_PATH` 到 dcode 数据根。
- [x] 显式设置 `ZCODE_CREDENTIALS_FILE`、`ZCODE_PERSONAL_PROVIDER_CONFIG_FILE`、`ZCODE_HOME`、`ZCODE_DESKTOP_HOME_DIR`。
- [x] 清除可能继承自 ZCode/Shell 的 `ZCODE_SERVER_ROOT`、builtin Provider 路径和会话库别名，避免覆盖顺序造成旁路。
- [x] 桌面 Server/Agent 使用 dcode 专属 `HOME/USERPROFILE`，并在其中保留 `.ssh`、`.gitconfig`、shell 配置等安全白名单；绝不链接真实 `.zcode`。Web 模式保留真实 HOME。
- [x] 烟测输出非敏感元数据路径，自动化验证 dcode 数据库落点与 ZCode 哨兵库不变。

### P4：测试与文档

- [x] 新增 `scripts/test-desktop-startup.mjs`。
- [x] 扩展 `scripts/test-desktop-package.mjs`：同一 userData 连续两次启动，验证 workspace 持久化与 origin 无关。
- [x] 新增 `scripts/test-desktop-metadata-isolation.mjs`：真实 Server/Agent + mock Provider，验证会话/用量库隔离。
- [x] UI 单测、Provider/UX/smoke E2E、启动/数据工具、桌面四项、类型检查、Lint、核心边界与 doctor。
- [x] 更新运行手册、路线图、状态、经验记录与版本。

### P5：收口

- [x] 独立验证者真实命令复跑并返回 `passed=true`。
- [x] 合并 `main`，构建最终产物并打 `v0.13.0`。

## 实施结果（2026-12-06）

- 启动：portable NSIS 显示 150×57 解压 splash，并启用 `portable.useZip`；Electron 独立 splash 在进程内约 **269 ms**（portable 解压后约 **1938 ms**）出现。Server 与 splash 并行启动，健康检查改为 100ms 轮询 + 1s 超时。
- 可用性（独立验收最终复跑）：win-unpacked 实测 splash **269 ms** / Server **1026 ms** / UI connected **1397 ms** / 总计 **1423 ms**；portable 实测解压 **6820 ms** / 内部总计 **3524 ms** / 双击到可用 **10344 ms**。同版本多次 portable 解压 6.820–10.610s、双击到可用 10.344–13.651s，存在磁盘/缓存波动。
- 对比：portable 解压 **50.008s → 6.820–10.610s**；双击到可用 **59.4s → 10.344–13.651s**。portable 体积 **131,593,845 → 193,801,193 bytes**（约 125.5 → 184.8 MiB），是 ZIP 直接展开避免双写的明确取舍。
- 持久化：主进程 `ui-storage.json` 原子存储覆盖 workspace、会话/client ID、布局、模式、设置分区与诊断；双启动测试在 origin 变化时仍恢复 workspace 与 activePath。
- 隔离：Provider、凭据、CLI 存储、会话/用量库、日志与 mailbox 全部锚定 `userData/zcode-data`；桌面专属 HOME 仅保留安全白名单。哨兵 ZCode 数据库、Provider、凭据哈希均不变。
- 审查修复：启动中途退出会 abort 健康检查并等待 Server 子进程清理；Web 数据根改用 `DCODE_DATA_DIR`，shell wrapper 显式 `unset` 继承别名；会话 bootstrap 与 open 使用 transport epoch + 捕获 agent 防止旧任务跨代际写回；UI 存储落盘失败会记录诊断并保留浏览器回退，诊断上报有重入保护。
- 回归：UI **49 文件 / 348 测试**；工程/环境契约 **13/13**；smoke/provider/UX/resilience PASS；视觉 **52 张** PASS；启动 5 组、数据 5 组、桌面 **7/7** PASS；核心边界与 doctor **20 OK / 0 WARN / 0 FAIL**。
- 独立验收：全新 `goal-verify` 代理真实复跑上述命令并返回 `passed=true`；启动中退出探针 `orphanServerPids=[]`，workspace 双启动 `persisted`，元数据哨兵 `unchanged`。

## 验收标准

1. 启动测试记录完整阶段时序，splash 先于 Server 就绪出现，UI 在 8 秒内进入 connected。
2. 同一 userData 两次启动即使 origin 不同，第二次仍保留用户 workspace 与 activePath；事实源必须是 `ui-storage.json`，不能依赖端口恰好复用。
3. dcode 的 Provider、凭据、CLI 存储、会话/用量库均位于 `DCODE_USER_DATA_DIR` 下；伪造的 ZCode home 哨兵数据库与配置文件哈希不变。
4. UI 单测、相关 E2E、桌面构建/七项测试、类型检查、Lint、核心边界与 doctor 全部通过。
5. 独立验收通过，产物来自最终提交且工作区干净。

## 非目标

- 不修改 ZCode Agent 核心、V4 协议或 `references/`。
- 不迁移 ZCode 已有历史会话/用量到 dcode，也不删除 ZCode 数据。
- 不修改系统或用户级环境变量；桌面工具通过专属 home 中的安全白名单继续访问 Git/SSH 配置。
- 不实现自动更新、签名或 macOS/Linux 打包。
