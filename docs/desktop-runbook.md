# dcode 桌面端运行手册（Phase 12）

> 适用：Windows 10/11 x64。桌面端 = Electron 壳 + 自包含 ZCode Server + dcode UI。
> 源码：`workbench/apps/dcode-desktop`；构建脚本：`scripts/build-desktop.sh`；打包配置：`electron-builder.config.cjs`。

## 1. 构建与产物

```bash
# 完整构建（UI → Server/CLI desktop-agent → 桌面主进程 → staging → zip/nsis/portable）
bash scripts/build-desktop.sh

# 只构建某个目标
bash scripts/build-desktop.sh portable
bash scripts/build-desktop.sh dir
```

产物目录：

```
workbench/.work/zcode/apps/dcode-desktop/release/
  win-unpacked/dcode.exe          # 免安装目录版
  dcode-0.12.0-win-x64.zip         # 便携 zip
  dcode-0.12.0-win-x64.exe         # NSIS 安装包
  dcode-0.12.0-portable.exe        # 单文件便携版
```

国内网络构建 electron-builder 时可加镜像：

```bash
ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ \
  bash scripts/build-desktop.sh
```

## 2. 运行

- 免安装：直接双击 `release/win-unpacked/dcode.exe`。
- 便携版：双击 `dcode-0.12.0-portable.exe`（首次自解压，略慢）。
- 安装包：双击 `dcode-0.12.0-win-x64.exe`，可选安装目录。

启动流程：Electron → 选空闲端口 → 便携 Node 启动 `resources/server/entry-http.js` → 健康检查 → 加载 `http://127.0.0.1:<port>` → 显示窗口。

## 3. 数据与日志

| 内容 | 默认路径 |
| --- | --- |
| 用户数据（窗口状态、缓存） | `%APPDATA%\dcode` |
| ZCode 数据 / Provider 配置 | `%APPDATA%\dcode\zcode-data\.zcode\v2` |
| 默认工作区 | `%APPDATA%\dcode\workspace` |
| 桌面日志 | `%APPDATA%\dcode\logs\desktop.log` |
| Server 日志 | `%APPDATA%\dcode\logs\server.log` |
| 烟测结果 | `%APPDATA%\dcode\logs\smoke.json` |
| 主题偏好（light/dark） | `%APPDATA%\dcode\theme.json` |

日志按 5MB 轮转为 `*.log.1`。菜单“文件 → 打开日志目录”可直接打开。

## 4. 环境变量（开发/排障）

| 变量 | 作用 |
| --- | --- |
| `DCODE_USER_DATA_DIR` | 覆盖 `userData`（测试隔离用） |
| `DCODE_WORKSPACE` | 覆盖默认工作区 |
| `DCODE_RESOURCE_ROOT` | 开发态 staging 目录（默认 app 目录下 `stage`） |
| `DCODE_NODE_EXE` | staging 使用的便携 Node 路径 |
| `ZCODE_RUNTIME_HOST_PATH` | `zcode-runtime-host.exe` 路径 |
| `DCODE_DESKTOP_QUIET` | 不把桌面日志写到 stdout |
| `ELECTRON_BUILDER_BINARIES_MIRROR` | electron-builder 二进制镜像 |

## 4.1 主题与原生外观（Phase 11）

- 应用内主题切换会同步 Windows 原生菜单栏/标题栏，并写入 `userData/theme.json`。
- 启动时主进程先读取 `theme.json` 再创建窗口，避免暗色启动闪白；渲染进程首帧通过 `--dcode-theme=` 注入值，不依赖随机端口下的 localStorage。
- 排障：
  - 亮色应用主题下原生菜单仍是深色：确认 `theme.json` 内容为 `{"theme":"light"}`，并检查 `logs/smoke.json` 的 `themeSource` / `shouldUseDarkColors` / `uiTheme`。
  - 主题切换后重启丢失：检查 `%APPDATA%\dcode` 是否可写；桌面端不使用 Web 的 localStorage 作为事实源。
- `dcode.exe --smoke` 会输出并落盘 `themeSource`、`shouldUseDarkColors`、`uiTheme`，`scripts/test-desktop-package.mjs` 预置 dark 主题并断言三者一致。

## 5. 自包含 staging 布局

```
stage/
  ui/                 dcode UI dist
  server/
    entry-http.js     ZCode Server
    zcode.cjs         desktop-agent 压缩 bundle（无 sourcemap）
    package.json      {"type":"module"}
    node_modules/     外置依赖（仅运行时文件；含 node-pty win32-x64、keyring win32-x64）
  tools/runtime-host/zcode-runtime-host.exe
  node/node.exe       便携 Node 24.23
  icon.png            256x256
  manifest.json       版本 + Agent 模式 + 关键文件哈希 + 运行树哈希
```

生成：`node scripts/stage-desktop-resources.mjs`。它会扫描 server dist 的 bare import，自动补齐 tsup 外置依赖；拒绝普通 CLI 调试 bundle，并裁剪 `.map/.pdb/.obj/.iobj/.ipdb/.tlog`。

## 6. 测试

```bash
# 桌面四项：staging 隔离启动 / 生命周期 / win-unpacked / portable
bash scripts/test-desktop.sh

# 单项
bash scripts/test-desktop-resources.sh
bash scripts/test-desktop-lifecycle.sh
bash scripts/test-desktop-package.sh
DCODE_DESKTOP_EXE=<portable.exe> bash scripts/test-desktop-package.sh

# 包体与 staging 度量（JSON 证据）
node scripts/measure-desktop-size.mjs --out artifacts/desktop-optimization/after.json
```

- `test-desktop-resources` 会把 stage 复制到工作副本之外，避免父级 `node_modules` 掩盖缺依赖；重算 manifest tree hash，并实际 `require(node-pty/ssh2/keyring)`。
- `test-desktop-lifecycle` 使用 `--auto-quit-ms` 走 `before-quit` 正常退出，验证端口释放；测试环境会移除 `ELECTRON_RUN_AS_NODE`。
- `test-desktop-package` 使用 `--smoke`；校验 manifest、UI/app 版本与 locale 集合；portable 启动器不转发 stdout，因此读 `userData/logs/smoke.json`。
- portable 不存在时 `test-desktop.sh` 直接失败，不再跳过却打印 PASS。

## 7. 故障排查

| 现象 | 排查 |
| --- | --- |
| 双击无窗口/秒退 | 看 `logs/desktop.log` 是否有 `startup failed`；确认 `resources/server`、`node`、`tools/runtime-host` 存在 |
| `ERR_MODULE_NOT_FOUND` | staging 缺外置依赖；重跑 `stage-desktop-resources.mjs`，确认扫描列表含该包 |
| `Server exited before ready` | 看 `logs/server.log` 尾部；常见为缺 `node.exe`、缺 runtime host、端口冲突 |
| UI 一直“连接中” | 确认 `ZCODE_SERVER_AUTH_TOKEN` 流程与 `?token=` 加载；看 server.log 是否 401 |
| 关闭后端口仍占用 | `taskkill /PID <pid> /T /F`；确认没有手动启动的 `node entry-http.js` |
| 安装包/便携版启动失败但 win-unpacked 正常 | 检查 `afterPack` 是否把 `server/node_modules` 拷进 `resources/server` |
| exe 图标/版本是默认 Electron | 已知限制：`signAndEditExecutable: false`；需要签名/图标元数据时另立任务 |

## 8. 升级

1. 更新工作副本/references（按 `docs/upgrade-runbook.md`）。
2. `bash scripts/build-desktop.sh` 重新构建 UI、Server、CLI desktop-agent、staging 与安装包。
3. 用 `bash scripts/test-desktop.sh` 验证。
4. 用新 `win-unpacked` 覆盖旧安装目录，或分发新 zip/安装包。

桌面数据目录与 Web 模式隔离；升级不迁移数据。

## 9. 已知限制

- 仅 Windows x64 验证；未做 macOS/Linux。
- 未签名、未写 exe 图标/版本元数据、无自动更新。
- 包体较大（Electron + Node + 原生依赖，优化后压缩产物约 126–180 MiB）。
- 便携版自解压启动略慢；数据仍写入 `%APPDATA%\dcode`，不写安装目录。
- 单实例、单 Server；不支多窗口/多实例并行。
