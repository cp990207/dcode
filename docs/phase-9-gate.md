# Phase 9 Gate G9：桌面端（2026-12-03，进行中）

> 状态：**工程主体完成，Gate 未通过**。待 0.9.0 最终回归、文档收口、提交/tag/合并。
> 分支：`phase/9-desktop`（基于 `main`，tag `p9-start`）。
> 计划：[plans/phase-9-desktop.md](../plans/phase-9-desktop.md)；决策：[ADR-005](adr/ADR-005-electron-desktop-shell.md)；运行手册：[desktop-runbook.md](desktop-runbook.md)。
> 证据：`artifacts/p9/`、`workbench/.work/zcode/apps/dcode-desktop/release/`（gitignored）。

## 1. 交付矩阵

| 编号 | 范围 | 状态 | 证据 |
| --- | --- | --- | --- |
| P9-0 | ADR-005、计划、分支 | ✅ | `p9-start`；ADR 接受 |
| P9-1.1 | Electron 骨架（main/preload/paths/logger/windowState） | ✅ | tsup 产出 `dist/main.cjs` + `preload.cjs`；`contextIsolation/sandbox` 开启 |
| P9-1.2 | Server 生命周期 | ✅ | `test-desktop-lifecycle.sh` PASS（启动/健康/退出/端口释放） |
| P9-1.3 | 单实例/窗口状态/菜单/托盘/外链/崩溃提示 | ✅ | 代码落地；手工窗口状态/外链路径待补测 |
| P9-2 | 原生目录选择 | ✅ | `window.dcodeDesktop.pickDirectory()`；`DirectoryPicker` “系统选择”仅桌面显示 |
| P9-3.1 | 自包含 staging | ✅ | `stage-desktop-resources.mjs`；隔离目录启动 PASS；44 个外部依赖 |
| P9-3.2 | Windows 产物 | ✅ | `win-unpacked`；zip 199MB；NSIS 154MB；portable 138MB |
| P9-4 | 最终回归/Gate/提交 | 🚧 | 0.9.0 回归待跑；Gate 本文件待收口 |

## 2. 已验证证据

| 项 | 命令/产物 | 结果 |
| --- | --- | --- |
| staging 隔离启动 | `bash scripts/test-desktop-resources.sh` | PASS（复制到工作副本之外；core 4.0.0 / ui 0.8.0） |
| 生命周期 | `bash scripts/test-desktop-lifecycle.sh` | PASS（port 56121；exit 0；退出后端口关闭） |
| win-unpacked 烟测 | `bash scripts/test-desktop-package.sh` | PASS（UI connected；当时 UI 0.8.0） |
| portable 烟测 | `DCODE_DESKTOP_EXE=...portable.exe bash scripts/test-desktop-package.sh` | PASS（UI connected；当时 UI 0.8.0） |
| 产物 | `release/` | zip / NSIS / portable 均生成；0.9.0 重建 |

## 3. 待完成（Gate 前）

- [ ] UI 0.9.0 单测全绿（版本断言已更新，待跑）。
- [ ] `bash scripts/e2e-smoke.sh` PASS。
- [ ] `bash scripts/e2e-ux.sh` PASS（关于页 0.9.0 / Phase 9）。
- [ ] `bash scripts/e2e-visual.sh` 48 张通过（版本变更不影响已捕获目标，仍应复核）。
- [ ] `bash scripts/test-desktop.sh` 四项全 PASS（0.9.0 产物）。
- [ ] `bash scripts/verify-core-boundary.sh`、`bash scripts/doctor.sh --deep`。
- [ ] 提交、tag `p9-done`、合并 `main`、`phase-9-done`。

## 4. 已知限制

- `signAndEditExecutable: false`：未做代码签名，exe 图标/版本元数据未写入。
- 无自动更新；首版靠替换 zip/安装包。
- 仅 Windows x64 验证；macOS/Linux 未打包。
- 包体较大（Electron + Node + 原生依赖，138–199MB）。
- 便携版自解压首次启动略慢；数据写入 `%APPDATA%\dcode`，不写安装目录。
- 单实例、单 Server；不支多窗口/多实例并行。
- 默认工作区为 `userData/workspace`，不是用户主目录。

## 5. 自评价（待 Gate 收口填写）

| 维度 | 评分 | 说明 |
| --- | --- | --- |
| 需求符合度 | 待评 | 自包含、可分发、双击即用已达成；签名/图标元数据未做 |
| 可验证性 | 待评 | staging/生命周期/打包烟测已自动化；最终回归待跑 |
| 代码质量 | 待评 | 壳/路径/日志/生命周期分层；staging 脚本较复杂但有隔离测试 |
| 回归安全 | 待评 | 核心未修改；Web 形态保留 |
| 文档追溯 | 待评 | ADR/计划/runbook/交接已落库；Gate 待收口 |

## 6. 回滚

- 删除 `workbench/apps/dcode-desktop`、桌面脚本与 ADR-005，即回到 Phase 8 Web 形态。
- 不修改核心/协议；桌面数据目录独立，可直接删除。
