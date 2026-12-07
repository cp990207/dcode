# Phase 17 Gate：启动界面单一视觉表面

> 日期：2026-12-07
> 分支：`fix/startup-splash-single-surface`
> 计划：[phase-17-startup-splash-single-surface.md](../plans/phase-17-startup-splash-single-surface.md)
> 调研：[startup-splash-single-surface-2026-12-07.md](../docs/research/startup-splash-single-surface-2026-12-07.md)
> 状态：✅ 独立验收 `passed=true`，已合并 `main`，tag `phase-17-done`

## 目标

消除 Electron splash 中“原生窗口外框 + HTML 卡片内框”的双层观感，只保留一个透明窗口上的初始化卡片，同时保持置顶、主题与启动时序不变。

## 根因证据

- `createSplashWindow()` 只有一个 `560×430`、`frame:false` 窗口，但原生背景与 HTML body 都不透明。
- 内部 `520px` 卡片使用另一种表面色、边框、圆角和阴影，形成第二个可见轮廓。
- 用户截图外层约 `1118px`、卡片约 `1036px`，两侧约 `41px` 边距正好对应 `20 CSS px × 2`；这是同一个窗口内的两层表面，不是两个 BrowserWindow。

## 实现摘要

- splash `BrowserWindow` 增加 `transparent:true`，背景改为 `#00000000`。
- `startup.html` 根/body 明确透明，删除 `--bg` token；`.card` 是唯一不透明表面。
- always-on-top、`moveTop()`、`focus()` 与现有窗口尺寸/生命周期不变。
- smoke 输出 `splashSurface` 计算样式；打包烟测断言根/body 透明、卡片不透明且 splash 仍置顶。
- 构建契约静态断言 frameless、透明窗口、零alpha背景与透明页面。

## 验收结果

| 检查 | 结果 |
| --- | --- |
| `pnpm --filter @dcode/ui test` | ✅ 52 文件 / 378 测试通过 |
| UI 构建 | ✅ 通过；`version.json` 生成 |
| `node --test scripts/test-desktop-build-contract.test.mjs` | ✅ 10/10 通过 |
| `node scripts/e2e-smoke.mjs` | ✅ 500 轮通过；独立验收实测 `load=205ms nodes=21590 fps=60` |
| `node scripts/e2e-ux.mjs` | ✅ 通过 |
| `node scripts/e2e-visual.mjs` | ✅ 64 张通过（±2 AA 容差，≤0.1% 像素） |
| `pnpm typecheck` | ✅ 通过 |
| `pnpm lint` | ✅ 0 error / 549 个既有 warning；本次 desktop main 无诊断 |
| 核心边界（Node SHA-256） | ✅ 19,356 文件，`missing=[]`、`unexpectedModified=[]`；仅允许 workspace/lock 差异 |
| 桌面七项 | ✅ staging、生命周期、win-unpacked 启动/烟测、workspace 重启、元数据隔离、portable 启动/烟测均通过 |
| win-unpacked 启动时序 | ✅ `splash=400ms/server=1681ms/ui=2140ms/total=2171ms`；中途退出无孤儿 Server |
| portable 启动时序 | ✅ `extraction=14737ms/splash=2570ms/server=3820ms/ui=4471ms/total=4552ms` |
| ZIP 完整性 | ✅ `testzip=null`，2,134 entries |
| 打包 asar | ✅ `startup.html` 无 `--bg`；主进程含 `transparent:true`、零alpha背景与 `splashSurface` |
| 真实桌面截图 | ✅ 暗/亮主题均只显示一张卡片；`artifacts/phase17-splash-before-after.png` |
| 独立验收 | ✅ 全新验证者复跑契约、UI、桌面、E2E、类型/Lint、核心边界与反证检查，`passed=true`；portable 首次并行验收超时，隔离重跑及随后连续两次顺序运行均通过 |

## 风险与边界

- 透明窗口依赖 Windows DWM/GPU 合成；本机 Windows 11 实机与桌面截图验证通过，未覆盖禁用合成、旧驱动、VM 或 RDP。
- 透明边距仍属于窗口命中区域；splash 短暂、无交互，不改变现有行为。
- `BrowserWindow.getBackgroundColor()` 不返回 alpha，不能作为透明证明；本轮使用构造契约、页面计算样式与真实截图三重验证。
- portable 解压阶段仍为安静期；本轮实测解压约 5.9–14.7s，存在磁盘/缓存波动。
- portable 包验收首次在多任务并行负载下出现一次 120s 超时；无残留进程，隔离重跑与后续连续两次顺序运行均通过。高并发负载下的稳定性未单独验证。
- 产品版本保持 `0.13.0`；ZCode 核心、协议与 references 未修改。
- 既有 Vite >500kB chunk 警告、Node 版本差异、未签名 exe 为非阻断环境项。

## 收口

独立验收 `passed=true` 后已以 `--no-ff` 合并 `main`，annotated tag `phase-17-done`，删除修复分支；最终 portable / ZIP / NSIS 在合并后重新构建并复跑桌面烟测。
