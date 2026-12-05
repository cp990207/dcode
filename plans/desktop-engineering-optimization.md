# 桌面工程优化计划（2026-12-05）

> 分支：`chore/desktop-engineering-optimization`（基于 `main` @ `v0.12.0`）。
> 调研：[docs/research/desktop-engineering-optimization-2026-12.md](../docs/research/desktop-engineering-optimization-2026-12.md)。
> 目标：收干净桌面包体、构建一致性与测试可复现性；不修改 ZCode 核心。

## 1. 验收标准

1. 桌面构建按固定顺序重建 UI、Server、CLI 依赖闭包、CLI `build:desktop-agent`、desktop main 与 staging。
2. staging 拒绝普通 CLI 调试 bundle；manifest 可重算运行树哈希并记录 Agent 构建模式。
3. staging 不含 `.map/.pdb/.obj/.iobj/.ipdb/.tlog`，但保留 `.node/.dll/.exe/.wasm` 与运行时目录。
4. Electron 固定 44.7.0，打包只保留 `en-US.pak` 与 `zh-CN.pak`。
5. 桌面测试净化 `ELECTRON_RUN_AS_NODE`，清理超时定时器与失败路径进程；portable 缺失直接失败。
6. 优化后 zip/NSIS/portable/win-unpacked 均小于基线，且有 `artifacts/desktop-optimization/after.json` 证据。
7. UI 单测、`e2e-smoke`、桌面四项与核心边界通过；独立验证者复跑通过。

## 2. 任务拆分

### ENG-0 基线与计划 ✅

- 复核 Phase 12 并先完成提交/合并/tag；
- 从干净 `main` 切优化分支；
- 记录包体、调试文件、locale、Agent bundle 基线；
- 落库调研与本计划。

### ENG-1 构建新鲜度

- `build-dcode-ui.sh` 统一执行 frozen install；
- `build-desktop.sh` 清理并重建 Server/CLI dist；
- 串行重建 CLI 依赖闭包，再执行 `build:desktop-agent`；
- 显式关闭 coverage 构建，electron-builder 使用 `--publish never`；
- 按 target 断言产物存在，移除 `|| true` 假成功。

### ENG-2 staging 发行契约

- 增加可导出的裁剪、bundle 断言、tree hash 与 manifest 校验函数；
- 全局裁剪调试/中间文件与 sourcemap；
- 保留 `node-pty` win32-x64 与 `ssh2` native；
- manifest 记录 Agent 模式、裁剪扩展名、运行树哈希与版本；
- 增加 Node 原生工程测试。

### ENG-3 Electron 与包体

- 桌面 app 固定 Electron 44.7.0；
- 打包配置与 lifecycle 测试从 app 自己的 Electron 解析；
- 配置 `electronLanguages: ["en-US", "zh-CN"]`；
- 打包后校验 locale 精确集合。

### ENG-4 测试可复现性

- 新增桌面测试环境 helper，移除 `ELECTRON_RUN_AS_NODE`；
- package 测试清理 120 秒超时定时器；
- lifecycle/resources/package 失败路径统一清理进程与临时目录；
- `test-desktop.sh` portable 缺失直接失败；
- resources 测试重算 manifest、检查 native 与调试残留。

### ENG-5 度量与文档

- 新增 `scripts/measure-desktop-size.mjs`，输出可比较 JSON；
- 更新 desktop runbook、status-report、status、roadmap 与经验日志；
- 记录优化前后数据与剩余限制。

### ENG-6 回归与独立验收

- UI 单测、`e2e-smoke`；
- `build-desktop.sh`、`test-desktop.sh`、污染环境复跑；
- `verify-core-boundary.sh`；
- 派全新独立验证者按真实命令复跑并返回 JSON。

## 3. 关键命令

```bash
# 工程契约单测
node --test scripts/test-desktop-build-contract.test.mjs scripts/test-desktop-test-env.test.mjs

# 完整桌面构建与回归
bash scripts/build-desktop.sh
bash scripts/test-desktop.sh

# 污染环境复现（Git Bash）
ELECTRON_RUN_AS_NODE=1 bash scripts/test-desktop.sh

# 前后包体度量
node scripts/measure-desktop-size.mjs --out artifacts/desktop-optimization/after.json

# 基础回归
pnpm --filter @dcode/ui test   # 在 workbench/.work/zcode 内
bash scripts/e2e-smoke.sh
bash scripts/verify-core-boundary.sh
```

## 4. 回滚

- 代码与配置集中在 `scripts/`、`workbench/apps/dcode-desktop/` 和文档；
- 如出现运行时 native 缺失或压缩 Agent 行为差异，回滚本分支提交并重建；
- 不通过修改核心或放宽测试断言绕过失败。

## 5. 实施结果（2026-12-05）

- ENG-0…ENG-5 已完成；ENG-6 回归与独立验收已通过，待合并 `main`。
- staging：190,849,027 → 152,500,537 bytes；调试文件 18→0；sourcemap 31→0。
- Agent bundle：31,381,664 → 15,808,800 bytes；locale：55→2。
- zip：207,720,464 → 188,703,802（-9.2%）；NSIS：160,791,485 → 147,180,807（-8.5%）；portable：143,960,985 → 131,584,801（-8.6%）。
- 桌面四项常规环境与 `ELECTRON_RUN_AS_NODE=1` 污染环境均 4/4 PASS；UI 339 单测、`e2e-smoke`、核心边界、doctor deep 通过。
