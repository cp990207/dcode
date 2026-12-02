# ZCode Agent 核心边界

> 结论：ZCode 的 UI 与 Agent 核心之间有**进程边界**。浏览器只通过 WebSocket → `@zcode/server` → stdio NDJSON → `zcode-cli app-server` 访问 Agent；UI 不 import Agent 核心。因此“只换 UI、不动核心”在架构上成立。

## 1. 拓扑

```text
Browser (new UI)
  │  WebSocket /ws（@zcode/rpc 二进制帧）
  ▼
@zcode/server（Hono + WS）
  │  stdio NDJSON（JSON-RPC 风格 envelope）
  ▼
zcode-cli app-server --stdio
  ├─ V4 CommandInbox / CommandExecutor
  ├─ Core AgentRuntime（loop / tools / permission / session）
  └─ ConversationTopicPublisher → snapshot/delta
```

证据：

- 浏览器 `/ws`：`packages/server/src/http.ts:371-383`
- Server 连接装配：`packages/server/src/http.ts:90-141`
- Server ↔ CLI NDJSON：`packages/services/src/zcode-agent/zcodeStdioTransport.ts:89-101`
- 协议文档：`docs/architecture/communication-protocol-layers.md:17-40`

## 2. 不可修改清单（UI-only fork）

以下路径属于 Agent 核心或跨进程契约。默认**只读**；确需修改必须先立 ADR。

### 2.1 Agent 核心

- `apps/zcode-cli/packages/core/**`（agent loop、工具、权限、压缩、MCP、skills、hooks、subagent）
- `apps/zcode-cli/packages/adapters/**`（模型、SQLite session store、MCP/插件/存储适配）
- `apps/zcode-cli/packages/contracts/**`
- `apps/zcode-cli/packages/shared-types/**`
- `apps/zcode-cli/packages/dynamic-workflow/**`、`dynamic-workflow-runtime/**`
- `apps/zcode-cli/packages/bootstrap/src/app/**`
- `apps/zcode-cli/packages/bootstrap/src/zcode-protocol/**`
- `apps/zcode-cli/packages/bootstrap/src/zcode-protocol-v4/**`
- `apps/zcode-cli/packages/bootstrap/src/model-factory.ts`
- `apps/zcode-cli/packages/cli/**`

### 2.2 协议 / 共享契约

- `packages/shared/src/zcode-protocol/**`
- `packages/shared/src/zcode-protocol-v4/**`
- `packages/shared/src/zcode-protocol-legacy-types.ts`
- `packages/shared/src/channels.ts`

### 2.3 Host 侧 Agent 桥（可读，不改语义）

- `packages/services/src/zcode-agent/**`
- `packages/provider/**`、`packages/provider-node/**`
- `packages/session-control/**`（UI 不使用跨会话控制面时可不碰）

### 2.4 RPC 框架

- `packages/rpc/**`（改协议会波及桌面/远控/Server）

## 3. 可改 / 可替换

| 路径 | 说明 |
| --- | --- |
| `packages/web/**` | Web shell；可 fork 或作为启动参考 |
| `packages/ui/**` | React UI、hooks、Zustand store；可复用或整体替换 |
| 新增 app 包 | 放在同一 pnpm workspace，依赖 `@zcode/client` / `@zcode/shared` |

`packages/server/**`、`packages/client/**` 尽量不改；优先复用。

## 4. 扩展点与 UI 耦合

| 能力 | Engine 位置 | UI 是否必需 | 结论 |
| --- | --- | --- | --- |
| MCP | `core/src/mcp/`、`adapters/mcp` | 设置页/工具卡需要 | Agent 从 workspace 配置读取；UI 可不实现设置 |
| Skills | `core/src/skills/`、`bootstrap/src/skills.ts` | Composer `@` 面板需要 | UI 通过 `ISkillsService` 只读/激活 |
| Hooks | `core/src/hooks/` | 审批/信任 UI 需要 | Engine 独立执行 |
| Plan mode | `core/src/permission/plan-mode-policy.ts` | 计划面板需要 | UI 发 `planEnabled`/`mode`，渲染 `snapshot.plan` |
| Subagents | `core/src/subagent/` | 子会话面板需要 | UI 可订阅子会话 |

证据：`packages/ui` 不依赖 `@zcode/core`；UI 只通过 `IServiceAccessor` / V4 类型访问能力（`packages/ui/src/hooks/useServices.tsx:44-50`）。

## 5. 执行规则

1. 我们的工作副本在 `workbench/.work/zcode`（gitignore），`references/zcode` 永远只读。
2. 每次 Gate 运行 `scripts/verify-references.sh`，证明参考源码未被修改。
3. 如果实现过程中发现必须改核心：
   - 停止；
   - 写 ADR，说明原因、最小改动、回滚方案；
   - 评审通过后再改。
4. 核心边界清单随上游版本更新而复核（Phase 0 gate、每次升级）。

## 6. 关键文件索引

- UI 入口：`packages/web/src/main.tsx:1867-1894`
- `@zcode/client`：`packages/client/src/index.ts:1-17`、`packages/client/src/websocket.ts:62-113`
- 服务契约：`packages/services/src/accessor.ts:70-149`、`packages/services/src/zcode-agent/zcodeAgent.ts:702-1210`
- V4 协议：`packages/shared/src/zcode-protocol-v4/{command,snapshot,rows,delta,transport}.ts`
- Agent loop：`apps/zcode-cli/packages/core/src/runtime/methods/turn.ts:108`
- 工具执行：`apps/zcode-cli/packages/core/src/tool/executor/impl.ts:25`
- 权限：`apps/zcode-cli/packages/core/src/permission/service.ts:98`
- 会话存储：`apps/zcode-cli/packages/adapters/src/storage/session-store/sqlite-session-store.ts:235`
