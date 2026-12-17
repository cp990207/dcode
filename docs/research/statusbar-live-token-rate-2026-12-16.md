# 底部状态栏实时 Token 速率调研

> 日期：2026-12-16
> 触发：用户希望底部状态栏展示 Token 消耗速率与实时速率，并参考 DSH 底部栏和 `dsh-live-token-stats`。
> 结论：在不修改 ZCode 核心、V4 协议或 Server API 的前提下，dcode 可以在 UI 层观测真实行增量，复用插件的 3 秒窗口、TTFT、停顿和空闲结算语义；实时 Token 数使用明确标注的密度估算，步骤结束时用核心 `turnHeader.outputTokens` 增量校准。

## 1. 当前版本与参考基线

本轮以运行中的安装为准，而不是沿用旧文档版本：

| 项目 | 本轮核实版本 | 证据 |
| --- | --- | --- |
| DSH 运行时 | `0.3.0-rc.2` | `Runtime.getVersion`；安装目录 `@deepseek-ai/dsh/package.json:4` |
| DSH Desktop 构建 | `7196f87a0274d73be3e5317f856286ca0487a298` | Desktop `package.json` 构建字段 |
| `dsh-live-token-stats` | `0.4.11` | Inspect `packageDir` 指向当前 profile；插件 `package.json:3` |
| 仓库 DSH 只读快照 | `bb6cdc38265d`（`0.3.0-rc.1`） | `references/LOCK.md:9` |

`docs/research/statusbar-observability-2026-12-10.md` 记录的 `0.2.2-rc.5`、`dsh-live-token-stats@0.4.9` 和 `references/dsh@841f76d3c519` 已过时，仅作为 Phase 19 的历史记录保留。

## 2. DSH 官方底部栏的真实组成

DSH 没有独立的 `StatusBar.tsx`。底部行由 InputBar 的 composer dock、官方 Activity/Usage 两个 slot pill 和 ContextMeter 组合：

- `conversation.composer.dock` 是 session-scoped list slot；InputBar 先渲染 slot，再渲染 ContextMeter。
- 官方注册 `activity(order=0)` 与 `usage(order=1)`；插件注册 `dsh-live-token-stats(order=10)`。
- 当前 profile 使用 `performanceUsage: detailed`，因此显示完整读数。

关键源码：

- 安装版 `@deepseek-ai/dsh-client-ui-chat/src/client/chat/StatsPills.tsx:24-83,108-119,166-176,251-347`
- 安装版 `@deepseek-ai/dsh-client-ui-conversation/src/client/skeleton/InputBar.tsx:602-607`
- 安装版 `@deepseek-ai/dsh-client-ui-conversation/src/client/skeleton/ContextMeter.tsx:57-166`
- 安装版 `@deepseek-ai/dsh-client-ui-chat/src/client/contract/turn-metrics.ts:12-42`

官方语义：

| 区段 | 数据源 | 口径 |
| --- | --- | --- |
| Activity | `sessionStats`，缺失时回退当前节点窗口 | 轮次/步骤来自持久投影；TPS = `sum(outputTokens) / sum(decodeMs)`，只统计已结算 step |
| Usage | `tokenUsage` | 总量 = 未缓存输入 + 缓存读 + 缓存写 + 输出；缓存命中 = 缓存读 / 三个输入桶之和 |
| Context | `contextPressure` / `contextBreakdown` | 百分比优先 `projectedTokens`，回退 `pressureTokens`；组成条只是密度估算 |

官方 TPS 是 decode-only 吞吐，不包含 TTFT；运行中的当前 step 不进入官方速度。

## 3. `dsh-live-token-stats@0.4.11` 的真实算法

当前 profile 没有覆盖插件配置，采用默认值：

- `rateWindowMs = 3000`
- `tokenizerMode = bpe`
- `asciiTokenPerChar = 0.3`
- `cjkTokenPerChar = 0.6`
- `debug = false`

### 3.1 数据链路

Host 拦截 DSH `llm/stream` waterfall，对 `text-delta`、`reasoning-delta`、`tool-call-delta` 和 `usage` 累计；浏览器通过插件自注册 RPC 拉快照：

- 生成中约 100ms 轮询；
- step 仍在但模型流已结束约 500ms；
- 空闲 5000ms。

实时通道是插件自有通道，不是 DSH 官方会话投影。ZCode V4 没有等价的 `llm/stream` 浏览器可见事件。

### 3.2 速率公式

```text
cutoff  = asOf - rateWindowMs
samples = 最近 rateWindowMs 内的 {time, tokens} 样本
spanMs  = max(50, min(asOf - stepStartAt, rateWindowMs))
tps     = sum(samples.tokens) / (spanMs / 1000)
```

- 开始阶段分母包含 TTFT；超过窗口后固定为窗口长度。
- 窗口内无样本时不输出 TPS，不显示虚假的 0。
- 相邻样本间隔 `>=300ms` 计入停顿；流结束后冻结，不把工具执行时间算成模型停顿。
- 全程平均 = 当前输出 Token / 自 step 开始耗时。
- 空闲显示上次结算 step 的速度、输出和 TTFT。

证据：插件 `lib/index.js:141864-142065`、`lib/client.js:200-398`。

### 3.3 Token 估算与校准

- 默认 BPE 使用内置 DeepSeek V4 词表，Host 包约 7.6 MB；它对 DeepSeek V4 最接近，但不是多 Provider 通用分词器。
- `density` 回退模式按码点计数：ASCII 每字符 `0.3`，所有非 ASCII 码点每字符 `0.6`，逐段保留小数，展示时取整。
- 官方 `usage.outputTokens` 到达后替换输出总数，`exact=true`；已采集的窗口样本仍是估算，因此实时速度继续带 `~`。
- reasoning 已包含在官方输出 Token 中，不重复累加；输入和缓存不参与 TPS。

证据：插件 `lib/index.js:36-67,141932-142065`、`lib/index.d.ts:104-165`。

### 3.4 UI 语义

插件外显固定两个槽位：

- 生成中：实时速度 + 实时输出；
- 等待首字：首字延迟；
- 空闲：上次结算平均速度 + 输出。

详情包含实时速度、平均速度、已停顿、实时输出、首字延迟、上次结算速度、估算/实际偏差。当前 `0.4.11` 还会把官方 Activity 的 TPS 改写为计入 TTFT 的全会话平均速度；dcode 不复刻这种 DOM patch，而是直接用自己的状态驱动组件。

## 4. ZCode V4 可验证字段与限制

| 需求 | V4 / dcode 现有来源 | 结论 |
| --- | --- | --- |
| 流式正文/思考增量 | `assistantText` / `reasoning` 的 `row.delta(path="text")` | 可观测 |
| 工具参数增量 | schema 支持 `toolCall.row.delta(path="inputText")`，但 dcode 使用的 `web-remote-replayable` 配置 `streamPaths.inputText=false` | 只能收到最终工具行，不能实时观测参数增量 |
| 同一模型响应分组 | `assistantResponseId`（正文、思考、工具共享） | 可作为 step 代理 |
| 每步精确输出 Token | `turnHeader.outputTokens` 在 `ModelComplete` 上按 step 增量 | 可校准，但它是产品轮次累计值 |
| 累计输入/输出/缓存 | `usage.cumulative` | 已映射 |
| 普通 Provider 模型时长 | 普通 turn 终态没有 `modelDurationMs`；当前主要来自 Highspeed | 不能依赖 |
| 最近一次完成请求的精确指标 | 独立 `model.request.metrics` 通知，含 `durationMs/timeToFirstContentMs/outputTokens/querySource` | 可订阅，用于空闲精确 TPS；旧 Host 无方法时降级 |
| 逐 delta 服务端时间戳 | V4 snapshot/delta 未提供 | 不能诚实还原服务端 TTFT/decode 时长 |
| 历史 step-finish | legacy `readSession` 的 `step-finish.tokens` | 可只读恢复历史，但不是实时窗口 |

协议证据：

- `workbench/.work/zcode/packages/shared/src/zcode-protocol-v4/snapshot.ts:197-215`
- `workbench/.work/zcode/packages/shared/src/zcode-protocol-v4/rows.ts:66-115,174-241`
- `workbench/.work/zcode/packages/shared/src/zcode-protocol-v4/core.ts:19-24,48-58`
- `workbench/.work/zcode/packages/shared/src/zcode-protocol-v4/telemetry.ts:357-386`
- `workbench/.work/zcode/packages/shared/src/session-debug.ts:85-100`
- `workbench/.work/zcode/packages/services/src/zcode-agent/zcodeAgent.ts:1135-1143`
- `workbench/.work/zcode/apps/zcode-cli/packages/bootstrap/src/zcode-protocol-v4/product-projection.ts:3235-3298,5820-5918`
- `workbench/apps/dcode-ui/src/zcode/rows.ts:107-180`
- `workbench/apps/dcode-ui/src/zcode/connection.ts:1314-1336`

ZCode 的 `/ws` 约 150ms flush 会合并短增量，且 replayable 配置关闭 `inputText` 流式追加。dcode 不能把合并帧当成服务端原始 chunk，但可以记录每个合并帧到达浏览器的时间，并明确标注为“浏览器接收速率估算”。协议禁止客户端拿本地时钟与服务端 Timestamp 相减，因此本方案只使用浏览器本地接收时间，不混用两种时钟。

核心还提供独立的 `model.request.metrics` 通知：一次成功请求完成后携带 `durationMs`、`timeToFirstContentMs`、`outputTokens`、`querySource` 等。它不进入旧 strict telemetry union，旧 App 会忽略未知通知；dcode 已能力检测订阅并由真实 E2E 确认。只有 `querySource === "main_turn"` 且 TTFT/时长合法时才计算精确输出 TPS：

```text
decodeMs = durationMs - timeToFirstContentMs
tps     = outputTokens / (decodeMs / 1000)
```

该指标用于“上次请求”精确读数，不冒充生成中的实时速率；旧 Host 不支持时静默降级。

## 5. 选定方案

### 5.1 UI-only 实时追踪器

新增纯 TypeScript `LiveTokenTracker`，由 React hook 驱动：

1. 以 `sessionId + logEpoch` 为生命周期键；切换会话、重连或 rewind 时重置。
2. 观察当前 `SessionView` 行文本的正向增长，记录浏览器接收时间；工具行只在其最终出现时计数。
3. 按 `assistantResponseId` 聚合正文、reasoning 和最终工具行；新 response 开始新 step。
4. 使用插件的 density 回退公式估算输出 Token；工具名按 toolCall 去重计一次。
5. 复用 3 秒窗口、50ms 最小跨度、300ms 停顿阈值和空闲冻结语义。
6. `turnHeader.outputTokens` 增加时，以增量校准当前 step 的实际输出 Token，并保留估算值用于偏差展示。
7. 速度始终标注为客户端观测估算；Token 数在官方 usage 到达后去掉估算前缀。
8. 订阅 `model.request.metrics`，为空闲态提供最近一次主轮请求的精确 TPS、输出 Token 和 TTFT。

### 5.2 状态栏展示

将现有“最近一轮”段升级为“实时 Token”段：

- 生成中：`~53.0 tok/s · ~2,123 token`；
- 等待首字：`首字延迟 2.3s`；
- 长时间停顿：优先显示 `已停顿`，不显示过期窗口速率；
- 空闲：优先显示 `68.7 tok/s · 1,248 token`（上次请求精确指标），无指标时回退 `~68.7 tok/s · 1,248 token`（客户端观测结算）；
- 无实时样本时回退到现有产品轮次读数，不制造空值。

详情补充实时速度、平均速度、已停顿、首字延迟、估算/实际、上次请求精确指标、统计口径和“仅统计输出”的说明。窄屏优先保留实时速率，缓存命中、会话平均速度等次级读数先降级。

### 5.3 数据所有权与事件顺序

```mermaid
sequenceDiagram
    participant Core as ZCode Core
    participant WS as V4 WebSocket
    participant View as SessionView
    participant Tracker as LiveTokenTracker
    participant UI as ComposerStatsDock

    Core->>WS: row.delta(text/inputText)
    WS->>View: applyDeltas（约 150ms 合并帧）
    View->>Tracker: sync(view, browserNow)
    Tracker->>Tracker: 估算增量、写入 3s 窗口样本
    Tracker-->>UI: snapshot(now)
    Core->>WS: ModelComplete → turnHeader.outputTokens 增量
    WS->>View: row.upserted(turnHeader)
    View->>Tracker: sync(view, browserNow)
    Tracker->>Tracker: 用实际输出校准并结算 step
    Tracker-->>UI: lastSettled + idle
    Core->>UI: model.request.metrics（duration / TTFT / output / querySource）
    UI->>UI: 空闲优先展示精确请求 TPS / 输出 / TTFT
```

会话事实仍只由 ZCode snapshot/delta 拥有；tracker 只保存可丢弃的 UI 观测状态，不写入 localStorage，不回写协议。

## 6. 非目标

- 不修改 ZCode Agent 核心、V4 schema、Server API、桌面壳或 `references/`。
- 不宣称实时 Token 数是 Provider 精确分词；不套用 DeepSeek V4 BPE 到所有模型。
- 不把输入 Token、缓存读写或缓存命中纳入输出 TPS。
- 不新增历史曲线、远程遥测或持久化统计。
- 不通过 DOM patch 改写官方组件。

## 7. 验收标准

1. `pnpm --filter @dcode/ui test` 通过，覆盖窗口衰减、停顿、估算/实际校准、step 切换、会话重置与空态。
2. `bash scripts/build-dcode-ui.sh` 通过。
3. `bash scripts/e2e-smoke.sh` 通过。
4. `bash scripts/e2e-ux.sh` 通过，真实流式阶段出现实时 TPS/输出，空闲显示上次结算，390px 无横向溢出。
5. `bash scripts/e2e-visual.sh --update` 后普通复跑通过。
6. 类型检查、Lint、核心边界和 `git diff --check` 通过。
7. 全新独立验证者亲自复跑并返回 `passed=true`，evidence 非空。

## 8. 风险与取舍

- **估算偏差**：density 不能等价于 Provider tokenizer；UI 始终显示 `~`，结算后展示估算/实际偏差。
- **时钟口径**：TTFT 和速度基于浏览器接收时间，不是服务端 decode 时间；详情明确标注。
- **合并帧**：150ms flush 会平滑短停顿，300ms 阈值仍可发现明显卡顿，但可能漏掉更短停顿。
- **步骤归属**：`assistantResponseId` 是 V4 提供的响应身份；旧快照缺字段时退化为行级观测，不宣称精确 step。
- **窗口截断**：只观测当前加载窗口；新 step 从窗口尾部开始即可恢复，历史缺失不伪造。
