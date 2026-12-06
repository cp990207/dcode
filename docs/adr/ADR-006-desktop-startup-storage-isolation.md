# ADR-006：桌面启动反馈、稳定 UI 存储与 ZCode 元数据隔离

- **状态**：接受
- **日期**：2026-12-06
- **决策者**：caope
- **相关**：[ADR-005](ADR-005-electron-desktop-shell.md)、[优化计划](../plans/desktop-startup-workspace-isolation.md)

## 背景

dcode 桌面端存在三个相互独立但都影响日常使用的问题：启动静默且慢、workspace 重启丢失、ZCode 会话/用量元数据串库。随机端口导致 origin 型 `localStorage` 不稳定；ZCode CLI 的会话库又不读取 `ZCODE_DATA_BASE_DIR`。

## 决策

1. **启动反馈**：Electron ready 后立即创建并显示独立 splash，主窗口预创建但保持隐藏；Server 启动与 splash 加载并行。splash 展示初始化、本地服务、工作区加载、会话连接、完成/失败阶段。
2. **连接语义**：传输、项目与订阅就绪即发出 `connected`；会话恢复/创建后台执行并去重。UI 必须区分“服务已连接”和“会话尚未就绪”。
3. **稳定 UI 存储**：主进程独占 `userData/ui-storage.json`，提供 `dcode-*` 键的同步读写与原子落盘；preload 白名单暴露。UI 桌面优先使用该存储，普通浏览器回退 `localStorage`。
4. **元数据隔离**：Server/Agent 环境显式设置 `ZCODE_DATA_BASE_DIR`、`ZCODE_STORAGE_DIR`、`ZCODE_SESSION_DB_PATH`、`ZCODE_LOG_DIR`、`ZCODE_CREDENTIALS_FILE`、`ZCODE_PERSONAL_PROVIDER_CONFIG_FILE`、`ZCODE_HOME`、`ZCODE_DESKTOP_HOME_DIR`，全部锚定 dcode userData。清除可能继承的 Server root、builtin Provider 路径与会话库别名。
5. **HOME 边界**：桌面 Server/Agent 使用 dcode 专属 `HOME/USERPROFILE`，因为 MCP、skills、commands、plugin 同步等路径只认家目录。为保留 Git/SSH 等工具能力，在专属 home 中选择性 junction/copy `.ssh`、`.gitconfig`、shell 配置等安全白名单，绝不链接真实 `.zcode`。Web 启动脚本保留真实 HOME，只显式锚定 ZCode 数据路径，避免改变浏览器模式的工具家目录语义。
6. **版本**：产品版本升至 `0.13.0`。

## 后果

- 正面：双击即有反馈；UI 可用不再等待模型冷启动；workspace/会话/布局重启保留；用量库不再写入 ZCode。
- 负面：增加一个轻量 splash 与主进程存储模块；旧 origin 数据无法自动迁移；需要维护桌面存储白名单与元数据路径契约。
- 回滚：移除 splash、UI 存储适配与显式元数据环境，回到 ADR-005 行为；不涉及核心数据迁移。

## 验证

- `scripts/test-desktop-startup.mjs`
- `scripts/test-desktop-package.mjs` 双启动 workspace 断言
- `scripts/test-desktop-metadata-isolation.mjs` 哨兵库与 Provider/凭据隔离断言
- UI 49 文件 / 348 测试、相关 E2E、桌面七项、类型检查、Lint、核心边界与 doctor 20/20
- 全新独立验收代理真实复跑并返回 `passed=true`；最终 portable 解压 6.820s、双击到可用 10.344s，workspace 双启动保留，ZCode 哨兵不变
