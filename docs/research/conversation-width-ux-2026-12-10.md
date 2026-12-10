# 对话内容宽度与留白优化调研（2026-12-10）

> 计划：[plans/phase-18-conversation-width.md](../../plans/phase-18-conversation-width.md)
> Gate：[docs/phase-18-gate.md](../phase-18-gate.md)

## 1. 用户反馈

AI 对话输出在宽窗口中没有占满可用区域，右侧留下明显空白，尤其是正文、表格、代码块、工具过程与思考过程。希望优化展示 UI，同时保留现有项目的安静、克制、纸感设计语言。

## 2. 当前实现与根因

dcode 的对话区本身已经会随窗口伸缩，但内部存在三层独立宽度限制：

1. 根 token 最初是 `--content-max: 960px`，但 Phase 6 的后置 `:root` 规则又覆盖为 `880px`，见 [`styles.css`](../../workbench/apps/dcode-ui/src/styles.css#L5040-L5048)。因此实际生效的是 `880px` 内容列。
2. 助手正文 `.assistant-text` 与 `.markdown` 再次限制为 `72ch`，见 [`styles.css`](../../workbench/apps/dcode-ui/src/styles.css#L948-L958)。
3. 工具组、工具卡与子 Agent 卡限制为 `820px`，见 [`styles.css`](../../workbench/apps/dcode-ui/src/styles.css#L748-L755)、[`styles-tools.css`](../../workbench/apps/dcode-ui/src/styles-tools.css#L11-L18)；思考过程限制为 `76ch`，见 [`styles-reasoning.css`](../../workbench/apps/dcode-ui/src/styles-reasoning.css#L1-L6)。

这些限制在 1280px 视觉夹具中已经可见：内容列居中后，助手文本与工具卡仍只占内容列的一部分，形成“窗口内有内容列、内容列内又有窄列”的双重留白。窗口越宽，右侧空白越明显。新增 UX 断言在旧实现上实测：1280px 内容列 `880px`，助手正文仅 `543.375px`，直接证明第二层 `72ch` 限制是主要触发点。

输入区、状态栏、审批、计划和上下文面板已经共用 `--content-max`，因此它们与对话内容列是对齐的；问题不在外壳网格或滚动所有权，而在内容列 token 与子组件的第二层宽度上限。

### 底部空白的边界

短会话中，`.conversation` 作为 `flex:1` 滚动区会占满剩余视口，而消息从顶部开始排列；当 `scrollHeight === clientHeight` 时，自动贴底没有可滚动余量，最后一条消息与输入区之间会出现未占用高度。这是聊天界面的正常顶部对齐行为，不是横向宽度根因。本轮不改为底对齐，也不让外壳承担滚动；长会话的默认贴底、上滚暂停与“回到底部”继续由现有逻辑负责。

## 3. 设计参考

### DSH

DSH 当前使用 `--dsh-chat-content-width`，默认值为 `clamp(680px, calc(column * 0.64), 880px)`，并提供会话宽度拖拽控件，见 [`ConversationRoot.module.css`](../../references/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationRoot.module.css#L501-L506) 与 [`ConversationWidthControls.tsx`](../../references/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationWidthControls.tsx#L163-L187)。

这说明“限制阅读宽度”是合理的设计选项，但应随窗口变化并允许用户调整。dcode 当前没有宽度控件，固定窄列会让宽屏用户无法获得更多信息密度。

### dcode 既有约束

- Phase 3 确立了暖白纸面、墨色文字、黛青点缀与 4px 间距体系。
- Phase 16 已锁定 `html/body/#root/.app` 滚动，长会话只在 `.conversation` 内滚动；本轮不改变滚动所有权。
- 用户气泡保持右对齐与 `72%` 上限，避免把用户输入也拉成整行。
- 产品实现只修改 `workbench/apps/dcode-ui` 与测试/文档，不修改 ZCode 核心、协议或 `references/`。

## 4. 方案比较

| 方案 | 结论 |
| --- | --- |
| 保留 `960px + 72ch/820px/76ch` | 拒绝：宽屏留白问题不变 |
| 完全移除所有上限 | 拒绝：超宽屏会出现过长行，缺少稳定外边界 |
| 内容列扩大到 `1440px`，子组件使用 `100%` 同列宽 | **采用**：宽屏充分利用空间，超宽屏仍有上限，窄屏保持 24px 边距 |
| 移植 DSH 的宽度拖拽控件 | 暂缓：需要新增偏好、持久化、键盘与视觉测试，超出本次修复范围 |

## 5. 设计决策

1. 将 `--content-max` 从 `960px` 调整为 `1440px`。它继续驱动对话、输入区、状态栏、审批、计划与上下文面板，保证左右边缘一致。
2. 助手正文、Markdown、代码块、表格、工具组、工具卡、子 Agent 卡与思考过程使用内容列的完整宽度，不再叠加 `72ch/820px/76ch` 上限。
3. 保留 `.conversation` 的 `24px` 最小边距、内部滚动与 `overscroll-behavior:contain`。
4. 保留用户气泡 `72%` 上限与右对齐，不改变输入语义。
5. 不新增依赖、不改 React 状态或协议，只调整展示层 CSS 与验收脚本。
6. Phase 18 当时产品版本保持 `0.13.0`；这是一个修复阶段，后续 `v0.14.0` 发布包含本修复。

## 6. 验证计划

- UX E2E 在 1280px 与 1600px 真实会话中测量：助手正文、Markdown、思考过程宽度应等于对话内容列宽度（误差 ≤1px）；输入区左右边缘与内容列对齐（误差 ≤1px）。
- 静态夹具验证代码块、表格、工具组与工具卡占满内容列；768px 与 1600px 均无横向溢出。
- 视觉基线覆盖明暗主题与 1280/768 两个视口；有意变化后先 `--update`，人工检查变更图，再普通运行通过。
- 回归 `pnpm --filter @dcode/ui test`、`bash scripts/e2e-smoke.sh`、`bash scripts/e2e-ux.sh`、`bash scripts/e2e-visual.sh`。
- 核心边界检查确认没有修改 ZCode 核心或 references。
