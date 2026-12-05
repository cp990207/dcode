# 开发工作台

dcode 的产品实现放在这里。ZCode Agent 核心来自 `references/zcode`，在本目录的 `.work/zcode` 工作副本中构建与运行，核心源码保持只读。

## 目录

| 路径 | 内容 |
| --- | --- |
| `apps/dcode-ui` | dcode UI（React 19 + Vite + TypeScript）；版本与阶段写入 `package.json` 的 `dcode.phase` |
| `apps/dcode-desktop` | Electron 桌面壳（主进程/preload/Server 生命周期/staging 打包配置） |
| `scripts/sync-app.sh` | 把两个 app 同步到 `workbench/.work/zcode` 并注册 pnpm workspace |
| `.work/zcode` | ZCode 工作副本 + 我们的 app（gitignored，可随时重建） |
| `.work/*` | 数据、日志、运行清单、视觉基线产物等（gitignored） |

## 架构约定（ADR-001 / ADR-002 / ADR-005）

- **底座**：ZCode Agent 核心（agent loop、工具、权限、会话、模型接入、上下文管理），默认只读、不重写。
- **UI**：DSH 风格，代码放在本目录；可复用 DSH 组件（MIT，保留声明）。
- **集成缝**：优先放在 ZCode 客户端/服务端协议边界；不新增 Server API、不修改 V4 协议。
- **桌面端**：Electron 壳加载本机 Server 托管的 UI；自包含 staging 打包便携 Node、Server dist、runtime host 与 UI。
- **核心变更**：确需修改 ZCode 核心时，先写 ADR，说明原因、范围与回滚方案。

## 构建与验证

```bash
# 同步源码到 ZCode 工作副本
bash workbench/scripts/sync-app.sh

# Web：构建 UI + 启动（ZCode Server 托管，3030）
bash scripts/build-dcode-ui.sh
bash scripts/start-dcode.sh

# 桌面：UI → Server/CLI desktop-agent → 壳 → staging → zip/nsis/portable
bash scripts/build-desktop.sh
bash scripts/test-desktop.sh

# UI 单测（在工作副本内）
cd workbench/.work/zcode && pnpm --filter @dcode/ui test
```

全量回归命令见 [AGENTS.md](../AGENTS.md) 与 [docs/runbook.md](../docs/runbook.md)。桌面端构建/运行/排障见 [docs/desktop-runbook.md](../docs/desktop-runbook.md)。

## 工程约定

- 本目录源码是版本控制的事实源；`.work/zcode` 是构建工作副本，不提交。
- 构建产物、截图、实验数据放 `artifacts/`，不提交。
- 需要复用上游代码时，以包/适配层形式引入，并记录来源与许可。
- 每个模块的 README 说明职责、边界与运行方式。
- 版本节奏：UI 与桌面共用产品版本（当前 `0.12.0`）；阶段 tag 形如 `p12-done` / `phase-12-done`，版本 tag 形如 `v0.12.0`。
