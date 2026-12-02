/**
 * S1 Spike：验证不修改 ZCode Agent 核心时，新 UI 能否通过 @zcode/client
 * 连接 ZCode Server、完成 V4 握手、创建会话、订阅会话并收到结构化帧。
 *
 * 运行方式（在 ZCode 工作副本内）：
 *   ZCODE_WS_URL="ws://127.0.0.1:3030/ws?token=..." \
 *   ZCODE_WORKSPACE="D:/path/to/workspace" \
 *   pnpm exec tsx spikes/s1-connect.ts
 */
import { connectViaWebSocket } from '@zcode/client'
import {
  V4_WIRE_PROTOCOL_VERSION,
  type ClientHello,
} from '@zcode/shared/zcode-protocol-v4'

const wsUrl = process.env.ZCODE_WS_URL
const workspacePath = process.env.ZCODE_WORKSPACE
const prompt = process.env.ZCODE_PROMPT ?? 'S1 spike: reply with a short greeting.'
const waitMs = Number(process.env.ZCODE_WAIT_MS ?? 12000)

if (!wsUrl || !workspacePath) {
  console.error('missing ZCODE_WS_URL or ZCODE_WORKSPACE')
  process.exit(2)
}

const clientId = `spike-${crypto.randomUUID()}`
const workspaceKey = workspacePath
const workspace = { workspacePath }

function log(label: string, value: unknown) {
  console.log(`[${new Date().toISOString()}] ${label}`, JSON.stringify(value, null, 2))
}

async function main() {
  log('connect', { wsUrl: wsUrl.replace(/token=[^&]+/, 'token=***') })
  const services = await connectViaWebSocket(wsUrl)
  const agent = services.zcodeAgentService

  const hello = await agent.helloConversationV4()
  log('hello', hello)

  const clientHello: ClientHello = {
    kind: 'clientHello',
    protocolVersion: V4_WIRE_PROTOCOL_VERSION,
    clientId,
    clientKind: 'web',
    appVersion: 'dcode-s1-spike',
    capabilities: {},
  }
  await agent.initializeConversationV4(clientHello)
  log('clientHello', { ok: true })

  // 独立 Server 是 remote host：创建会话前必须先有项目归属。
  const project = await services.projectService.saveProject({
    name: 's1-spike',
    roots: [workspacePath],
  })
  log('project', project)
  // Windows 下服务端回传的 rootPath 使用反斜杠；后续命令必须使用同一规范路径。
  const projectRoot = project.roots[0]?.rootPath ?? workspacePath

  // 事件过滤按 workspace 路径精确匹配；必须与订阅命令使用同一路径。
  const frameSub = agent.onDynamicConversationFrame({ workspacePath: projectRoot })((frame) => {
    frames.push(frame)
    log('conversation-frame', frame)
  })
  const indexSub = agent.onDynamicSessionsIndexFrame({ workspacePath: projectRoot })((frame) => {
    log('sessions-index-frame', frame)
  })

  const frames: unknown[] = []

  const sessionId = `sess_${crypto.randomUUID()}`
  const createEnvelope = {
    commandId: crypto.randomUUID(),
    clientId,
    sessionId: null,
    type: 'createSession' as const,
    payload: {
      workspaceId: projectRoot,
      sessionId,
    },
    issuedAt: Date.now(),
  }
  const createAck = await agent.sendConversationCommandV4({
    workspacePath: projectRoot,
    projectId: project.id,
    envelope: createEnvelope,
  })
  log('createSession-ack', createAck)

  const subscribeAck = await agent.subscribeConversationV4({
    workspacePath: projectRoot,
    sessionId,
  })
  log('subscribe-ack', subscribeAck)

  const sendEnvelope = {
    commandId: crypto.randomUUID(),
    clientId,
    sessionId,
    type: 'sendText' as const,
    payload: { text: prompt },
    issuedAt: Date.now(),
  }
  const sendAck = await agent.sendConversationCommandV4({
    workspacePath: projectRoot,
    projectId: project.id,
    envelope: sendEnvelope,
  })
  log('sendText-ack', sendAck)

  await new Promise((resolve) => setTimeout(resolve, waitMs))
  log('summary', {
    sessionId,
    frameCount: frames.length,
    keys: frames.slice(0, 5).map((f) => Object.keys(f as object)),
  })

  frameSub.dispose?.()
  indexSub.dispose?.()
  process.exit(0)
}

main().catch((error) => {
  console.error('[s1] failed:', error)
  process.exit(1)
})
