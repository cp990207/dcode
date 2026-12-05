# 桌面工程优化调研：包体、构建一致性与测试可复现性（2026-12-05）

> 分支：`chore/desktop-engineering-optimization`（基于 `main` @ Phase 12 收口）。
> 计划：[plans/desktop-engineering-optimization.md](../plans/desktop-engineering-optimization.md)。
> 基线证据：`artifacts/desktop-optimization/baseline.json`（gitignored）。

## 1. 目标

在不修改 ZCode Agent 核心与 `references/` 的前提下：

1. 缩小 Windows 桌面包体，且不误删运行时 native 文件；
2. 让桌面构建明确重建 UI、Server、CLI 与 Electron 壳，避免旧 `dist` 被复用；
3. 让 staging / manifest / 桌面专项测试成为可重复的工程门禁；
4. 保留优化前后的可比较证据，并更新当前状态文档。

## 2. 基线

2026-12-05 对现有 `0.12.0` 产物实测：

| 指标 | 数值 |
| --- | ---: |
| staging 总大小 | 190,849,027 bytes（182.0 MiB） |
| server | 98,701,329 bytes |
| server/node_modules | 53,491,908 bytes |
| 便携 Node | 91,011,912 bytes |
| `zcode.cjs` | 31,381,664 bytes（29.9 MiB） |
| native 调试/中间文件 | 18 个 / 37,397,198 bytes（35.7 MiB） |
| node_modules sourcemap | 31 个 / 1,475,051 bytes（1.4 MiB） |
| Electron locale | 55 个 / 50,643,495 bytes（48.3 MiB） |
| zip | 207,720,464 bytes（198.1 MiB） |
| NSIS | 160,791,485 bytes（153.3 MiB） |
| portable | 143,960,985 bytes（137.3 MiB） |

native 调试文件主要由 `node-pty` PDB（33,382,400 bytes）和 `ssh2` 的 PDB/obj/iobj/ipdb/tlog 组成。

## 3. 根因

### 3.1 构建新鲜度没有闭环

- `scripts/build-desktop.sh` 只重建 UI 与桌面主进程，Server/CLI 直接复用现有 `dist`。
- CLI 已有 `build:desktop-agent`（`minify=true`、`sourcemap=false`、`keepNames=true`），但桌面构建没有调用。
- 当前 staging 的 `zcode.cjs` 来自普通 CLI 调试构建，仍带 `sourceMappingURL` 注释；伴随 map 留在 CLI dist，没有进入 staging。
- UI 构建只在目录缺失时安装依赖，package/lock 变化后可能复用旧 `node_modules`。

### 3.2 staging 只复制，不做发行契约校验

- `packageFilter()` 只对 `node-pty` 做平台/目录裁剪，其他依赖原样复制。
- manifest 只有版本与 6 个关键文件哈希，没有 Agent 构建模式、运行树哈希或源码版本信息。
- 没有断言“普通 CLI 构建不得进入桌面包”，也没有在测试中重算 manifest。

### 3.3 Electron 语言包与运行时版本口径不一致

- 未配置 `electronLanguages`，55 个 locale 全部进入包。
- 打包配置使用工作副本根 `node_modules/electron` 44.7.0，桌面 app 声明与本地安装却是 45.6.0；开发启动、生命周期测试与正式包体不是同一个 Electron。

### 3.4 桌面测试可复现性不足

- lifecycle/package 测试直接继承 `process.env`，`ELECTRON_RUN_AS_NODE=1` 会让 Electron 退化为 Node，出现“desktop log did not report a server port”。
- package 测试的 120 秒 `Promise.race` 超时定时器未清理，PASS 后进程仍可能停留。
- portable 缺失时脚本跳过却最终打印 `desktop regression PASS`，容易形成假绿。
- 失败路径缺少统一 `finally` 清理，可能残留子进程与临时目录。

## 4. 决策

1. **确定性的桌面构建顺序**：UI（含同步与 frozen install）→ Server → CLI 依赖闭包 → CLI `build:desktop-agent` → desktop main → staging → electron-builder `--publish never` → 按 target 断言产物存在。
2. **staging 作为发行门禁**：
   - 拒绝带 map 或独立 `sourceMappingURL` 注释的 Agent bundle；
   - 全局仅裁剪 `.map/.pdb/.obj/.iobj/.ipdb/.tlog`；
   - `node-pty` 保留 win32-x64 native，`ssh2` 保留 `sshcrypto.node`，只删除明确构建源/中间目录；
   - manifest 记录 `agentBuildMode`、允许差异、运行树哈希与 dcode/core 版本信息；
   - 测试重算 tree hash 与关键文件哈希。
3. **Electron 统一为 44.7.0**：桌面 app 固定该版本，配置与 lifecycle 测试从 app 自己的 `node_modules/electron` 解析；语言包只保留 `en-US` 与 `zh-CN`。
4. **测试环境显式净化**：共享 helper 大小写不敏感地移除 `ELECTRON_RUN_AS_NODE`；超时定时器在 `finally` 清理；portable 缺失直接失败。
5. **不过度裁剪**：不全局删除 `src/build/test`，不删除 `.node/.dll/.exe/.wasm`、LICENSE/NOTICE。

## 5. 非目标

- 不修改 ZCode 核心、CLI 构建脚本或 `references/`；
- 不升级 Electron、不签名、不做自动更新；
- 不承诺二进制级可复现；目标是运行树哈希、版本、locale 集合与测试结果可复现；
- 不做 UI 虚拟化、启动性能重构等独立优化。

## 6. 验收

- `scripts/test-desktop-build-contract.test.mjs` 通过；
- `bash scripts/build-desktop.sh` 成功，Server/CLI 均为本次重建，Agent 使用 desktop-agent 模式；
- staging 中调试文件与 sourcemap 为 0，native 运行文件保留；
- `win-unpacked/locales` 只有 `en-US.pak` 与 `zh-CN.pak`；
- `bash scripts/test-desktop.sh` 四项通过；在 `ELECTRON_RUN_AS_NODE=1` 污染环境下仍通过；
- UI 单测、`e2e-smoke`、核心边界通过；
- 优化后包体小于基线，前后 JSON 证据可比较。

## 7. 风险与应对

| 风险 | 应对 |
| --- | --- |
| 裁剪误删 native 运行文件 | 按扩展名白名单式裁剪；测试实际 `require(node-pty/ssh2/keyring)` |
| desktop-agent 压缩影响诊断/注册 | 使用上游已有 `keepNames` 模式，不修改核心构建逻辑 |
| 全量重建 CLI 依赖闭包变慢 | 串行构建，保留明确日志；失败即停，不静默复用旧 dist |
| locale 语言码错误导致全部丢失 | 打包后断言精确集合 |
| manifest 树哈希包含时间字段失真 | tree hash 排除 `manifest.json`，只计算运行文件内容 |

## 8. 实施结果（2026-12-05）

- 桌面构建入口已改为重建 UI、Server、CLI 依赖闭包与 `build:desktop-agent`；发行构建显式关闭 coverage。
- `zcode.cjs` 从 31,381,664 bytes 降至 15,808,800 bytes（约 15.1 MiB），不再带 sourcemap。
- staging 从 190,849,027 bytes 降至 152,500,537 bytes，减少 38,348,490 bytes；调试文件 18→0，sourcemap 31→0。
- Electron locale 从 55 个 / 50,643,495 bytes 降至 2 个 / 1,178,663 bytes（`en-US.pak`、`zh-CN.pak`）。
- 包体对比：

| 产物 | 优化前 | 优化后 | 减少 |
| --- | ---: | ---: | ---: |
| zip | 207,720,464 | 188,703,802 | 19,016,662（9.2%） |
| NSIS | 160,791,485 | 147,180,807 | 13,610,678（8.5%） |
| portable | 143,960,985 | 131,584,801 | 12,376,184（8.6%） |

- 验证：8 条工程契约测试通过；staging tree hash/native require 通过；桌面四项常规环境与 `ELECTRON_RUN_AS_NODE=1` 污染环境均 4/4 PASS；UI 47 文件/339 测试通过；`e2e-smoke` PASS（500 轮 60fps）；核心边界与 doctor deep PASS（19 OK / 1 WARN，WARN=开发中未提交）。
- 证据：`artifacts/desktop-optimization/baseline.json`、`artifacts/desktop-optimization/after.json`（gitignored）。
- 独立验收：全新验证者复跑 9 条标准，`passed=true`；工作区在验收前后保持干净。优化已合并 `main`。
