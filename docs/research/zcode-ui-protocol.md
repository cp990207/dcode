# ZCode UI 协议与客户端

> 结论：新 UI 应使用 V4 协议，通过 `@zcode/client` 的 `connectViaWebSocket()` 连接 `/ws`，而不是直接拼 WebSocket 帧。`@zcode/client` 不依赖 React，浏览器路径只依赖全局 `WebSocket`。

## 1. 传输与握手

### 1.1 浏览器 ↔ Server

- WebSocket：`ws(s)://<host>/ws`（普通 Web 模式）；`/ws/host` 是受信 Host 模式。
- 序列化：VS Code 风格二进制帧 `[type tag][VQL length][data]`（`packages/rpc/src/serialization.ts`）。
- 客户端封装：`packages/client/src/websocket.ts:23-113`（`wrapBrowserWebSocket` + `connectViaWebSocket`）。
- 服务调用：`ChannelClient` / `ChannelServer` / `ProxyChannel`（`packages/rpc/src/`）。

### 1.2 HTTP 端点

| 端点 | 作用 |
| --- | --- |
| `GET /api/server-info` | serverId、version、workspaces、能力 |
| `GET /ws` | 普通终端客户端 RPC |
| `GET /ws/host` | 受信 Host relay（需要 capability token） |
| `POST /api/rpc-host-capability` | 签发 host capability |
| `GET *` | 静态 Web SPA |

鉴权：`ZCODE_SERVER_AUTH_TOKEN`；支持 `Authorization: Bearer`、`?token=`、cookie。`zcode --web` 非本机监听会自动生成 token。

### 1.3 V4 握手

连接后必须先握手，否则 `assertReady()` 抛 `handshakeRequired`：

- `helloConversationV4()`：`packages/services/src/zcode-agent/zcodeAgent.ts:1015`
- `initializeConversationV4(clientHello)`：`:1017`
- 参考实现：`packages/ui/src/v4/agentV4ConnectionHandshake.ts:27-50`

## 2. 客户端 API

```ts
import { connectViaWebSocket } from '@zcode/client'

const services = await connectViaWebSocket(wsUrl)
const agent = services.zcodeAgentService
// 1) V4 握手
// 2) subscribeSessionsIndexV4 / subscribeConversationV4
// 3) sendConversationCommandV4(createSession / sendText / stop / resolveInteraction)
```

- `connectViaWebSocket(wsUrl, options?)` → `IServiceAccessor`（`packages/client/src/websocket.ts:62-100`）。
- 服务代理：`RemoteServiceAccess`（`packages/client/src/remoteServiceAccess.ts:76`），`zcodeAgentService` 在 `:208-210`。
- `@zcode/client` 依赖仅 `@zcode/rpc`、`@zcode/services`、`@zcode/shared`，**不依赖 React**。
- 这些包是 `private: true` 且导出 `src/index.ts`，新 UI 必须位于同一 pnpm workspace（或自行打包）。

## 3. V4 协议（新 UI 只实现 V4）

主事实源：`packages/shared/src/zcode-protocol-v4/`。

| 能力 | 类型/方法 | 文件:行 |
| --- | --- | --- |
| 命令全集 | `CommandPayload` | `command.ts:89-383` |
| 创建会话 | `createSession` | `command.ts:91-140` |
| 发送文本 | `sendText` | `command.ts:142-210` |
| 停止 | `stop` / `stopSubagent` | `command.ts:211-222` |
| 交互响应（审批） | `resolveInteraction` | `command.ts:313-332` |
| 切换模型/重命名/删除 | `switchModelConfig` / `renameSession` / `deleteSession` | `command.ts:345`、`:381-382` |
| 命令 envelope | `createCommandEnvelope` 等价逻辑 | `command.ts:435-454`；参考 `packages/ui/src/v4/commandFactory.ts:91-118` |
| 快照 | `ConversationSnapshot` | `snapshot.ts:551-598` |
| 行 union | `ConversationRow` | `rows.ts:455-526` |
| 流式 delta | `row.delta` / `state.updated` | `delta.ts:111-195` |
| 主题帧 | `v4/conversation/frame` | `transport.ts:207-236`、`:439-454` |
| 文件变更 | `conversationFileChangesV4` | `transport.ts:618-649` |
| 用量 | `v4/conversation/usage`、`v4/usage/stats` | `transport.ts:844-876` |

### 3.1 关键行类型

- `turnHeader`：`rows.ts:68`
- `userInput`：`rows.ts:119`
- `assistantText`：`rows.ts:178`（`state="streaming"`）
- `toolCall`：`rows.ts:213-242`（`status`、`inputText`、`input`、`output`、`progress`、`approvalInteractionId`）
- `subagent`：`rows.ts:274`
- `hookInvocation`：`rows.ts:329`
- `ExitPlanMode` 工具行：`rows.ts:355-424`

### 3.2 审批 / 交互

- 请求：snapshot 的 `pendingInteractions[]`，`payload.kind="permission"`（`snapshot.ts:270-292`、`:344-388`）。
- 响应：`resolveInteraction` command，`answer.optionId/freeText/action/content`（`command.ts:313-332`）。
- UI 参考：`packages/ui/src/v4/V4InteractionDialogs.tsx:206-270`。

### 3.3 流式与恢复

- 下行帧：`v4/conversation/frame`（snapshot / delta）。
- 投影应用纯函数：`packages/shared/src/zcode-protocol-v4/apply.ts:156`。
- 帧装配：`packages/shared/src/zcode-protocol-v4/wire-assembler.ts:144`。
- 参考实现：`packages/ui/src/v4/agentConversationTransport.ts:296-370`、`conversationProjectionStore.ts:845`。
- 恢复语义：`base`（logEpoch+seq）、snapshot/resume、gap resync、`subscriptionId` 代际、`deliveryProfile`（Web 用 `web-remote-replayable`）。

## 4. 会话生命周期

1. 连接 `/ws`，完成 V4 握手。
2. `subscribeSessionsIndexV4({ workspacePath, workspaceIdentity? })` 渲染会话列表。
3. `createSession`（客户端生成 `sess_${crypto.randomUUID()}`），再 `sendText`。
4. `subscribeConversationV4({ workspacePath, sessionId })` 接收 snapshot + 后续 delta。
5. 工具/审批/状态都在 snapshot 行与 `pendingInteractions` 中。
6. `stop` 中断；`resolveInteraction` 回应审批。
7. 重启后重新订阅，CLI 的 SQLite store + cold resume 恢复历史。

## 5. 构建与运行

- 版本：Node ≥24.0.0，pnpm 10.33.2（`package.json`、`mise.toml`）。
- 开发：`pnpm install` → `pnpm dev:web`（Web 5173，Server 3030，Vite 代理 `/ws`、`/api`）。
- 发行：`pnpm build:zcode` 后 `zcode --web`。
- 环境变量：`ZCODE_SERVER_WORKSPACE`、`PORT`、`ZCODE_SERVER_HOST`、`ZCODE_WEB_STATIC_ROOT`、`ZCODE_SERVER_AUTH_TOKEN`、`ZCODE_DATA_BASE_DIR`。
- Agent 进程：`ZCODE_AGENT_SERVER_COMMAND` / `ZCODE_AGENT_SERVER_ARGS_JSON`（默认查找 CLI dist 或 tsx）。

## 6. 无 API Key 的驱动手段

已确认存在但需自行拼装：

- `apps/zcode-cli/e2e/compact-microcompact/scripted-provider.mjs`（本地 HTTP scripted provider）。
- `apps/zcode-cli/packages/bootstrap/tests/helpers/fake-provider-server.ts`（Anthropic/OpenAI wire）。
- `registry-backed-test-app.ts`（注入 modelExecutor，无网络）。
- `fake-zcode-app.ts` / `zcode-protocol-fixture.ts`（无模型的协议 fixture）。

推荐 Phase 1 验证路径：

1. 启动 scripted provider（或自写 OpenAI/Anthropic 兼容 mock）；
2. 通过 `provider_config.json`（`ZCODE_DATA_BASE_DIR/.zcode/v2/`）配置本地 baseURL；
3. 启动 `@zcode/server`；
4. 新 UI 走 `/ws` 完成 createSession/sendText。

> 状态：**UNVERIFIED 端到端**。组件都存在，但没有现成“Web UI + scripted provider”脚本；Phase 1 需实测。

## 7. 关键文件索引

- Web 入口：`packages/web/src/main.tsx:1852-1894`
- Client：`packages/client/src/index.ts:1-17`、`websocket.ts:62-113`
- Services：`packages/services/src/accessor.ts:70-149`、`zcode-agent/zcodeAgent.ts:702-1210`
- V4：`packages/shared/src/zcode-protocol-v4/`
- UI 参考：`packages/ui/src/v4/agentConversationTransport.ts`、`SessionPane.tsx`、`conversationProjectionStore.ts`
- Server：`packages/server/src/http.ts:344-482`
