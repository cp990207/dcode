# Phase 16 Gate：桌面外壳滚动与启动遮罩

> 日期：2026-12-07
> 分支：`fix/desktop-shell-scroll-splash`
> 计划：[phase-16-desktop-shell-scroll-splash.md](../plans/phase-16-desktop-shell-scroll-splash.md)
> 调研：[desktop-shell-scroll-splash-2026-12-07.md](../docs/research/desktop-shell-scroll-splash-2026-12-07.md)
> 状态：✅ 独立验收 `passed=true`，已合并 `main`，tag `phase-16-done`

## 目标

消除任务运行时的双滚动条，让应用外壳只有一个滚动所有者；把 portable 启动收敛为一个 Electron 初始化框，并确保其稳定置顶。

## 实现摘要

- `html/body/#root` 与 `.app` 锁定 `overflow:hidden`，根层不再成为第二滚动页面。
- `.conversation/.trace` 保持 `overflow:auto`，增加 `overscroll-behavior:contain`，滚到边界不传递到外层。
- portable 移除 NSIS `splashImage`，保留 `useZip:true` 解压提速；启动只显示 Electron splash。
- Electron splash 使用 `screen-saver` always-on-top 层级，显示时重新置顶、聚焦。
- 桌面 smoke 输出 `splashAlwaysOnTop`，打包烟测断言为 `true`。

## 验收结果

| 检查 | 结果 |
| --- | --- |
| `pnpm --filter @dcode/ui test` | ✅ 52 文件 / 378 测试通过 |
| UI 构建 | ✅ 通过；`version.json` 生成 |
| `node --test scripts/test-desktop-build-contract.test.mjs` | ✅ 9/9 通过 |
| `node scripts/e2e-smoke.mjs` | ✅ 500 轮 `load=205ms nodes=21590 fps=60` |
| `node scripts/e2e-ux.mjs` | ✅ 外壳不可滚动、对话区内部滚动、滚轮不传递断言通过 |
| `node scripts/e2e-visual.mjs` | ✅ 64 张通过（±2 AA 容差，≤0.1% 像素） |
| 核心边界（Node 哈希复核） | ✅ 19,356 文件无意外差异；仅允许 workspace/lock 集成差异 |
| 桌面七项与 portable | ✅ 7/7 通过；staging、生命周期、win-unpacked、workspace 重启、元数据隔离、portable 启动与 portable 烟测均 PASS |
| 桌面启动时序 | ✅ win-unpacked `splash=299ms/server=1206ms/ui=1621ms/total=1659ms`；portable `extraction=7924ms/splash=2041ms/ui=3542ms/total=3624ms` |
| 产物一致性 | ✅ ZIP `testzip=null`（2,134 entries）；打包 UI CSS 与最新 dist SHA-256 一致；portable/ZIP/NSIS 烟测 `connected=true` |
| 长任务截图 | ✅ `artifacts/phase16-shell-scroll-fixed.png`：右侧无 document 滚动条，对话区仍保留内部滚动能力 |
| 独立验收（首轮） | ❌ 产品断言均通过；验收命令使用相对 `DCODE_DESKTOP_EXE`，脚本切到临时 cwd 后 `spawn ENOENT` |
| 测试入口修复 | ✅ `test-desktop-package.mjs` 与 `test-desktop-startup.mjs` 用 `resolve()` 将 exe 路径锚定到仓库根目录 |
| 独立验收（复验） | ✅ 全新验证者复跑 10 条标准与反证检查，全部退出 0，`passed=true`；工作区干净、HEAD 正确、断言未删弱 |

## 风险与边界

- portable 解压阶段不再显示 NSIS 小图，首次解压的 7–10 秒为安静期；Electron ready 后立即显示统一启动页。
- 产品版本保持 `0.13.0`；ZCode 核心、协议与 references 未修改。
- 既有 Vite >500kB chunk 警告、Node 24.18.0 / CLI 声明 24.14.0 差异、未签名 exe 为非阻断环境项。
- 当前会话未安装 `bash`，`doctor --deep` 的 shell 包装无法执行；已用 Node 逐文件 SHA-256 对 19,356 个核心文件做等价边界复核，结果无意外差异。

## 收口

独立验收 `passed=true` 后以 `--no-ff` 合并 `main`，annotated tag `phase-16-done`，修复分支删除；产品版本保持 `0.13.0`，核心零修改。最终 portable / ZIP / NSIS 在合并后重新构建并复跑桌面烟测。
