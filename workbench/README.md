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
| `../release/` | 桌面最终产物（portable / NSIS / ZIP / win-unpacked，gitignored） |

## 架构约定（ADR-001 / ADR-002 / ADR-005 / ADR-006 / ADR-007 / ADR-008）

- **底座**：ZCode Agent 核心（agent loop、工具、权限、会话、模型接入、上下文管理），默认只读、不重写。
- **UI**：DSH 风格，代码放在本目录；可复用 DSH 组件（MIT，保留声明）。
- **集成缝**：优先放在 ZCode 客户端/服务端协议边界；不新增 Server API、不修改 V4 协议。
- **桌面端**：Electron 壳加载本机 Server 托管的 UI；自包含 staging 打包便携 Node、Server dist、runtime host 与 UI。
- **启动与存储**：portable NSIS splash + ZIP 直接展开；Electron 独立阶段 splash；主进程 `ui-storage.json` 稳定保存 workspace/会话/布局，避免随机端口 origin 导致 localStorage 丢失。
- **元数据隔离**：Server/Agent 显式锚定 ZCode 数据根、CLI 会话/用量库、Provider、凭据与日志；桌面专属 HOME 仅保留安全白名单，不读取真实 `~/.zcode`。
- **官方能力资产**：复用上游桌面 staging，将官方插件与 bundled skills 放到 Agent 同级 `packages/`；首启即可发现 MCP/Skills/Commands，不共享真实 ZCode 配置。
- **产物发布**：内部 release 保持为构建工作目录，最终产物发布到仓库根目录 `release/` 并生成 SHA-256 清单。
- **核心变更**：确需修改 ZCode 核心时，先写 ADR，说明原因、范围与回滚方案。
- **核心补丁**：经 ADR 批准的补丁放在 `patches/`，由 `scripts/sync-app.sh` 幂等应用；核心边界校验只放行补丁清单中且哈希完全匹配的文件。

## 构建与验证

```bash
# 同步源码到 ZCode 工作副本
bash workbench/scripts/sync-app.sh

# Web：构建 UI + 启动（ZCode Server 托管，3030）
bash scripts/build-dcode-ui.sh
bash scripts/start-dcode.sh

# 桌面：UI → Server/官方 Agent 运行时 → 壳 → staging → zip/nsis/portable
# 最终产物发布到仓库根目录 release/，内含 manifest.json
bash scripts/build-desktop.sh
bash scripts/test-desktop.sh

# UI 单测（在工作副本内）
cd workbench/.work/zcode && pnpm --filter @dcode/ui test
```

全量回归命令见 [AGENTS.md](../AGENTS.md) 与 [docs/runbook.md](../docs/runbook.md)。桌面端构建/运行/排障见 [docs/desktop-runbook.md](../docs/desktop-runbook.md)。

## 工程约定

- 本目录源码是版本控制的事实源；`.work/zcode` 是构建工作副本，不提交。
- 截图、实验数据放 `artifacts/`；桌面最终产物发布到根目录 `release/`，均不提交。
- 需要复用上游代码时，以包/适配层形式引入，并记录来源与许可。
- 每个模块的 README 说明职责、边界与运行方式。
- 版本节奏：UI 与桌面共用产品版本（当前 `0.19.0`，Phase 26.3 紧凑密度 UI 已发布）；阶段 tag 形如 `p12-done` / `phase-22-done` / `phase-24-done`，版本 tag 形如 `v0.14.0` / `v0.15.0` / `v0.16.0` / `v0.17.0` / `v0.18.1` / `v0.19.0`。`0.19.0` 已合并 `main` 并正式发布。
- Lint：dcode UI 的既有大文件在上游 `max-lines` 规则下降为告警；桌面 `stage/release/dist` 由构建与资源测试验证，不进入源码 lint。ZCode 核心规则不变。
