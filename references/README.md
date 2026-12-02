# 参考源码

本目录存放上游项目源码，仅用于阅读与研究，**不修改、不提交**。

## 仓库清单

| 目录 | 项目 | 用途 | 许可 |
| --- | --- | --- | --- |
| `zcode/` | zai-org/ZCode | ZCode 客户端、服务端、CLI 与 Agent 运行时 | Apache-2.0 |
| `dsh/` | deepseek-ai/deepseek-harness | DSH 主仓库（Cordis 插件架构 + Web UI） | MIT |
| `zcode-plugins/` | zai-org/zcode-plugins | ZCode 官方插件市场与 UI Plugin 示例 | Apache-2.0 |
| `cordis/` | cordiverse/cordis | DSH 依赖的插件框架 | MIT |

版本固定见 [LOCK.md](LOCK.md)（自动生成）。

## 管理方式

- 参考源码不纳入本仓库版本管理。
- **大仓库**（zcode、dsh、zcode-plugins）因本机网络对 github.com 大 pack 传输不稳定，使用 codeload tarball 快照；目录内 `.dcode-source.json` 记录仓库、分支、commit 与获取时间。
- **小仓库**（cordis）使用浅克隆（`--depth 1`）。
- 拉取/更新：`bash scripts/update-references.sh`。
- 需要历史时，可对 git 方式的仓库执行 `git fetch --unshallow`。
- 需要切换版本时，重跑脚本（跟随分支 HEAD），或对 git 仓库 `git -C references/<name> checkout <commit>`。

## 阅读重点（按 ADR-001）

- **ZCode**：`apps/zcode-cli/`（协议、会话、Agent）、`packages/`（前端、服务端、共享 UI）、`UI_PLUGIN.md`
- **DSH**：`apps/`、`packages/` 中 Web UI、时间线、工具卡、diff、审批相关组件与数据模型
- **cordis**：仅作 DSH 插件架构参考，不作为集成底座
- **zcode-plugins**：UI Plugin 示例，评估可复用的界面能力

## 阅读入口建议

- ZCode：`README.md`、`AGENTS.md`、`CONTEXT.md`、`DESIGN.md`、`UI_PLUGIN.md`、`apps/zcode-cli/`
- DSH：`README.md`、`AGENTS.md`、`docs/architecture.md`、`docs/development.md`、`apps/`、`packages/`
- Cordis：`README.md`、`packages/`
- zcode-plugins：插件清单与 UI Plugin 示例

## 许可提醒

引用或复制上游代码到 `workbench/` 前，确认许可证条款并保留版权声明。Apache-2.0 需保留 NOTICE（如有）；MIT 需保留版权与许可文本。
