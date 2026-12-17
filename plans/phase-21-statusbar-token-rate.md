# Phase 21：底部状态栏 Token 速率与实时读数（2026-12-16）

> 调研：[docs/research/statusbar-live-token-rate-2026-12-16.md](../docs/research/statusbar-live-token-rate-2026-12-16.md)
> 分支：`phase/21-statusbar-token-rate`（基于当前 `fix/context-summary-layout` @ `f76dac2`，包含 Phase 20 与上下文摘要布局）
> 目标：对齐 DSH `0.3.0-rc.2` 与 `dsh-live-token-stats@0.4.11` 的真实语义，在不改核心/协议/Server API 的前提下，为 dcode 底部栏增加可信的实时输出 TPS、TTFT、停顿、估算/实际校准和空闲结算读数。

## 0. 范围与非目标

**范围内**

- UI-only `LiveTokenTracker` 与 React hook。
- 3 秒滑动窗口、50ms 最小跨度、300ms 停顿阈值。
- ASCII/非 ASCII density 估算，官方 `turnHeader.outputTokens` 增量校准。
- “实时 Token”pill 与详情浮层。
- 确定性 idle/running 夹具、单测、真实流式 UX、视觉基线。
- 调研、计划、经验、进度与独立验收文档。

**非目标**

- 不修改 ZCode Agent 核心、V4 schema、Server API、桌面壳或 `references/`。
- 不引入 DeepSeek V4 BPE 词表或新运行时依赖。
- 不把输入/缓存计入输出 TPS，不伪造服务端精确 TTFT/decode 时长。
- 不新增持久化统计、历史曲线或远程遥测。

## 1. 任务拆分

### P21-0 审计、规格与分支 ✅

- [x] 核对仓库进度、路线图、Phase 19/20 计划与经验日志。
- [x] 核实运行中的 DSH `0.3.0-rc.2` 与插件 `0.4.11`。
- [x] 审计官方 StatsPills、插件 Host/Client 算法和 ZCode V4 字段。
- [x] 建立 `phase/21-statusbar-token-rate` 分支。
- [x] 写入调研文档与可执行验收标准。

**验收**：调研包含版本、源码位置、公式、数据所有权、限制与非目标。

### P21-1 实时追踪器与纯函数测试

- [x] 新增 `liveTokenStats.ts`：
  - density 估算与格式化；
  - `LiveTokenTracker`；
  - 会话/epoch 重置、行增长观测、response 分组、step 结算；
  - 3 秒窗口、TTFT、停顿、平均速度、上次结算；
  - `turnHeader.outputTokens` 增量校准。
- [x] 新增 `useLiveTokenStats.ts`：
  - 以 `SessionView` 为唯一输入；
  - 运行态约 100ms 刷新快照，空闲停止定时器；
  - 不写入存储，不回写协议。
- [x] 新增 `liveTokenStats.test.ts`，覆盖空态、估算、窗口衰减、停顿、校准、step 切换、会话重置与旧快照降级。
- [x] 新增 `generationMetrics.ts`，归一化主轮 `model.request.metrics`，复用核心 `calculateOutputTps`。
- [x] `connection.ts` 能力检测订阅/退订模型指标，按 transport epoch 与 sessionId 过滤。
- [x] `useZCodeSession` 单独持有最近请求指标，按 eventSeq 去重/乱序保护，并在会话/epoch 切换时清理。

**验收**：纯函数测试通过；无 NaN/Infinity；不把历史文本重复计数；校准后输出 Token 精确、速度仍带估算语义。

### P21-2 状态栏 UI、响应式与夹具

- [x] `ComposerStatsDock` 用实时 pill 替换“最近一轮”外显；空闲优先显示上次请求精确指标，无样本时回退产品轮次。
- [x] 展示生成中/等待首字/停顿/空闲四种读数。
- [x] 详情补充实时速度、平均速度、已停顿、首字延迟、估算/实际、上次请求精确指标和统计口径。
- [x] `StatusbarPreview` 支持显式 `liveStats` 夹具。
- [x] `visualFixture` 提供确定性 idle/running 实时读数。
- [x] 窄屏优先保留实时速率，次级缓存/会话速度先降级。

**验收**：1280/768/390px 无横向溢出；同一时间最多一个浮层；Esc/外点/焦点返回不回归；明暗主题一致。

### P21-3 自动化测试与视觉基线

- [x] 扩展 `panels.test.tsx` 覆盖实时/等待/空闲/回退读数。
- [x] `e2e-ux.mjs` 增加真实流式实时 TPS、空闲结算、详情与窄屏断言。
- [x] 视需要补充 smoke 状态栏断言。
- [x] 执行 `bash scripts/e2e-visual.sh --update`，人工检查明暗与窄屏图，再普通复跑。

**验收**：UI 单测、构建、smoke、UX、视觉全部通过；`git diff --check` 通过。

### P21-4 文档、独立验收与收口

- [x] 更新 `progress/status.md`、`plans/roadmap.md`、`AGENTS.md`、README 与经验日志。
- [x] 新增 `docs/phase-21-gate.md`，记录真实命令结果和限制。
- [x] 派全新独立验证者只读复跑验收标准并返回 JSON。
- [x] 仅当 `passed=true` 且 evidence 非空时完成开发收口。

**验收**：独立验收通过；文档互链完整；核心边界零修改。

## 2. 依赖与顺序

```text
P21-0 → P21-1 → P21-2 → P21-3 → P21-4
```

P21-1 的稳定快照形状是 P21-2 的前置；P21-3 的视觉更新必须在 UI 与夹具稳定后执行。

## 3. 验收清单

- [x] 实时速率使用 3 秒窗口，包含 TTFT，超窗无样本时隐藏。
- [x] 停顿阈值 300ms，流结束后冻结。
- [x] reasoning、正文与工具参数计入输出估算；工具名不重复。
- [x] 官方 usage 增量校准输出 Token，并保留估算/实际偏差；空闲优先使用 `model.request.metrics` 精确 TPS。
- [x] 速度明确为客户端观测估算，不冒充 Provider 精确 TPS。
- [x] 空闲显示上次结算；无样本时回退现有产品轮次。
- [x] 390px 优先保留实时速率且无横向溢出。
- [x] UI 单测、构建、smoke、UX、视觉、类型检查、Lint、核心边界通过。
- [x] 独立验收 `passed=true`，evidence 非空。

## 4. 回滚策略

- 代码回退到本分支基线即可恢复 Phase 20/上下文摘要布局；无数据迁移、协议或存储变更。
- 视觉基线可用 `bash scripts/e2e-visual.sh --update` 重新生成。
- 实时追踪器全部为 UI 内存状态，删除新增模块与接线即可完全移除。

## 5. 2026-12-17 详情浮层长文本行优化

- 用户反馈：“请求模型”和“统计口径”换行过多。
- 规格：普通指标维持两列栅格且标签单行；这两条长文本行使用通栏布局，标签单行、值占满内容宽度。
- 验收：桌面与 390px 下两条长文本行值不超过 2 行，所有值无横向溢出，浮层不超出视口；UI 单测、构建、UX 与视觉回归通过。
- 进度：UI 67 文件 / 489 单测、生产构建、类型检查、Lint 0 error、smoke 500 轮 60fps、UX 桌面/390px 几何断言、视觉 80 张、桌面七项回归、打包成品验证与独立验收均已通过。
