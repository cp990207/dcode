# 调研笔记

Phase 0 的调研产出放在这里。每份笔记必须能回答一个明确问题，并给出来源（文件路径 + 锁定 commit）。

## 约定

- 结论先行：开头写“结论”，再写证据。
- 证据可追溯：引用 `references/<repo>/<path>:<line>`，并注明 `references/LOCK.md` 中的 commit。
- 区分事实与推测：推测标注“待验证”。
- 不做产品实现；验证代码放 `artifacts/spikes/`（不入库）。

## 交付物

| 文件 | 回答的问题 | 状态 |
| --- | --- | --- |
| `ux-baseline.md` | 两套 UI 的差异与 DSH 交互清单 | 模板已建 |
| `zcode-agent-boundary.md` | ZCode Agent 核心边界与“不可动”清单 | 待开始 |
| `zcode-ui-protocol.md` | ZCode 前端/后端协议与会话生命周期 | 待开始 |
| `dsh-ui-inventory.md` | DSH UI 组件、数据模型与复用成本 | 待开始 |
| `event-model-mapping.md` | ZCode 事件 → DSH 展示模型映射 | 待开始 |
| `spike-results.md` | S1–S5 的通过/失败结论 | 待开始 |
| `ui-integration-options.md` | I1–I4 实现方式加权对比 | 待开始 |

对应的研究问题、Spike 计划与 Gate 标准见 [`plans/phase-0-research.md`](../../plans/phase-0-research.md)。
