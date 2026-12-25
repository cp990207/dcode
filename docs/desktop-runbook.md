# dcode 桌面端运行手册（Phase 13）

> 适用：Windows 10/11 x64。桌面端 = Electron 壳 + 自包含 ZCode Server + dcode UI。
> 源码：`workbench/apps/dcode-desktop`；构建脚本：`scripts/build-desktop.sh`；打包配置：`electron-builder.config.cjs`。

## 1. 构建与产物

```bash
# 完整构建（UI → Server/官方 Agent 与插件运行时 → 桌面主进程 → staging → zip/nsis/portable）
bash scripts/build-desktop.sh

# 只构建某个目标
bash scripts/build-desktop.sh portable
bash scripts/build-desktop.sh dir

# 开发预览：不复制约 1.08 GiB 产物到根目录 release/
DCODE_SKIP_PUBLISH=1 bash scripts/build-desktop.sh dir

# 强制全量重建 Server/CLI（一般不需要；核心/补丁/lockfile 变化会自动失效缓存）
DCODE_FORCE_RUNTIME_BUILD=1 bash scripts/build-desktop.sh
```

Server/CLI/官方 Agent 运行时按源码树、核心补丁、lockfile、Node/平台和关键产物哈希复用；UI-only 改动不会重复重建运行时。缓存包含 Node 版本，直接用系统 Node 检查可能看到 `current=false`，这是预期的工具链隔离。构建日志会输出每个阶段的 `[+Ns]` 和总耗时。

日常查找与分发统一使用仓库根目录的 `release/`：

```
release/
  win-unpacked/dcode.exe          # 免安装目录版（构建存在时发布）
  dcode-0.20.0-win-x64.zip         # 便携 zip
  dcode-0.20.0-win-x64.exe         # NSIS 安装包
  dcode-0.20.0-portable.exe        # 单文件便携版
  manifest.json                   # 版本、目标、大小与 SHA-256
```

electron-builder 的内部工作目录仍为 `workbench/.work/zcode/apps/dcode-desktop/release/`；构建脚本在完成后把产物发布到根目录 `release/`，避免破坏现有测试路径。

发布收尾只保留当前版本的正式分发文件；内部 `release/`、Server/UI/CLI `dist/`、过期 E2E 与桌面临时目录均可在验收后清理，下次构建会重新生成。验收 JSON、截图、README 与旧版回滚备份继续保留在 gitignored 的 `artifacts/` 中。

国内网络构建 electron-builder 时可加镜像：

```bash
ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ \
  bash scripts/build-desktop.sh
```

## 2. 运行

- 免安装：直接双击仓库根目录 `release/win-unpacked/dcode.exe`。
- 便携版：双击仓库根目录 `release/dcode-0.20.0-portable.exe`。NSIS 在后台完成 ZIP 直接展开，内部 Electron 显示唯一的阶段启动页。
- 安装包：双击仓库根目录 `release/dcode-0.20.0-win-x64.exe`，可选安装目录。

启动流程：portable 后台解压（无第二个 splash）→ Electron 独立 splash（初始化 / 本地服务 / 工作区 / 会话连接）→ 主窗口预创建并保持隐藏 → 便携 Node 启动 `resources/server/entry-http.js` → 健康检查通过后加载 `http://127.0.0.1:<port>` → UI 传输与订阅就绪即进入可用状态；会话恢复/创建在后台继续，并显示“正在启动会话…”。

Electron splash 使用高优先级 always-on-top，并在显示时重新置顶、聚焦。原生窗口与 HTML 根/body 均透明，只保留一张不透明初始化卡片，避免 frameless 窗口底色形成第二个外框。桌面日志记录 `splashShownMs/serverReadyMs/windowLoadedMs/uiConnectedMs/totalMs`，烟测 JSON 同时输出这些阶段、`splashAlwaysOnTop=true` 与 `splashSurface` 计算样式，便于确认启动是否卡在解压、Server 或会话引导，并验证页面没有外层不透明表面。

### 2.1 官方能力资产

桌面包随 Agent 一起携带官方插件与内置 Skills 包，首次启动即可发现默认启用的 MCP、Skills 与 Commands。构建链复用上游 `prepare-agent-node-bundle.mjs`，把官方插件 runtime 放到 `resources/server/packages/*-plugin`，把内置技能包放到 `resources/server/packages/bundled-skills`。

这些是只读产品资源，不等于共享真实 ZCode 配置。MCP 用户配置、插件启停与插件数据仍写入 dcode 专属 userData；真实 `~/.zcode` 的数据库、Provider 与凭据继续隔离。若能力页为空，先点“刷新”，再检查 `logs/server.log` 与 `zcode-data/.zcode/cli/log/` 中是否存在 `Bundled skill pack unavailable` 或插件 seed 失败。

## 3. 数据与日志

| 内容 | 默认路径 |
| --- | --- |
| 用户数据（窗口状态、缓存） | `%APPDATA%\dcode` |
| 稳定 UI 存储（workspace、会话 ID、布局等） | `%APPDATA%\dcode\ui-storage.json` |
| ZCode 数据根 | `%APPDATA%\dcode\zcode-data` |
| Provider / 凭据 | `%APPDATA%\dcode\zcode-data\.zcode\v2` |
| 对话历史 / 来源快照 | `%APPDATA%\dcode\chat\conversations\`、`%APPDATA%\dcode\chat\index.json` |
| 对话搜索设置（仅元数据） | `%APPDATA%\dcode\chat\settings.json` |
| 独立搜索 Key（safeStorage/DPAPI 密文） | `%APPDATA%\dcode\chat\search-credentials.json` |
| CLI 会话 / 用量数据库 | `%APPDATA%\dcode\zcode-data\.zcode\cli\db\db.sqlite` |
| CLI 日志 | `%APPDATA%\dcode\zcode-data\.zcode\cli\log` |
| 消息 mailbox | `%APPDATA%\dcode\zcode-data\.zcode\mailbox` |
| 桌面专属 HOME（MCP/skills/commands/plugin） | `%APPDATA%\dcode\zcode-data` |
| 默认工作区 | `%APPDATA%\dcode\workspace` |
| 桌面日志 | `%APPDATA%\dcode\logs\desktop.log` |
| Server 日志 | `%APPDATA%\dcode\logs\server.log` |
| 烟测结果 | `%APPDATA%\dcode\logs\smoke.json` |
| 主题偏好（light/dark） | `%APPDATA%\dcode\theme.json` |

日志按 5MB 轮转为 `*.log.1`。菜单“文件 → 打开日志目录”可直接打开。

`chat/search-credentials.json` 只保存独立搜索 Key 的 `safeStorage` 密文（Windows DPAPI），`chat/settings.json` 不含 Key。备份桌面数据时需包含整个 `chat/` 目录；DPAPI 密文可能绑定当前 Windows 用户/机器，恢复到另一用户或机器后可能无法解密，此时应在「设置 → 对话 → 网页搜索」重新录入 Key。该文件仍属敏感数据，不要上传或提交。

`ui-storage.json` 由 Electron 主进程独占写入，采用临时文件 + rename 原子替换；UI 只通过 preload 白名单访问 `dcode-*` 键。普通浏览器模式仍回退到 `localStorage`。

桌面 Server/Agent 不读取真实 `~/.zcode`：显式环境变量把 Provider、凭据、CLI 存储、会话/用量库、日志与 mailbox 全部锚定到 dcode 数据根，并把 `HOME/USERPROFILE` 指向 dcode 专属 home。专属 home 只选择性链接/复制 `.ssh`、`.gnupg`、`.aws`、`.kube`、`.docker`、`.gitconfig` 与 shell rc 等安全白名单，绝不链接真实 `.zcode`。Web 启动脚本保留真实 HOME，仅锚定 ZCode 数据路径；`scripts/dcode-runtime-env.mjs --shell` 会先 `unset` 所有继承的 ZCode 路径别名（包括大小写变体），再导出安全路径，避免 `ZCODE_SESSION_DB`、`ZCODE_SERVER_ROOT` 等旁路。

## 4. 环境变量（开发/排障）

| 变量 | 作用 |
| --- | --- |
| `DCODE_USER_DATA_DIR` | 覆盖 `userData`（测试隔离用） |
| `DCODE_DATA_DIR` | 覆盖 Web/dcode ZCode 元数据根；不再读取继承的 `ZCODE_DATA_BASE_DIR` 作为 dcode 数据根 |
| `DCODE_WORKSPACE` | 覆盖默认工作区 |
| `DCODE_RESOURCE_ROOT` | 开发态 staging 目录（默认 app 目录下 `stage`） |
| `DCODE_NODE_EXE` | staging 使用的便携 Node 路径 |
| `ZCODE_RUNTIME_HOST_PATH` | `zcode-runtime-host.exe` 路径 |
| `DCODE_DESKTOP_QUIET` | 不把桌面日志写到 stdout |
| `ELECTRON_BUILDER_BINARIES_MIRROR` | electron-builder 二进制镜像 |
| `DCODE_FORCE_RUNTIME_BUILD` | 设为 `1` 时忽略 Server/CLI 哈希缓存，强制全量重建 |
| `DCODE_SKIP_PUBLISH` | 设为 `1` 时只生成内部 release，不复制到根目录 `release/` |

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
    packages/         官方插件 runtime 与 bundled-skills（首启能力资产）
    node-runtime/npm/ 随包 npm，供未安装 Node 的 MCP stdio 命令回退
    node_modules/     外置依赖（仅运行时文件；含 node-pty win32-x64、keyring win32-x64）
  tools/runtime-host/zcode-runtime-host.exe
  node/node.exe       便携 Node 24.23
  icon.png            256x256
  manifest.json       版本 + Agent 模式 + 关键文件哈希 + 运行树哈希
```

生成：`node scripts/stage-desktop-resources.mjs`。它会扫描 server dist 的 bare import，自动补齐 tsup 外置依赖；拒绝普通 CLI 调试 bundle，并裁剪 `.map/.pdb/.obj/.iobj/.ipdb/.tlog`。

## 6. 测试

```bash
# 日常修改完成后的打包验证（目标约 5 分钟；一次 dir 打包 + win-unpacked 快速桌面回归，
# 默认预算 300s，预算外受影响套件显式列入 deferred 并写入报告，顺延≠通过；--budget-seconds 0 取消预算）
node scripts/verify.mjs --profile package --base main

# 合并前门禁：按改动面覆盖、不做预算顺延（桌面改动同样只做 dir 构建、契约单测只跑一次）
node scripts/verify.mjs --profile merge --base main

# 正式发布前完整矩阵（zip/nsis/portable 压缩 + 桌面 full + full UX/视觉等，不受预算限制）
node scripts/verify.mjs --profile release --base main --owner release

# 强制重跑，或由独立验收者署名
node scripts/verify.mjs --profile merge --base main --fresh

# 桌面七项：工程契约 / staging / 生命周期 / win-unpacked / portable / 双启动 workspace / 元数据隔离
bash scripts/test-desktop.sh

# 开发快速回归：工程契约 / staging / win-unpacked startup / chat / win-unpacked package（计划器加 --skip-unit 去重单测）
bash scripts/test-desktop.sh --fast
# 计划内只跑产物回归、跳过已由 pipeline-tests 覆盖的 node 契约单测：
bash scripts/test-desktop.sh --fast --skip-unit

# 单项
node scripts/test-desktop-build-contract.test.mjs
bash scripts/test-desktop-resources.sh
bash scripts/test-desktop-lifecycle.sh
bash scripts/test-desktop-package.sh
node scripts/test-desktop-startup.mjs
DCODE_DESKTOP_EXE=<portable.exe> node scripts/test-desktop-startup.mjs
node scripts/test-desktop-metadata-isolation.mjs

# 包体与 staging 度量（JSON 证据）
node scripts/measure-desktop-size.mjs --out artifacts/desktop-optimization/after.json
```

- `test-desktop-resources` 会把 stage 复制到工作副本之外，避免父级 `node_modules` 掩盖缺依赖；重算 manifest tree hash，并实际 `require(node-pty/ssh2/keyring)`。
- `test-desktop-lifecycle` 使用 `--auto-quit-ms` 走 `before-quit` 正常退出，验证端口释放；测试环境会移除 `ELECTRON_RUN_AS_NODE`。
- `test-desktop-package` 使用 `--smoke`；校验 manifest、UI/app 版本与 locale 集合；断言 splash 仍置顶，页面根/body 透明且卡片不透明，避免重新出现双层外框；并从真实 Agent 日志断言官方插件、Skills 与 MCP 已发现，禁止 `Bundled skill pack unavailable`。portable 启动器不转发 stdout，因此读 `userData/logs/smoke.json`。
- portable package 烟测由 `scripts/lib/portable-test-cache.mjs` 管理解压复用：缓存 miss 时先真实启动 portable stub（`--auto-quit-ms=0`），等待 `startup complete` 后把 NSIS 解压目录复制到 `%TEMP%/workbench/.work/portable-cache/<key>/payload`，再清理 stub 与临时目录；随后 3 次功能烟测直接运行缓存内的 `dcode.exe`。缓存 key 包含 portable SHA-256、版本、平台与架构；stamp 记录完整解压树哈希，任一文件变化、缺失或元数据不一致都会自动失效。发布新 key 时清理旧 key，仅保留最新一份，避免长期占满 TEMP。
- `test-desktop-startup` 仍独立真实启动 portable stub，保留解压与启动时序断言，不用旧缓存冒充 portable 启动。因此 full 的 portable 启动/解压次数从 4 次降为 2 次（startup 1 次、package 冷缓存预热 1 次；package 3 次功能烟测不再解压）；单独重复运行 package 且缓存有效时为 0 次解压。
- portable 缓存回归：`node --test scripts/test-portable-test-cache.test.mjs`，覆盖哈希/版本/平台失效、完整树损坏、路径安全、旧 key 清理、stub 仅启动一次、失败进程与临时目录清理。
- `test-desktop-package` 还会在同一 userData 连续启动两次，第二次验证 workspace 注册表与 activePath 保留，且事实源为 `ui-storage.json`，不依赖两次 origin 相同。
- `DCODE_SMOKE_OK` 是打包烟测的成功契约；脚本给予 10 秒优雅退出宽限，仅在仍滞留时清理进程树，所有版本、连接、主题、能力与 workspace 断言保持不变。正常退出由 lifecycle 用例单独验证。
- `test-desktop-startup` 断言 splash 先于 Server 就绪、阶段时序正确、UI 在 8 秒内 connected；win-unpacked 还会在启动中途退出并快照进程，确认不遗留 Server 子进程。结果写 `artifacts/desktop-startup/report.json`。
- `test-desktop-metadata-isolation` 使用 mock Provider 与伪造 ZCode home 哨兵库，验证 dcode 会话/用量表存在，真实 home 的数据库、Provider、凭据哈希不变。
- portable 不存在时 `test-desktop.sh` full 直接失败，不再跳过却打印 PASS；`--fast` 只验证 win-unpacked，不能替代发布前的 full 回归。

## 7. 故障排查

| 现象 | 排查 |
| --- | --- |
| 双击无窗口/秒退 | 看 `logs/desktop.log` 是否有 `startup failed`；确认 `resources/server`、`node`、`tools/runtime-host` 存在 |
| `ERR_MODULE_NOT_FOUND` | staging 缺外置依赖；重跑 `stage-desktop-resources.mjs`，确认扫描列表含该包 |
| `Server exited before ready` | 看 `logs/server.log` 尾部；常见为缺 `node.exe`、缺 runtime host、端口冲突 |
| UI 一直“连接中” | 确认 `ZCODE_SERVER_AUTH_TOKEN` 流程与 `?token=` 加载；看 server.log 是否 401；若传输已连接，检查 splash/日志中的会话引导状态 |
| 重启后 workspace 丢失 | 检查 `%APPDATA%\dcode\ui-storage.json` 是否可写且含 `dcode-workspaces:v1`；从旧随机端口 origin 升级的数据需重新添加一次 |
| dcode 用量出现在 ZCode | 检查 smoke.json 的 `metadataPaths` 是否全部位于 dcode userData；确认真实 `~/.zcode/cli/db/db.sqlite` 未被打开，且 Shell 未注入 `ZCODE_SESSION_DB` 等别名 |
| 关闭后端口仍占用 | `taskkill /PID <pid> /T /F`；确认没有手动启动的 `node entry-http.js` |
| 安装包/便携版启动失败但 win-unpacked 正常 | 检查 `afterPack` 是否完整复制 `stage/server`，尤其是 `packages/*/node_modules` 与 `packages/bundled-skills` |
| exe 图标/版本是默认 Electron | 已知限制：`signAndEditExecutable: false`；需要签名/图标元数据时另立任务 |

## 8. 升级

1. 更新工作副本/references（按 `docs/upgrade-runbook.md`）。
2. `bash scripts/build-desktop.sh` 重新构建 UI、Server、官方 Agent/插件运行时、staging 与安装包。
3. 用 `bash scripts/test-desktop.sh` 验证。
4. 用新 `win-unpacked` 覆盖旧安装目录，或分发新 zip/安装包。

桌面数据目录与 Web 模式隔离；升级不迁移 ZCode 历史数据，也不删除真实 `~/.zcode`。0.13.0 之前写入旧随机端口 origin 的 workspace 无法自动定位，首次升级需在侧栏重新添加一次；此后 workspace 与 UI 偏好由 `ui-storage.json` 稳定保留。若旧端口仍空闲，启动器会优先复用 `server.log` 中的最后端口，并尝试迁移当前 origin 的旧 localStorage。

## 9. 已知限制

- 仅 Windows x64 验证；未做 macOS/Linux。
- 未签名、未写 exe 图标/版本元数据、无自动更新。
- 包体较大（Electron + Node + 原生依赖 + 官方能力资产；0.18.1 portable 约 201.6 MiB）。
- portable 改用 ZIP 直接展开以避免 7z 临时目录 + CopyFiles 双写，独立验收最终复跑实测解压从约 50.0 秒降到 6.82 秒（同版本多次为 6.82–10.61 秒）；官方插件与 bundled-skills 随包后 portable 比较旧版增加约 16.7 MiB。zip/NSIS 也随官方能力资产增加。
- 数据仍写入 `%APPDATA%\dcode`，不写安装目录。
- 单实例、单 Server；不支多窗口/多实例并行。
