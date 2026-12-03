# Phase 9 交接单（2026-12-03）

> 用途：下一次会话从这里直接接续，不需要重新分析 Phase 9。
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
- 文档：`docs/desktop-runbook.md`、`docs/phase-9-gate.md`（草稿）、ADR-005、plan 进度、experience EXP-0051…0053。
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

## 3. 已验证（最近一次）

- staging 隔离启动 PASS（复制到工作副本之外）。
- 生命周期 PASS（启动/健康/退出/端口释放）。
- win-unpacked `--smoke` PASS（UI connected；当时 UI 0.8.0）。
- portable `--smoke` PASS（UI connected；当时 UI 0.8.0）。

## 4. 下一步（按顺序执行）

```bash
# 1) UI 0.9.0 单测（在工作副本）
cd workbench/.work/zcode
pnpm --filter @dcode/ui test

# 2) Web 回归
cd ../..
bash scripts/e2e-smoke.sh
bash scripts/e2e-ux.sh
bash scripts/e2e-visual.sh

# 3) 桌面四项（0.9.0 产物）
bash scripts/test-desktop.sh

# 4) 边界/体检
bash scripts/verify-core-boundary.sh
bash scripts/doctor.sh --deep
```

全部通过后：

1. 把 `docs/phase-9-gate.md` 状态改为“通过”，补回归表/自评分。
2. 更新 `plans/phase-9-desktop.md` P9-4、`plans/roadmap.md`、`progress/status.md`、`AGENTS.md`、`README.md`。
3. 提交：`feat(p9): add electron desktop shell and self-contained packaging`。
4. `git tag p9-done` → `git checkout main` → `git merge --no-ff phase/9-desktop` → `git tag phase-9-done`。

## 5. 关键坑（已解决，不要回退）

- Agent 不能用 Electron-as-Node：环境清洗会剔除 `ELECTRON_RUN_AS_NODE`；必须用便携 Node。
- `extraResources` 排除 `node_modules`：必须保留 `afterPack` 补拷。
- staging 测试必须复制到工作副本之外，否则父级 `node_modules` 会掩盖缺依赖。
- 包根解析必须匹配 `package.json.name`，不能取最近的 `package.json`。
- portable 不转发 stdout：烟测读 `userData/logs/smoke.json`。
- `electron-builder` 用 `electronDist`，不要让它联网下载 Electron。

## 6. 待决策/可后续

- `signAndEditExecutable: false`（无签名、exe 图标/版本元数据未写入）：是否在 Phase 10 做签名/图标。
- 自动更新、macOS/Linux 打包、托盘关闭行为细化。
