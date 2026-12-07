# 思考过程流式展示与排版调研（2026-12-07）

## 用户反馈

当前版本的思考过程会“直接出来”，缺少逐步出现的缓冲感；希望思考过程也像正文一样流式展示，并用不同字体与正文区分。

## 当前 dcode 链路

- ZCode V4 投影已经为 reasoning 行输出增量：`reasoning_start` 打开行，`reasoning_delta` 输出 `row.delta(path="text", append=...)`，`reasoning_end` 关闭行。见 [`product-projection.ts`](../../workbench/.work/zcode/apps/zcode-cli/packages/bootstrap/src/zcode-protocol-v4/product-projection.ts#L3272-L3288)。
- dcode 的 [`rows.ts`](../../workbench/apps/dcode-ui/src/zcode/rows.ts#L91-L117) 已正确追加 `text` delta；协议与前端投影都没有把 reasoning 改成“完成后一次性下发”。
- 普通 `/ws` 使用 `web-remote-replayable` profile，flush 窗口为 150ms；同一窗口内相邻 delta 会合并，若 `reasoning_end` 的整行 `row.upserted` 同时到达，coalesce 会吞掉更早的 `row.delta`。见 [`core.ts`](../../workbench/.work/zcode/packages/shared/src/zcode-protocol-v4/core.ts#L35-L60)、[`coalesce.ts`](../../workbench/.work/zcode/packages/shared/src/zcode-protocol-v4/coalesce.ts#L89-L107)。因此短 reasoning 可能在第一次绘制时就是完整文本。
- 当前 [`App.tsx`](../../workbench/apps/dcode-ui/src/app/App.tsx#L1457-L1463) 用原生 `<details>` 渲染 reasoning，默认收起，正文是等宽 `<pre>`。组件没有读取 `row.state`，没有流式光标、自动展开、完成后收起或内部滚动。
- 因此“突然出现”有两个原因：**展示策略**让用户默认看不到增量；**传输帧合并**让短 reasoning 首次绘制即成整段。UI 只能平滑真实到达的帧，无法恢复已被 coalesce 丢弃的中间 delta；本轮不改协议或核心。

## 参考实现

### DSH

- [`ReasoningRow.tsx`](../../references/dsh/packages/client/ui-chat/src/client/chat/ReasoningRow.tsx#L35-L111) 使用独立 disclosure：运行态显示已完成段落首行摘要，展开后渲染完整 Markdown；空内容不占行。
- [`ReasoningRow.module.css`](../../references/dsh/packages/client/ui-chat/src/client/chat/ReasoningRow.module.css#L41-L77) 使用次级字号、紧凑行高和左侧缩进，不依赖等宽字体。
- [`ReasoningContent.tsx`](../../references/dsh/packages/client/ui-chat/src/client/chat/ReasoningContent.tsx#L14-L17) 通过 `MarkdownText variant="compact" streaming={running}` 复用流式 Markdown 渲染。
- DSH 的默认策略是折叠 + 流式摘要，优先保证工具与正文空间；它没有人为把每个 token 减速播放。

### ZCode

- [`reasoning.tsx`](../../references/zcode/packages/ui/src/components/ai-elements/reasoning.tsx#L61-L191) 管理 streaming、duration、用户交互和自动收起；用户操作后自动规则不再覆盖选择。
- [`ReasoningTrigger`](../../references/zcode/packages/ui/src/components/ai-elements/reasoning.tsx#L240-L421) 在折叠态显示最新一行流式摘要，并处理溢出遮罩和 reduced motion。
- [`ReasoningContent`](../../references/zcode/packages/ui/src/components/ai-elements/reasoning.tsx#L424-L480) 为了长 reasoning 的性能使用纯文本保留换行、限制高度并内部滚动，而不是每次 chunk 重跑 Markdown。
- V4 reasoning 行状态包括 `streaming / complete / interrupted`；当前 live projection 不写 `durationMs`，UI 不能依赖它显示准确耗时。见 [`rows.ts`](../../workbench/.work/zcode/packages/shared/src/zcode-protocol-v4/rows.ts#L190-L199)、[`product-projection.ts`](../../workbench/.work/zcode/apps/zcode-cli/packages/bootstrap/src/zcode-protocol-v4/product-projection.ts#L3453-L3479)。
- [`QueuedSummaryContent.tsx`](../../references/zcode/packages/ui/src/ToolCallBlocks/QueuedSummaryContent.tsx#L21-L126) 体现两条可复用原则：reduced motion 下直接显示最终输入；主线程卡顿后跳过过期队列，不补播旧状态。

## 设计决策

1. **传输不动，只改 UI 展示**：继续消费现有 reasoning `text` delta，不修改 ZCode 核心、协议或事件顺序。
2. **运行态自动展开**：reasoning 处于 `streaming` 时自动展开，正文在限高区域内跟随底部；完成后若用户未操作则自动收起，避免长期挤压工具和最终结论。
3. **轻量视觉缓冲**：新增纯前端 reveal 队列，把突发增量按帧平滑追加；积压较多时自动加速追上，避免动画落后于模型。结算后继续完成剩余 reveal 再自动收起，不突然 flush 整段。`prefers-reduced-motion: reduce` 时直接显示完整文本。
4. **区分排版**：reasoning 正文使用衬线字体 token、次级字号、柔和墨色与左侧导线；头部继续使用界面无衬线字体，保持工具过程的安静一致性。
5. **保留用户控制**：用户手动展开/收起后，自动展开/收起不再覆盖；折叠运行态仍显示最新一行预览。
6. **性能边界**：reasoning 使用纯文本 `pre-wrap`，不引入 Markdown 解析；限制高度、内部滚动、用户上滚后暂停自动跟随。

## 验收场景

- 真实 mock 模型分段发送 reasoning：页面在数据未完成前可见正文长度逐步增长，且运行态 `aria-expanded=true`。
- reasoning 字体与正文不同；运行态有光标，完成后光标消失。
- 用户未操作时完成后自动收起；手动展开后保持展开；手动收起运行态后不被自动规则强行打开。
- 已结算空 reasoning 不渲染空壳；streaming 空行显示 pending 占位；长 reasoning 内部滚动且不撑破窄屏。
- 工具调用折叠与最终结论可见性回归不变。
