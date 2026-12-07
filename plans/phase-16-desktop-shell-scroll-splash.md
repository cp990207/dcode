# Phase 16：桌面外壳滚动与启动遮罩（2026-12-07）

> 分支：`fix/desktop-shell-scroll-splash`（基于 `main` @ `895e68d`）
> 调研：[docs/research/desktop-shell-scroll-splash-2026-12-07.md](../docs/research/desktop-shell-scroll-splash-2026-12-07.md)
> 状态：进行中

## 目标

消除任务运行时的双滚动条，让应用外壳只有一个滚动所有者；把 portable 启动收敛为一个 Electron 初始化框，并确保其稳定置顶。

## 范围

- 只改 `workbench/apps/dcode-ui`、`workbench/apps/dcode-desktop`、测试与文档。
- 不修改 ZCode Agent 核心、协议、references 或用户数据。
- 产品版本保持 `0.13.0`，不创建新发布 tag。

## 任务

### P16-0 基线与调研 ✅

- 记录用户截图与双滚动条现象。
- 用真实 Server + mock Provider + 工具调用复现并采集滚动容器尺寸。
- 审计 NSIS portable splash 与 Electron splash 的两阶段启动路径。

### P16-1 外壳滚动边界

- [x] `html/body/#root` 锁定 `overflow:hidden`，`.app` 锁定外壳滚动。
- [x] `.conversation` 保持内部滚动，并增加 `overscroll-behavior:contain`。
- [x] UX E2E 覆盖根层不可滚动、对话区可滚动、滚轮不传递。

### P16-2 单一启动置顶遮罩

- [x] 移除 portable NSIS `splashImage`，保留 `useZip:true` 解压提速。
- [x] Electron splash 使用高优先级 always-on-top，显示时重新置顶并聚焦。
- [x] 桌面 smoke 记录 `splashAlwaysOnTop`，验收断言为 `true`。

### P16-3 回归与文档

- [x] `pnpm --filter @dcode/ui test`
- [x] UI 同步、frozen install、构建与 `version.json` 生成（当前环境无 bash，按脚本等价步骤执行）
- [x] `node scripts/e2e-smoke.mjs`
- [x] `node scripts/e2e-ux.mjs`
- [x] `node scripts/e2e-visual.mjs`
- [x] 启动工具未改；由桌面启动时序专项覆盖
- [x] 桌面 Server/CLI/main/staging/zip/nsis/portable 全量重建（按 `build-desktop.sh` 等价步骤执行）
- [x] 桌面七项与 portable 验收（按 `test-desktop.sh` 等价 Node 入口执行）
- [x] 核心边界（Node 逐文件 SHA-256 复核 19,356 文件）
- [x] 更新运行手册、路线图、状态、经验记录与 Gate。

### P16-4 独立验收与收口

- [x] 全新验证者复跑关键命令并返回 JSON；`passed=true`。
- [ ] `passed=true` 后 `--no-ff` 合并 `main`，打 annotated tag `phase-16-done`，删除修复分支。
- [ ] 重建并呈现 portable / ZIP / NSIS 产物。

## 验收标准

1. 运行任务后 document/body/root 均不可滚动，窗口不出现外层滚动条。
2. 长会话仍在 `.conversation` 内滚动；滚到边界不驱动窗口。
3. portable 启动只配置一个 Electron splash；NSIS 解压提示不再出现。
4. Electron splash 的 `isAlwaysOnTop()` 为 `true`，显示时重新置顶并聚焦。
5. 启动时序仍满足 splash 先于 Server ready、UI connected 先于主窗口显示。
6. UI 单测、smoke、UX、视觉、启动、桌面与核心边界全部通过。
7. 产品版本保持 `0.13.0`，核心零修改。
