# dcode

个人用编码 harness（coding harness）开发项目。

目标：以 **ZCode 的 Agent 核心** 为底座，采用 **DSH（DeepSeek Harness）风格的 UI 交互与信息展示**，做一个自己日常使用、可持续演进的编码工作台。

> **当前阶段：Phase 0（集成缝验证与决策）**
> 架构方向已定：**ZCode Agent 核心 + DSH 风格 UI**（[ADR-001](docs/adr/ADR-001-integration-architecture.md)）。
> 尚未开始写产品代码；UI 集成方式待 ADR-002，任何对 ZCode 核心的改动都必须另立 ADR。

## 目录导航

| 目录 | 用途 | 入库策略 |
| --- | --- | --- |
| `docs/` | 项目章程、调研笔记、架构文档、ADR 决策记录 | 全部入库 |
| `plans/` | 路线图与各阶段执行计划 | 全部入库 |
| `progress/` | 当前进度、下一步、阻塞项 | 全部入库 |
| `experience/` | 问题与解决方案经验库（踩坑记录） | 全部入库 |
| `references/` | 上游参考源码（浅克隆） | 仅 `README.md` / `LOCK.md` 入库 |
| `workbench/` | 自研代码工作台 | 全部入库 |
| `artifacts/` | 产物：原型、截图、构建输出、实验数据 | 默认不入库 |
| `scripts/` | 环境检查、参考仓同步等辅助脚本 | 全部入库 |

## 快速开始

```bash
bash scripts/check-env.sh           # 检查本机工具链与参考仓状态
bash scripts/update-references.sh   # 拉取/更新参考源码，并重建 references/LOCK.md
```

## 参考版本

四个上游仓库的 commit 固定记录在 [references/LOCK.md](references/LOCK.md)：

- [zai-org/ZCode](https://github.com/zai-org/ZCode) — Apache-2.0
- [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) — MIT
- [zai-org/zcode-plugins](https://github.com/zai-org/zcode-plugins) — Apache-2.0
- [cordiverse/cordis](https://github.com/cordiverse/cordis) — MIT

## 工作原则

1. **阶段门控**：每个 Phase 有明确退出标准，评审通过才进入下一阶段。
2. **决策留痕**：架构选择写入 `docs/adr/`，不用口头结论推进。
3. **参考源码只读**：`references/` 下的代码不修改；我们的实现只放在 `workbench/`。
4. **经验沉淀**：踩坑当天记录到 `experience/log.md`（现象 / 根因 / 解决 / 预防）。
5. **小步提交**：Conventional Commits；阶段结束打 tag。
6. **上游可跟进**：锁定 commit，适配层保持薄，定期同步窗口。

## 文档入口

- 项目章程：[docs/charter.md](docs/charter.md)
- 主执行计划：[plans/master-execution-plan.md](plans/master-execution-plan.md)
- 架构决策：[ADR-001](docs/adr/ADR-001-integration-architecture.md)
- 路线图：[plans/roadmap.md](plans/roadmap.md)
- Phase 0 计划：[plans/phase-0-research.md](plans/phase-0-research.md)
- 当前进度：[progress/status.md](progress/status.md)
