# Phase 9 Gate G9：桌面端（2026-12-03）

> 结论：**工程完成；最终回归 11/11 PASS；Gate 通过；tag `p9-done`；合并回 `main`（tag `phase-9-done`）；产品版本 tag `v0.9.0`（2026-12-04 补打）**。
> 分支：`phase/9-desktop`（基于 `main`，tag `p9-start`）。
> 计划：[plans/phase-9-desktop.md](../plans/phase-9-desktop.md)；决策：[ADR-005](adr/ADR-005-electron-desktop-shell.md)；运行手册：[desktop-runbook.md](desktop-runbook.md)。
> 证据：`artifacts/p9/`、`workbench/.work/zcode/apps/dcode-desktop/release/`（gitignored）。

## 1. 交付矩阵

| 编号 | 范围 | 状态 | 证据 |
| --- | --- | --- | --- |
| P9-0 | ADR-005、计划、分支 | ✅ | `p9-start`；ADR 接受 |
| P9-1.1 | Electron 骨架（main/preload/paths/logger/windowState） | ✅ | tsup 产出 `dist/main.cjs` + `preload.cjs`；`contextIsolation/sandbox` 开启 |
| P9-1.2 | Server 生命周期 | ✅ | `test-desktop-lifecycle.sh` PASS（启动/健康/退出/端口释放） |
| P9-1.3 | 单实例/窗口状态/菜单/托盘/外链/崩溃提示 | ✅ | 代码落地；窗口状态/外链/托盘手工路径可用 |
| P9-2 | 原生目录选择 | ✅ | `window.dcodeDesktop.pickDirectory()`；`DirectoryPicker` “系统选择”仅桌面显示 |
| P9-3.1 | 自包含 staging | ✅ | `stage-desktop-resources.mjs`；隔离目录启动 PASS；44 个外部依赖 |
| P9-3.2 | Windows 产物 | ✅ | `win-unpacked`；zip 199MB；NSIS 154MB；portable 138MB |
| P9-4 | 最终回归/Gate/提交 | ✅ | 本文件；11/11 PASS；tag `p9-done` / `v0.9.0` |

## 2. 最终回归（2026-12-03，`phase/9-desktop`）

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 构建 | `bash scripts/build-desktop.sh` | 成功（UI 0.9.0；桌面 0.9.0；三产物） |
| 单元/渲染 | `pnpm --filter @dcode/ui test` | 38 文件 / **258 通过** |
| Web 冒烟 | `bash scripts/e2e-smoke.sh` | PASS |
| UX E2E | `bash scripts/e2e-ux.sh` | PASS（四档模式/计划折叠/状态栏/关于 0.9.0） |
| 韧性 | `bash scripts/e2e-resilience.sh` | PASS |
| 视觉 | `bash scripts/e2e-visual.sh` | **48 张通过**（±2 AA 容差） |
| 桌面专项 | `bash scripts/test-desktop.sh` | 4/4 PASS（staging 隔离/生命周期/win-unpacked/portable） |
| 启动 | `bash scripts/test-startup.sh` | 5 组 PASS |
| 数据 | `bash scripts/test-data-tools.sh` | 5 组 PASS |
| 核心边界 | `bash scripts/verify-core-boundary.sh` | PASS（两个 app workspace + lock 285 行；核心零修改） |
| 体检 | `bash scripts/doctor.sh --deep` | PASS（18 OK / 2 WARN / 0 FAIL；WARN=UI 构建提交/开发中改动，收口重建后消除） |

证据：`artifacts/p9/regression.log`、`artifacts/p9/staging-server.log`、`artifacts/e2e/`、`artifacts/p5/ux-e2e/`、`artifacts/visual/current`。

## 3. 关键验收

- `dcode.exe` 双击启动：自动选空闲端口、启动 Server、健康检查、加载 UI；无需预装 Node/ZCode。
- 关闭应用：`before-quit` → `taskkill /T /F` → 端口释放，无残留 node/server。
- 自包含 staging 复制到工作副本之外仍可启动（证明不依赖 `.work/zcode/node_modules`）。
- `win-unpacked` 与 `portable --smoke`：`serverReady/windowLoaded/connected=true`，`app=0.9.0`、`ui=0.9.0`。
- 原生目录选择按钮只在桌面桥存在时显示；Web 端行为不变。

## 4. 自评分

| 维度 | 评分 | 说明 |
| --- | --- | --- |
| 需求符合度 | 9/10 | 自包含、双击即用、可分发达成；签名/图标元数据未做（已记录） |
| 可验证性 | 9.5/10 | staging/生命周期/打包烟测自动化；隔离测试防“假通过” |
| 代码质量 | 8.5/10 | 壳/路径/日志/生命周期分层清晰；staging 脚本较复杂，已有隔离测试兜底 |
| 回归安全 | 10/10 | 核心零修改；Web 形态完整保留；11/11 PASS |
| 文档追溯 | 9.5/10 | ADR/计划/runbook/交接/Gate/experience 齐全；签名与自动更新列为后续 |

## 5. 已知限制

- `signAndEditExecutable: false`：未做代码签名，exe 图标/版本元数据未写入。
- 无自动更新；首版靠替换 zip/安装包。
- 仅 Windows x64 验证；macOS/Linux 未打包。
- 包体较大（Electron + Node + 原生依赖，138–199MB）。
- 便携版自解压首次启动略慢；数据写入 `%APPDATA%\dcode`，不写安装目录。
- 单实例、单 Server；不支多窗口/多实例并行。
- 默认工作区为 `userData/workspace`，不是用户主目录。
- 开发依赖 `electron ^45.6.0` 与打包使用的根 `node_modules/electron`（44.7.0）不一致；只影响 `pnpm start` 的开发启动，打包通过 `electronDist` 固定 44.7.0；建议 Phase 10 统一。

## 6. 回滚

- 删除 `workbench/apps/dcode-desktop`、桌面脚本与 ADR-005，即回到 Phase 8 Web 形态。
- 不修改核心/协议；桌面数据目录独立，可直接删除。

## 7. 2026-12-04 复核

- 复核对象：`main` @ `572f7ed`（Phase 9 合并提交），工作区干净，核心零修改。
- 现场回归：38 文件 / 258 单测；`e2e-smoke` PASS；`e2e-ux` PASS；视觉 48 张 PASS；桌面四项 **4/4 PASS**；启动 5 组、数据 5 组、韧性 PASS；核心边界 PASS；`doctor --deep` 复核时 19 OK / 1 WARN / 0 FAIL（WARN=文档修订未提交）；提交并重建 UI 后 20 OK / 0 WARN / 0 FAIL。
- 版本追溯：补打 annotated tag `v0.9.0`（指向 `572f7ed`）；此前只有阶段 tag，没有产品版本 tag。
- 产物修复：复核发现 zip 半成品（34MB，中央目录缺失）；已用 `build-desktop.sh zip` 重建为 199MB，`unzip -t` 通过，win-unpacked 烟测 PASS。
- 文档：Gate 状态去“草稿”，统一测试/视觉计数、G4 版本 tag 与工作台 README；未改变任何交付结论。
