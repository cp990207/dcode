# 桌面启动、workspace 持久化与元数据隔离调研

- 日期：2026-12-06
- 范围：dcode Windows 桌面端、UI 持久化、ZCode 数据根解析
- 约束：ZCode 核心与 `references/` 只读

## 1. 启动基线

对现有 `win-unpacked/dcode.exe --smoke` 使用全新临时 userData 实测：

- 总耗时：**6122 ms**
- `starting desktop` 到 `server ready`：约 **1341 ms**
- Server 就绪到 UI connected/进程退出：约 **4781 ms**

当前 `bootstrap()` 在 Server 健康检查完成后才创建 `BrowserWindow`，因此前 1.3 秒没有任何窗口反馈。UI 连接又在 `bootstrapSession()` 完成后才发出 `connected`，把 Agent/模型冷启动算进连接等待。

对用户实际使用的 portable 单文件版另行实测：NSIS 启动器每次静默解压约 **50.0 秒**，内部 Electron 到 Server 健康约 **3.4 秒**，Server 健康到 UI connected 约 **6.0 秒**，双击到可用约 **59.4 秒**。stock portable 模板未配置 splash，且 7z 分支先解压到 `$PLUGINSDIR\\7z-out` 再 `CopyFiles`，每次启动双写约 1.1GB。

## 2. workspace 丢失根因

- 桌面 Server 使用随机空闲端口，UI origin 每次启动变化。
- `dcode-workspaces:v1`、会话 ID、client ID、布局、模式与设置分区均使用 `localStorage`。
- Electron 的 localStorage 按 origin 隔离，随机端口导致这些键在重启后不可见。
- 主题已在 Phase 11 改用主进程 `theme.json`，证明该origin 问题确实存在。

## 3. 元数据串库根因

桌面已设置 `ZCODE_DATA_BASE_DIR=<userData>/zcode-data`，服务层 Provider/凭据/任务索引会落到该目录。但 CLI 配置适配器另有两个独立入口：

- `ZCODE_STORAGE_DIR` → `storage.dir`
- `ZCODE_SESSION_DB_PATH` / `ZCODE_SESSION_DB` → `storage.sessionDbPath`

未设置时，CLI 会话库默认是 `join(homedir(), ".zcode", "cli", "db", "db.sqlite")`。用量服务明确从 Agent 数据库的 `model_usage/turn_usage/tool_usage` 读取，因此 dcode 的 MiniMax 用量会进入 ZCode 共用统计。

## 4. 方案比较

### 启动提示

| 方案 | 结论 |
| --- | --- |
| 仅延长“连接中”文案 | 拒绝：Server 启动阶段仍无窗口 |
| Server 就绪后再弹 splash | 拒绝：最需要反馈的前半段仍静默 |
| NSIS portable splash + Electron 独立 splash | **采用**：分别覆盖解压与 Server/UI 阶段 |
| 传输就绪即 connected，会话后台启动 | **采用**：避免模型冷启动阻塞可用 UI |

### workspace 持久化

| 方案 | 结论 |
| --- | --- |
| 固定端口 | 拒绝：端口冲突与多实例场景脆弱 |
| 自定义稳定 protocol | 暂缓：改造面大，当前不需要 |
| Electron 主进程 `ui-storage.json` + preload API | **采用**：稳定、原子、可测试、浏览器回退 |

### 元数据隔离

| 方案 | 结论 |
| --- | --- |
| 仅 `ZCODE_DATA_BASE_DIR` | 拒绝：已证实不覆盖 CLI 会话/用量库 |
| 改写 HOME/USERPROFILE | 单独采用：MCP/skills/commands/plugin 只认家目录，必须隔离；同时在专属 home 保留 `.ssh`、`.gitconfig`、shell 配置等安全白名单 |
| 显式锚定 ZCode 数据根、CLI 存储、会话库、凭据、Provider、遥测 home | **采用**：与专属 HOME 一起覆盖全部 ZCode 元数据路径 |

## 5. 风险与兼容

- 旧随机端口 origin 中的 workspace 无法自动迁移；升级后需重新添加一次，之后永久保留。
- 会话恢复改为后台任务，需要去重与 transport epoch 防护，避免重连时旧任务污染新连接。
- 继承自 Shell 的 ZCode 路径变量必须大小写不敏感清除后重设，否则 Windows 环境可能出现双键覆盖。
- 不读取、不迁移、不删除 ZCode 现有数据；测试使用伪造 home 与哨兵数据库。
- 桌面专属 home 中的 `.ssh`/`.gitconfig` 等是兼容工具的白名单链接，不包含 `.zcode`；Web 模式保留真实 HOME。

## 6. 实施与验证证据（2026-12-06）

### 启动

| 指标 | 0.12.0 基线 | 0.13.0 实测 |
| --- | --- | --- |
| portable NSIS 解压 | 50.008s | 6.820s（独立验收最终复跑；同版本 6.820–10.610s） |
| portable 双击到 UI 可用 | 59.4s | 10.344s（独立验收最终复跑；同版本 10.344–13.651s） |
| win-unpacked splash | 无 | 269ms |
| win-unpacked Server ready | 约 1.3s | 1026ms |
| win-unpacked UI connected | 总计 6.122s | 1397ms |
| win-unpacked 总计 | 6122ms | 1423ms |

证据：`artifacts/desktop-startup/report.json` 与桌面烟测 JSON。NSIS 改用 ZIP 直接展开，避免 `7z-out → CopyFiles` 双写；portable 体积从 131,593,845 增至 193,801,193 bytes（约 125.5 → 184.8 MiB），zip/NSIS 基本持平。splash 覆盖解压与 Server/UI 两段，UI 在传输/项目/订阅就绪后即 connected，会话引导独立显示“正在启动会话…”。

### workspace 与 UI 偏好

- 同一 userData 连续启动两次，第二次 workspace 列表与 activePath 恢复；测试读取 `ui-storage.json` 断言事实源，不再要求 origin 必须不同。
- 启动器优先复用 `server.log` 最后端口，以便迁移当前 origin 的旧 localStorage；端口冲突时回退随机端口，持久化不受影响。
- 旧随机端口历史数据无法自动发现，首次升级可能需重新添加 workspace。

### 元数据隔离

- smoke 输出 `realHome` 与 `metadataPaths`；所有 ZCode 路径均位于 dcode userData 下。
- 伪造 ZCode home 中预置 SQLite 哨兵表、Provider 与凭据；启动真实 Server/Agent + mock Provider 并等待 session ready 后，dcode 数据库含 `session/model_usage/turn_usage/tool_usage`，哨兵数据库与两个配置文件 SHA-256 均不变，且未产生 WAL/SHM。
- 桌面专属 HOME 只链接/复制安全白名单，不链接真实 `.zcode`；Web 模式 `--keep-home` 保留真实 HOME。

### 回归

- UI：49 文件 / 348 测试 PASS。
- 工程/环境契约：13/13 PASS。
- E2E：smoke、provider、UX、resilience PASS；视觉 52 张 PASS（±2 AA 容差，≤0.1% 像素）。
- 工具：启动 5 组、数据 5 组 PASS。
- 桌面：7/7 PASS（工程契约、staging、生命周期、win-unpacked、portable、双启动 workspace、元数据隔离）。
- 核心边界通过；doctor **20 OK / 0 WARN / 0 FAIL**；类型检查与 Lint 通过（549 条存量 warning、0 error）。

### 独立验收

全新 `goal-verify` 代理在提交 `34d7a24db5f492c5c2ea40bfaa1713d2eb838d92` 上真实复跑，返回：

```json
{"passed":true,"reason":"全部验收命令通过：HEAD 与工作区正确，UI 348/348、契约 13/13、桌面 7/7 均通过，产物版本匹配且最新报告 connected=true。"}
```

其最终桌面复跑证据：win-unpacked `totalMs=1423`、`startupAbort.orphanServerPids=[]`；portable `extractionMs=6820`、`totalMs=3524`；workspace `persisted`；metadata `sentinel=unchanged`。
