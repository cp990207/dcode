# Phase 9 交接单（2026-12-03，已收口归档）

> 状态：**已完成**（tag `p9-done` / `phase-9-done`）。本文件保留为过程交接与踩坑索引。
> 分支：`phase/9-desktop`（基于已合并 Phase 8 的 `main`）；tag `p9-start`；Phase 8 tag `p8-done` / `phase-8-done`。

## 1. 已完成（不要重做）

- Electron 壳：`workbench/apps/dcode-desktop`
  - `src/main.ts`：单实例、窗口、菜单、托盘、外链拦截、`--smoke`、`--auto-quit-ms`、崩溃提示。
  - `src/serverProcess.ts`：空闲端口、便携 Node 启动 Server、Bearer 健康检查、`taskkill /T /F`。
  - `src/paths.ts` / `logger.ts` / `windowState.ts` / `preload.ts`。
- UI 桌面桥：`DirectoryPicker` “系统选择”；`vite-env.d.ts` 的 `DcodeDesktopBridge`。
- staging：`scripts/stage-desktop-resources.mjs`（便携 Node + Server + 44 依赖 + agent bundle + runtime host + UI + icon + manifest）。
- 打包：`workbench/apps/dcode-desktop/electron-builder.config.cjs`（electronDist 44.7.0、afterPack 补 node_modules、zip/nsis/portable）。
- 脚本：`build-desktop.sh`、`test-desktop-resources.sh`、`test-desktop-lifecycle.sh`、`test-desktop-package.sh`、`test-desktop.sh`。
- 文档：`docs/desktop-runbook.md`、`docs/phase-9-gate.md`、ADR-005、plan 进度、experience EXP-0051…0054。
- UI 版本：`0.9.0`，阶段 `Phase 9 · 桌面端`。

## 2. 当前产物

```
workbench/.work/zcode/apps/dcode-desktop/release/
  win-unpacked/dcode.exe
  dcode-0.9.0-win-x64.zip         199MB
  dcode-0.9.0-win-x64.exe         154MB (NSIS)
  dcode-0.9.0-portable.exe        138MB
```

`stage/` 约 185MB；manifest 在 `stage/manifest.json`。

## 3. 已验证（0.9.0 最终回归）

- UI 单测 258 通过；Web smoke / UX / 视觉 48 张 PASS。
- staging 隔离启动 PASS（ui 0.9.0）。
- 生命周期 PASS（启动/健康/退出/端口释放）。
- win-unpacked `--smoke` PASS（app 0.9.0 / ui 0.9.0 / connected）。
- portable `--smoke` PASS（app 0.9.0 / ui 0.9.0 / connected）。
- 后续补齐：resilience / startup / data / 核心边界 / doctor 全部 PASS（见 §4；`artifacts/p9/regression.log`）。

## 4. 收口结果（已完成）

- 最终回归 **11/11 PASS**（构建、258 单测、smoke、UX、韧性、48 视觉、桌面四项、启动、数据、边界、doctor）。
- Gate：[docs/phase-9-gate.md](../docs/phase-9-gate.md)。
- tag `p9-done`；合并 `main` 后 tag `phase-9-done`。

## 5. 原始待办（已全部执行，保留记录）

已完成：UI 单测、Web smoke/UX/视觉、桌面四项。
当时待执行、后已全部通过：

```bash
bash scripts/e2e-resilience.sh
bash scripts/test-startup.sh
bash scripts/test-data-tools.sh
bash scripts/verify-core-boundary.sh
bash scripts/doctor.sh --deep
```

全部通过后：

1. 把 `docs/phase-9-gate.md` 状态改为“通过”，补回归表/自评分。
2. 更新 `plans/phase-9-desktop.md` P9-4、`plans/roadmap.md`、`progress/status.md`、`AGENTS.md`、`README.md`。
3. 提交：`feat(p9): add electron desktop shell and self-contained packaging`。
4. `git tag p9-done` → `git checkout main` → `git merge --no-ff phase/9-desktop` → `git tag phase-9-done`。

## 6. 关键坑（已解决，不要回退）

- Agent 不能用 Electron-as-Node：环境清洗会剔除 `ELECTRON_RUN_AS_NODE`；必须用便携 Node。
- `extraResources` 排除 `node_modules`：必须保留 `afterPack` 补拷。
- staging 测试必须复制到工作副本之外，否则父级 `node_modules` 会掩盖缺依赖。
- 包根解析必须匹配 `package.json.name`，不能取最近的 `package.json`。
- portable 不转发 stdout：烟测读 `userData/logs/smoke.json`。
- `electron-builder` 用 `electronDist`，不要让它联网下载 Electron。

## 7. 待决策/可后续

- `signAndEditExecutable: false`（无签名、exe 图标/版本元数据未写入）：是否在 Phase 10 做签名/图标。
- 自动更新、macOS/Linux 打包、托盘关闭行为细化。
- Electron 开发依赖 `^45.6.0` 与打包使用的根 `node_modules/electron`（44.7.0）不一致；当前不影响产物，建议 Phase 10 统一。

## 8. 2026-12-04 复核

- `main` @ `572f7ed`，工作区干净；未改核心。
- 单测 38 文件 / 258 通过；smoke、UX E2E、视觉 48 张、桌面四项、启动、数据、核心边界、doctor 现场复跑（结果见 `progress/status.md`）。
- 补打 annotated tag `v0.9.0`（指向 Phase 9 合并提交 `572f7ed`）。
- 文档口径统一：Gate 去“草稿”、测试/视觉计数、G4 版本 tag、工作台 README、运行手册。
