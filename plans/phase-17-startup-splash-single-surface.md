# Phase 17：启动界面单一视觉表面（2026-12-07）

> 分支：`fix/startup-splash-single-surface`（基于 `main` @ `a866dff`）
> 调研：[docs/research/startup-splash-single-surface-2026-12-07.md](../docs/research/startup-splash-single-surface-2026-12-07.md)
> 状态：已收口（独立验收 `passed=true`，已合并 `main`，tag `phase-17-done`）

## 目标

消除 Electron splash 中“原生窗口外框 + HTML 卡片内框”的双层观感，只保留一个透明窗口上的初始化卡片，同时保持置顶、主题与启动时序不变。

## 范围

- 只改 `workbench/apps/dcode-desktop`、桌面测试与文档。
- 不修改 ZCode Agent 核心、协议、references 或用户数据。
- 产品版本保持 `0.13.0`，不创建新发布 tag。

## 任务

### P17-0 基线与根因确认 ✅

- [x] 保存并分析用户截图。
- [x] 确认只剩一个 Electron splash 窗口，双框来自不透明原生窗口与内部卡片两层表面。
- [x] 记录像素几何与修复方案。

### P17-1 单一视觉表面

- [x] splash `BrowserWindow` 使用 `transparent:true` 与零alpha背景。
- [x] `startup.html` 根/body 透明，仅 `.card` 保持不透明表面。
- [x] 保持 always-on-top、显示时置顶/聚焦与现有尺寸。

### P17-2 回归覆盖

- [x] 构建契约断言透明窗口、零alpha背景与透明页面。
- [x] smoke 输出 splash 页面根/body/卡片计算样式。
- [x] 打包烟测断言外框透明、卡片不透明、splash 仍置顶；原生透明由构造契约覆盖。
- [x] 生成修复后的真实桌面截图（暗色/亮色）。

### P17-3 全量验证与文档

- [x] UI 单测与构建。
- [x] 桌面契约、smoke、UX、视觉与核心边界。
- [x] 桌面七项、portable 启动与打包烟测。
- [x] 更新运行手册、路线图、状态、经验记录与 Gate（独立验收结果已记录）。

### P17-4 独立验收与收口

- [x] 全新验证者用真实命令复跑并返回 JSON；`passed=true`。
- [x] `--no-ff` 合并 `main`，annotated tag `phase-17-done`，删除修复分支。
- [ ] 合并后重建并呈现 portable / ZIP / NSIS 产物。

## 验收标准

1. 启动界面只看到一个初始化卡片，没有外层矩形底色。
2. 亮色/暗色主题均保持卡片可读性与单层阴影。
3. splash 仍为高优先级 always-on-top，显示时重新置顶并聚焦。
4. portable 没有 NSIS 第二个 splash，启动时序不回退。
5. 构造契约证明原生窗口透明，smoke 证明页面根/body 透明、卡片不透明，真实截图无外层矩形。
6. UI、桌面契约、smoke、UX、视觉、桌面回归、核心边界与独立验收通过。
7. 产品版本保持 `0.13.0`，核心零修改。
