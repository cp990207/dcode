# Gate G0 评审材料

> 日期：2026-12-02
> 结论：**通过**，进入 Phase 1。

## 1. 退出标准核对

| 标准 | 结果 | 证据 |
| --- | --- | --- |
| ZCode 与 DSH 均能在本机跑通（Web 优先） | ✅ | DSH：npm 包 + mock；ZCode：Server + Vite 前端 + mock；截图 `artifacts/ux-baseline/` |
| 体验基线完成，形成 DSH 交互清单 | ✅ | `docs/research/ux-baseline.md` |
| Z1–Z5、D1、D3、X1、X2 有结论 | ✅ | `docs/research/zcode-ui-protocol.md`、`dsh-ui-inventory.md`、`event-model-mapping.md` |
| ZCode Agent 核心边界清单 | ✅ | `docs/research/zcode-agent-boundary.md` |
| 至少 2 个 UI 集成方式加权对比 | ✅ | `docs/research/ui-integration-options.md`（I1–I4） |
| S1–S5 有通过/失败结论 | ✅ | `docs/research/spike-results.md`；S1 日志 `artifacts/spikes/s1-connect.log` |
| ADR-002 评审通过 | ✅ | `docs/adr/ADR-002-ui-integration.md`（接受） |
| MVP 范围确认 | ✅ | `plans/phase-1-mvp.md` |
| 参考源码未被修改 | ✅ | `scripts/verify-references.sh` 通过 |

## 2. S1 关键证据

`artifacts/spikes/s1-connect.log` 记录：

- `hello` + `clientHello` 成功；
- `projectService.saveProject` 成功；
- `createSession` → `accepted`；
- `subscribeConversationV4` → `subscriptionId`；
- `sendText` → `accepted / startNow`；
- 4 个 conversation frame，含 `turnHeader`、`userInput`、`assistantText`、`state.updated`、`usage`。

## 3. 未决/残余风险

| 项 | 状态 | 处理 |
| --- | --- | --- |
| 审批 UI 未实测 | 未验证 | Phase 1 P1-4 用 `pendingInteractions` + `resolveInteraction` 实现并测试 |
| diff 真实载荷未实测 | 未验证 | Phase 1 P1-5 用工具调用场景补 |
| DSH 组件复制到外部 React 未实测 | 未验证 | Phase 1 P1-1 先复制 DiffBlock/ToolRow 渲染 |
| 仅 mock 模型 | 机制验证足够 | 真实模型由用户配置；不阻塞机制开发 |
| Windows 源码运行需绕过 cmake | 已解决 | 复用安装包 runtime host + 构建 CLI dist |
| Vite 仅监听 localhost | 已知 | 文档记录，使用 `localhost:5173` |

## 4. 结论

Phase 0 的目标“验证 UI 集成缝与实现方式”已达成：

- ZCode 核心可保持不动；
- `@zcode/client` + V4 协议可驱动完整会话；
- DSH UI 资产可分层复用；
- 实现方式确定为 I2。

**批准进入 Phase 1。**
