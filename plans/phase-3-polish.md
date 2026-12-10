# Phase 3：UI/UX 打磨 — 执行计划

> 状态：**✅ 完成（2026-12-02，Gate G3 通过，tag `phase-3-done`）**
> 分支：`phase/3-polish`（已合并 `main`；每个增量独立提交）
> 目标：在不改 ZCode Agent 核心的前提下，把 dcode 的**信息呈现、交互手感、长会话性能**打磨到可日用、耐看的水平。
> 设计基调：**安静、克制、纸感、精细**——暖白纸面 + 墨色文字 + 黛青点缀，靠层级、留白与动效体现高级感，而不是靠高饱和色和大阴影。
> Gate G3：视觉/交互验收通过（light/dark、桌面/窄屏），长会话可用，关键路径有可重复验证，核心零修改。

## 0. 现状审计（2026-12-02）

### 已经具备

| 能力 | 现状 |
| --- | --- |
| 明暗主题 | ✅ `data-theme` + `localStorage("dcode-theme")` |
| 快捷键（部分） | ✅ `Ctrl+N` 新建会话 |
| Diff | ✅ 统一 diff、行号符号、增删统计、截断提示 |
| 轨迹搜索 | ✅ 关键字过滤 row |
| 计划/上下文面板 | ✅ 基础布局与实时数据 |
| 会话管理 | ✅ 搜索、重命名、归档、恢复 |

### 主要差距（Phase 3 要解决）

| 差距 | 影响 | 对应工作项 |
| --- | --- | --- |
| 助手消息按纯文本渲染，Markdown 不生效 | 标题、列表、代码块、表格全部退化为文本，信息密度低 | P3-2.x / P3-3.x |
| 消息操作按钮是占位（复制/赞/踩/分叉无行为） | 看起来可用、实际不可用，损伤信任 | P3-2.2 |
| 所有 row 平铺，缺少轮次分组与折叠 | 长对话难扫读，工具噪音大 | P3-4.x |
| 无长列表窗口化/大输出折叠 | 长会话滚动与流式渲染有卡顿风险 | P3-5.1 |
| Diff 只有统一视图 | 大改动对比效率低 | P3-6.x |
| 审批无键盘操作、无风险说明 | 高频操作手感差，有误触风险 | P3-7.1 |
| 布局状态不记忆 | 每次刷新侧栏/面板回到默认 | P3-9.2 |
| 无命令面板/快捷键帮助 | 功能发现性差 | P3-9.1 |
| 无视觉基线 | 改动容易悄悄回归 | P3-10.1 |

### 设计参考

- **DSH 自身**（`references/dsh`）：代码块 banner + sticky 工具条、克制的字号阶梯、消息区留白。
- **Vercel Geist Typography**：字号/行高/字重成组使用；14 为正文主字号，13 为紧凑辅助，标签与正文分层。
- **shadcn/ui Theming**：用语义 CSS 变量承载主题，组件不直接写颜色值。
- **Linear / Raycast 的交互原则**（借理念，不复制资产）：低噪音 chrome、单一强调色、命令面板优先、键盘可达。

> 复用边界：只参考视觉与交互原则；不复制上游代码/样式资产。若后续直接复用 DSH MIT 代码，需在文件头保留声明并记录来源。

## 1. 设计语言（可执行规则）

### 1.1 色板

| 语义 | Light | Dark | 用途 |
| --- | --- | --- | --- |
| `--bg` | `#f6f5f2` | `#141517` | 页面底色（暖纸/墨夜） |
| `--panel` | `#efeeea` | `#191a1d` | 侧栏、次级面 |
| `--surface` | `#fbfaf8` | `#1f2024` | 卡片、输入区 |
| `--border` | `#e3e1db` | `#2c2e33` | 发丝线边框 |
| `--text` | `#1d1f22` | `#e9e7e2` | 主文字 |
| `--muted` | `#6c7076` | `#9ba0a8` | 次要文字 |
| `--accent` | `#2f5b57` | `#8ab8ae` | 黛青：焦点、进度、链接 |
| `--accent-soft` | `#e6eeec` | `#20302d` | 选中/用户气泡底色 |
| `--success` | `#1f7a55` | `#67c393` | 成功 |
| `--danger` | `#b4403a` | `#f08a82` | 错误/危险 |
| `--warning` | `#8a641f` | `#d8b26a` | 审批/警告 |

规则：

1. 颜色只通过语义变量使用；新组件不得写死 hex（diff/高亮等专用色板除外，需集中在 token 区）。
2. 正文对比度 ≥ 4.5:1，大字号/图形 ≥ 3:1。
3. 强调色只用于“当前状态/可操作点”，一屏不超过 2 处强强调。

### 1.2 字体与排版

| Token | 值 | 用途 |
| --- | --- | --- |
| `--text-xs` | 11px / 1.45 | 元信息、状态栏 |
| `--text-sm` | 12px / 1.5 | 标签、按钮、辅助 |
| `--text-base` | 14px / 1.6 | 正文、消息 |
| `--text-md` | 16px / 1.5 | 小节标题 |
| `--text-lg` | 20px / 1.35 | 页面标题 |
| `--text-xl` | 26px / 1.2 | 空态/品牌展示 |

- Phase 3 原始规格为正文最大宽度 72ch；**Phase 18 已将其取代为 `1440px` 内容列 + 子组件 `100%` 同列宽**，见 [phase-18-conversation-width.md](phase-18-conversation-width.md)。代码/数据仍用 `--mono`；数字统计启用 `tabular-nums`。
- 中文标题字重 600，正文 400；不使用全大写英文长标签。

### 1.3 间距、圆角、阴影、动效

- 间距：4px 基准（4/8/12/16/24/32/48）。
- 圆角：`--radius-sm 6px`、`--radius 10px`、`--radius-lg 14px`、`--radius-full 999px`。
- 阴影：仅浮层使用，两层（1px 接触阴影 + 12–24px 环境阴影），暗色主题降低不透明度。
- 动效：`--motion-fast 120ms`、`--motion 180ms`、`--ease cubic-bezier(0.2, 0, 0, 1)`；只动 `opacity/transform/color`；`prefers-reduced-motion: reduce` 时关闭位移与长动画。
- 焦点：`:focus-visible` 统一 2px 强调色 ring + 2px offset，键盘可见、鼠标不打扰。

## 2. 工作项总表

状态图例：⬜ 未开始 / 🟡 进行中 / ✅ 完成。每项完成必须同时具备：代码、验证证据、文档/状态更新、独立提交。

| 编号 | 范围 | 验收标准 | 验证方式 | 预估 |
| --- | --- | --- | --- | --- |
| P3-1.1 ✅ | 设计 token + 全局原语 | token 分层（颜色/字号/间距/圆角/动效）；focus/selection/scrollbar/reduced-motion 生效；明暗一致 | 构建 + e2e 冒烟 + light/dark 截图 | 小 |
| P3-1.2 ✅ | 应用外壳统一 | 侧栏/topbar/statusbar/composer 间距、边框、层级统一；无“拼装感” | 截图对比 + 响应式检查 | 小 |
| P3-2.1 ✅ | Markdown 安全解析 | 支持标题/段落/列表/引用/表格/链接/行内代码；HTML 不执行；危险链接被拒 | 单测（含恶意输入）+ 构建 | 中 |
| P3-2.2 ✅ | 消息排版与操作 | Markdown 生效、流式不闪断；复制可用；未实现操作不伪装成按钮 | 单测 + e2e + 手工复制 | 中 |
| P3-3.1 ✅ | 代码块 | 语言标签、复制、超长折叠；等宽对齐 | 单测 + 截图 | 中 |
| P3-3.2 ✅ | 语法高亮 | 常见语言高亮；未知语言降级纯文本；按需加载不拖首屏 | 单测 + 构建体积记录 + 截图 | 中 |
| P3-4.1 ✅ | 轮次分组/折叠 | 一轮内消息成组；工具噪音可折叠；折叠状态可读 | 单测（分组函数）+ 截图 | 中 |
| P3-4.2 ✅ | 工具卡密度 | 状态/耗时/摘要一行可读；展开看详情；错误态突出 | 截图 + 手工检查 | 小 |
| P3-5.1 ✅ | 长内容性能 | 大输出默认折叠；长会话滚动流畅；窗口化不破坏搜索/锚点 | 纯函数单测 + 500 行基准 + 性能记录 | 中 |
| P3-6.1 ✅ | Diff 视图切换 | 统一/并排切换；文件头可跳转；大文件不冻结 | 单测（并排配对）+ 截图 | 中 |
| P3-6.2 ✅ | 大 diff 保护 | 超过阈值默认折叠/延迟渲染；显示截断原因 | 单测 + 手工大 diff | 小 |
| P3-7.1 ✅ | 审批体验 | 风险说明；`A` 允许一次 / `D` 拒绝 / `Shift+A` 总是；焦点默认在安全项 | 单测（快捷键映射）+ e2e | 中 |
| P3-8.1 ✅ | 计划/上下文面板 | 统一卡片语言；空态/加载态/错误态完整；实时更新不跳动 | 截图 + 手工 | 小 |
| P3-9.1 ✅ | 命令面板/快捷键 | `Ctrl+K` 命令面板；会话切换/搜索/主题/新建可达；`?` 帮助 | e2e 键盘路径 + 截图 | 中 |
| P3-9.2 ✅ | 布局记忆/响应式 | 侧栏折叠、当前视图、面板状态记忆；≤900px 可用 | e2e 刷新恢复 + 窄屏截图 | 中 |
| P3-10.1 ✅ | 视觉基线 | light/dark × 1280/768 截图基线 + 差异报告 | `scripts/e2e-visual.mjs` | 中 |
| P3-10.2 | G3 验收 | 全量回归、性能记录、文档同步、tag | 单测 + e2e + verify-references | 小 |

> 顺序按“先地基、再内容、后交互、最后基线”。P3-1.x 完成前不改组件结构；P3-10.x 之前不冻结截图。

### 2.1 进度记录

| 增量 | 状态 | 证据 | 备注 |
| --- | --- | --- | --- |
| P3-1.1 设计 token | ✅ 2026-12-02 | `artifacts/e2e/chat-light.png`、`chat-dark.png`；`artifacts/real-model/p3-1-1-design-tokens.txt` | 51 单测、构建、冒烟 EXIT 0；AA 对比度全部通过；JS gzip 188KB |
| P3-1.2 应用外壳 | ✅ 2026-12-02 | `artifacts/e2e/chat-narrow.png`；`artifacts/real-model/p3-1-2-shell.txt` | 960px 内容列；主题切换无闪白；820px 无横向滚动；E2E 独立数据目录 |
| P3-2.1 Markdown 解析 | ✅ 2026-12-02 | `artifacts/real-model/p3-2-1-markdown-parser.txt` | 12 文件 / 67 单测（markdown 16）；HTML/危险链接拒绝；未接入 UI |
| P3-2.2 消息呈现 | ✅ 2026-12-02 | `artifacts/e2e/chat-light.png`；`artifacts/real-model/p3-2-2-message-rendering.txt` | 13 文件 / 71 单测；E2E 断言 Markdown 与复制；移除假按钮 |
| P3-3.1 代码块 | ✅ 2026-12-02 | `artifacts/e2e/codeblock-collapsed.png`；`artifacts/real-model/p3-3-1-code-block.txt` | 15 文件 / 82 单测；E2E 断言语言/复制/折叠/展开；修复代码块宽度收缩 |
| P3-3.2 语法高亮 | ✅ 2026-12-02 | `artifacts/e2e/codeblock-collapsed.png`；`artifacts/real-model/p3-3-2-syntax-highlighting.txt` | 16 文件 / 96 单测；零依赖 tokenizer；JS gzip +3KB；86KB/2000 行约 8–13ms |
| P3-4.1 轮次分组 | ✅ 2026-12-02 | `artifacts/e2e/tool-group-*.png`、`turn-collapsed.png`；`artifacts/real-model/p3-4-1-turn-grouping.txt` | 17 文件 / 103 单测；E2E 真实 Read 工具行；刷新后历史工具组默认折叠 |
| P3-4.2 工具卡密度 | ✅ 2026-12-02 | `artifacts/e2e/tool-group-expanded.png`、`tool-card-expanded.png`；`artifacts/real-model/p3-4-2-tool-density.txt` | 18 文件 / 118 单测；一行摘要 + 中文状态 + 耗时；默认折叠，错误展开 |
| P3-5.1 长内容性能 | ✅ 2026-12-02 | `artifacts/perf/long-session.json`、`long-session-fold.png`；`artifacts/real-model/p3-5-1-performance.txt` | 20 文件 / 127 单测；500 轮：280ms / 19,919 节点 / 58.7fps；50 条长消息折叠 |
| P3-6.1 Diff 视图 | ✅ 2026-12-02 | `artifacts/e2e/diff-split.png`、`diff-unified.png`；`artifacts/real-model/p3-6-1-diff-view.txt` | 21 文件 / 136 单测；并排配对 6 测；真实 Write 审批；`?diff=1` 切换验证 |
| P3-6.2 大 diff 保护 | ✅ 2026-12-02 | `artifacts/e2e/diff-large-expanded.png`；`artifacts/real-model/p3-6-2-large-diff.txt` | 21 文件 / 141 单测；>1500 行默认 600；E2E 展开/收起 |
| P3-7.1 审批体验 | ✅ 2026-12-02 | `artifacts/e2e/approval.png`；`artifacts/real-model/p3-7-1-approval.txt` | 22 文件 / 149 单测；风险说明；A/Shift+A/D；默认焦点；E2E 键盘允许一次 |
| P3-8.1 计划/上下文面板 | ✅ 2026-12-02 | `artifacts/e2e/panels-light.png`、`panels-dark.png`；`artifacts/real-model/p3-8-1-panels.txt` | 23 文件 / 153 单测；flex 主布局修复；空态一行；进度条/组成明暗截图 |
| P3-9.1 命令面板/快捷键 | ✅ 2026-12-02 | `artifacts/e2e/palette.png`、`shortcuts.png`；`artifacts/real-model/p3-9-1-navigation.txt` | 25 文件 / 160 单测；Ctrl+K/过滤/执行/? 帮助/Esc；输入框不劫持 |
| P3-9.2 布局记忆/响应式 | ✅ 2026-12-02 | `artifacts/e2e/chat-narrow-drawer.png`；`artifacts/real-model/p3-9-2-layout.txt` | 26 文件 / 165 单测；layout 5 测；刷新恢复侧栏/视图/面板；抽屉/状态栏精简 |
| P3-10.1 视觉基线 | ✅ 2026-12-02 | `docs/visual-baseline.json`、`docs/visual-baseline.md`；`artifacts/visual/baseline/`（gitignored） | 24 张（6 目标 × 明暗 × 1280/768）；连续两次零差异 |
| P3-10.2 G3 收口 | ✅ 2026-12-02 | `docs/status-report.md` 9.2–9.4；tag `phase-3-done` | 165 单测 / 构建 / e2e EXIT 0 / 视觉 24 零差异 / 参考校验通过 |

## 3. 详细步骤

### P3-1.1 设计 token 与全局原语 ✅

- **动作**：在 `styles.css` 顶部建立 token 层（保留现有变量名做别名，避免大面积改组件）；补 `:focus-visible`、`::selection`、滚动条、`prefers-reduced-motion`、`tabular-nums`。
- **产出**：token 区 + 全局原语；不改布局结构。
- **验证**：`pnpm --filter @dcode/ui build`；`bash scripts/e2e-smoke.sh`；light/dark 截图各一张。
- **证据**：`artifacts/e2e/chat-light.png`、`chat-dark.png`；`artifacts/real-model/p3-1-1-design-tokens.txt`。
- **结果**：51 单测通过；构建通过（CSS gzip 5.6KB / JS gzip 188KB）；冒烟 EXIT 0；明暗对比度全部 AA。
- **回滚**：单文件 CSS 改动，可整体 revert。
- **提交**：`feat(ui): establish phase 3 design tokens`。

### P3-1.2 应用外壳统一 ✅

- **动作**：统一 sidebar/topbar/statusbar/composer 的高度节奏、内边距、分隔线、hover/active 态；侧栏分组标题与操作对齐；状态栏数字等宽；
- **附加修复**：
  - 主题切换使用 `useLayoutEffect` + `theme-switching` 单帧禁用过渡，消除暗色首帧白块/文字消失；
  - 窄屏网格由 `0 1fr` 改为 `1fr`（sidebar 隐藏后 main 落入 0px 第一列）；
  - 空态改为 flex 纵向居中（原 grid 行拉伸导致标题/说明相距过远）。
- **验证**：桌面 1280×800、窄屏 820×900 截图；`scrollWidth` 断言无横向滚动；`artifacts/e2e/chat-{light,dark,narrow}.png`。
- **结果**：main 820px / composer 788px；51 单测、构建、冒烟 EXIT 0。
- **提交**：`feat(ui): refine app chrome and theme switching`。

### P3-2.1 Markdown 安全解析 ✅

- **动作**：新增 `src/markdown/`，实现“解析 → 安全 React 节点”的纯函数层；先支持标题、段落、强调、行内代码、围栏代码、有序/无序列表、引用、分割线、链接、表格；原始 HTML 一律按文本处理；链接仅允许 `http/https/mailto`。
- **验证**：单测覆盖正常语法、嵌套列表、未闭合围栏（流式）、`<script>`/`javascript:`/`data:` 注入、超长行。
- **结果**：12 文件 / 67 单测（markdown 16）；真实样例解析正确；未接入 UI，无运行时风险。
- **证据**：`artifacts/real-model/p3-2-1-markdown-parser.txt`。
- **提交**：`feat(ui): add safe markdown parser`。

### P3-2.2 消息排版与操作 ✅

- **动作**：助手消息接入 Markdown；流式期间未闭合结构降级为纯文本/安全节点；用户消息保留纯文本；复制按钮真正写入剪贴板并给出 1.5s 反馈；删除未实现的赞/踩/分叉按钮（宁缺毋滥）。
- **验证**：单测（渲染安全/结构）+ e2e 发送含 Markdown 的消息并断言标题/列表/代码块；点击复制断言“已复制”；明暗截图。
- **结果**：13 文件 / 71 单测；E2E Markdown/复制通过；构建 gzip 192.6KB；动作行不再与正文同行。
- **证据**：`artifacts/e2e/chat-light.png`、`chat-dark.png`；`artifacts/real-model/p3-2-2-message-rendering.txt`。
- **提交**：`feat(ui): render markdown messages with copy action`。

### P3-3.1 代码块 ✅

- **动作**：围栏代码块渲染为带 banner 的卡片：语言标签、行数、复制、超长（>40 行或 >8KB）折叠；保留原始缩进与横向滚动；流式未闭合时禁用复制、不折叠。
- **附加修复**：助手消息 flex 子项撑满内容列，避免代码块/表格按最短行收缩到 ~190px。
- **验证**：codeMeta 纯函数 6 测 + CodeBlock 渲染 5 测；e2e 验证 banner/语言/复制/折叠/展开/再收起；元素级截图。
- **结果**：15 文件 / 82 单测；构建 gzip 193.4KB；E2E EXIT 0。
- **证据**：`artifacts/e2e/codeblock-collapsed.png`；`artifacts/real-model/p3-3-1-code-block.txt`。
- **提交**：`feat(ui): add code block banner and collapse`。

### P3-3.2 语法高亮 ✅

- **动作**：先做轻量 tokenizer（TS/JS/JSON/CSS/HTML/Bash/Python），未知语言降级；若质量/维护成本不可接受，再评估按需引入 shiki/highlight.js 并记录 ADR/经验。
- **方案**：零依赖 tokenizer 输出 `{kind,text}`，React 渲染 span；不生成 HTML。明暗各一套低饱和色板。
- **验证**：单测（token 不丢字符、转义正确、未闭合字符串/注释、Unicode、未知语言）+ 构建体积前后对比 + 截图。
- **结果**：16 文件 / 96 单测；JS gzip 196.36KB（+2.98KB）；86,669 字符 / 2000 行约 8–13ms；语法色明暗对比度均 ≥4.5。
- **限制**：正则字面量/JSX 语义/模板 `${}` 内部不细分；展开超大代码块会产生大量 span，留给 P3-5.1。
- **证据**：`artifacts/e2e/codeblock-collapsed.png`；`artifacts/real-model/p3-3-2-syntax-highlighting.txt`。
- **提交**：`feat(ui): add lightweight syntax highlighting`。

### P3-4.1 轮次分组/折叠 ✅

- **动作**：以 `turnHeader` 为界把 row 分组；工具调用默认收纳为“本轮 N 个工具调用”；提供“展开全部/收起全部”；当前运行轮次自动展开。
- **实现**：`splitTurns` / `groupTurnBody` / `summarizeToolRun` 纯函数；`TurnBlock` + `ToolGroup` 组件；历史轮工具组刷新后默认折叠，运行轮结束后保持展开。
- **验证**：turns 7 个单测；E2E 用 `tool_call_success → success` + 真实 `Read` 产生 toolCall 行；断言当前轮展开、刷新后折叠、展开/收起、轮次折叠、全局展开/收起。
- **结果**：17 文件 / 103 单测；E2E EXIT 0；截图 3 张（工具组折叠/展开、轮次折叠）。
- **证据**：`artifacts/e2e/tool-group-*.png`、`turn-collapsed.png`；`artifacts/real-model/p3-4-1-turn-grouping.txt`。
- **提交**：`feat(ui): group timeline by turn and collapse tools`。

### P3-4.2 工具卡密度 ✅

- **动作**：默认一行展示图标、工具名、摘要、状态、耗时；点击展开参数/结果；错误默认展开；长结果折叠。
- **实现**：`toolDisplay.ts`（摘要启发式、参数 pretty、结果 `{text}` 解包、中文状态、耗时）；`ToolCard` 默认折叠、错误展开。
- **验证**：toolDisplay 15 个单测；E2E 断言一行摘要含 Read/成功/README.md、默认无 body、展开结果含 README 内容；截图两张。
- **结果**：18 文件 / 118 单测；gzip 197.65KB；真实 Read 工具卡一行 `Read README.md 成功 56ms`。
- **证据**：`artifacts/e2e/tool-group-expanded.png`、`tool-card-expanded.png`；`artifacts/real-model/p3-4-2-tool-density.txt`。
- **提交**：`feat(ui): tighten tool card density`。

### P3-5.1 长内容性能 ✅

- **动作**：大输出默认折叠（按字符/行阈值）；消息容器启用 `content-visibility: auto` + `contain-intrinsic-size`；如仍不足再引入窗口化，且保证搜索基于全量 rows。
- **实现**：`messageFoldMeta`（>12k 字符或 >200 行；预览 40 行/4k 字符）；轮次 `content-visibility: auto`；`?perf=500` 动态夹具；E2E 采集加载/DOM/折叠/FPS。
- **结果**：20 文件 / 127 单测；500 轮 load 280ms、DOM 19,919、FPS 58.7、50 条长消息折叠；未引入虚拟滚动（收益不足，记录决策）。
- **证据**：`artifacts/perf/long-session.json`、`long-session.png`、`long-session-fold.png`；`artifacts/real-model/p3-5-1-performance.txt`。
- **提交**：`feat(ui): fold long messages and optimize long sessions`。

### P3-6.1 Diff 视图切换 ✅

- **动作**：统一/并排切换；并排按 hunk 配对 add/del 行；文件头显示路径与统计；多文件时提供文件导航。
- **实现**：`buildSideBySide` 纯函数（replace/纯增/纯删/不等长）；`DiffView` 模式切换；`?diff=1` 夹具用于 UI 验证。
- **验证**：并排配对 6 测 + DiffView 3 测；E2E 真实 `Write` 审批 + `?diff=1` 统一/并排切换截图。
- **结果**：21 文件 / 136 单测；gzip 199.2KB；diffFixture chunk 0.33KB。
- **限制**：当前 tool display 只携带单文件，多文件导航暂不适用；Write 工具输出无 file_diff，UI 用夹具验证。
- **证据**：`artifacts/e2e/diff-split.png`、`diff-unified.png`；`artifacts/real-model/p3-6-1-diff-view.txt`。
- **提交**：`feat(ui): add side-by-side diff view`。

### P3-6.2 大 diff 保护 ✅

- **动作**：超过阈值（>1500 行或 >200KB）默认只渲染前 600 行并显示“展开全部”；展开需显式操作；截断原因可见。
- **实现**：`diffGuard` 纯函数；统一/并排共用 `visibleLines`；底部 guard 条与展开/收起。
- **验证**：diffGuard 4 测 + DiffView 大 diff 1 测；E2E `?diff=large` 断言默认 600、展开出现 value1599、收起回 600。
- **结果**：21 文件 / 141 单测；E2E EXIT 0；截图 `diff-large-expanded.png`。
- **过程中修复**：统一视图最初漏用 `visibleLines`，测试按 DOM 行数抓到并修正。
- **证据**：`artifacts/e2e/diff-large-expanded.png`；`artifacts/real-model/p3-6-2-large-diff.txt`。
- **提交**：`feat(ui): guard large diffs`。

### P3-7.1 审批体验 ✅

- **动作**：审批卡显示工具名、风险级别、影响范围；快捷键 `A` 允许一次、`D` 拒绝、`Shift+A` 总是；默认焦点在安全项；输入框聚焦时不劫持按键。
- **实现**：`approvalRisk`（file_diff/shell/写入/只读分级）+ `approvalShortcut`（忽略输入框/修饰键/repeat）；默认焦点高风险拒绝、其余允许一次；`pendingApproval` 状态显示“待审批”。
- **验证**：approvals 8 测；E2E 真实 Write 审批断言风险文案/Shift+A 提示/默认焦点，按 `A` 后审批消失并完成；截图 approval.png。
- **结果**：22 文件 / 149 单测；gzip 198.8KB；面板对齐 960px 内容列。
- **限制**：Shift+A 与 D 仅单测（避免持久授权）；风险为启发式。
- **证据**：`artifacts/e2e/approval.png`；`artifacts/real-model/p3-7-1-approval.txt`。
- **提交**：`feat(ui): improve approval safety and keyboard flow`。

### P3-8.1 计划/上下文面板 ✅

- **动作**：统一面板卡片语言（标题/关闭/空态）；计划状态用克制的点/线表达；上下文数字等宽；加载/错误/空态完整。
- **实现**：抽出 `PlanPanel` / `ContextPanel`；计划进度条 + 状态点；上下文空态一行、数据态分段；`.main` 改 flex column 修复条件面板被拉伸。
- **验证**：4 个面板渲染测试；E2E 真实空上下文 + `?panels=1` 合成数据明暗截图；其他路径回归通过。
- **结果**：23 文件 / 153 单测；空上下文从约 400px 缩为一行；gzip 199.4KB。
- **证据**：`artifacts/e2e/panels-light.png`、`panels-dark.png`；`artifacts/real-model/p3-8-1-panels.txt`。
- **提交**：`feat(ui): polish plan and context panels`。

### P3-9.1 命令面板/快捷键 ✅

- **动作**：`Ctrl+K` 命令面板（新建会话、切换会话、搜索、切主题、打开能力/设置、帮助）；`?` 打开快捷键帮助；`Esc` 关闭浮层；输入框内不劫持字符键。
- **实现**：`filterCommands` 多词过滤；命令面板 ↑↓/Enter/Esc/点击；最近 8 个会话命令；`ShortcutHelp` 静态快捷键表；Ctrl+K/Ctrl+N 组合键保留；modal 打开时审批快捷键禁用。
- **验证**：过滤 5 测 + 面板/帮助渲染 2 测；E2E 完整键盘路径（打开→过滤→执行设置→回对话→帮助→Esc→面板 Esc）与截图。
- **结果**：25 文件 / 160 单测；gzip 201.1KB；命令面板/帮助明暗样式可用。
- **限制**：子串过滤无模糊评分；会话只取最近 8 个；无自定义命令注入。
- **证据**：`artifacts/e2e/palette.png`、`shortcuts.png`；`artifacts/real-model/p3-9-1-navigation.txt`。
- **提交**：`feat(ui): add command palette and shortcuts help`。

### P3-9.2 布局记忆/响应式 ✅

- **动作**：持久化侧栏折叠、当前视图、上下文面板；窄屏（≤900px）侧栏改抽屉、composer 全宽、状态栏精简。
- **实现**：`loadLayout/saveLayout`（localStorage，非法值回退）；`mobileSidebarOpen` + fixed 抽屉 + backdrop；≤640 收窄顶栏。
- **验证**：layout 5 测；E2E 820px 抽屉打开/backdrop 关闭/无横向滚动；桌面收起侧栏→轨迹→上下文→reload 全部恢复；再复位。
- **结果**：26 文件 / 165 单测；gzip 201.6KB；抽屉截图已等动画稳定。
- **限制**：仅 localStorage；轮次/工具组折叠状态不持久化；无触控手势。
- **证据**：`artifacts/e2e/chat-narrow-drawer.png`；`artifacts/real-model/p3-9-2-layout.txt`。
- **提交**：`feat(ui): persist layout and add mobile drawer`。

### P3-10.1 视觉基线 ✅

- **动作**：新增 `scripts/e2e-visual.mjs`：复用隔离 Server + 静态夹具，截取 light/dark × 1280/768 的对话、面板、Diff、大 diff、命令面板；支持 `--update` 更新基线、默认哈希对比。
- **实现**：`?visual=1` 确定性对话夹具；截图前关闭动画/过渡/caret、等待字体；SHA-256 写入 `docs/visual-baseline.json`；图片在 gitignored `artifacts/visual/`。
- **验证**：`--update` 生成 24 张；连续两次默认对比均 24 张零差异（EXIT 0）。
- **结果**：主包 gzip 201.6KB；visualFixture 独立 0.65KB chunk；基线清单入库。
- **限制**：哈希与机器/字体相关，跨环境需重生成；未做像素 diff 图。
- **证据**：`docs/visual-baseline.json`、`docs/visual-baseline.md`；`artifacts/real-model/p3-10-1-visual.txt`。
- **提交**：`test(visual): add phase 3 screenshot baseline`。

### P3-10.2 G3 验收 ✅

- **动作**：全量单测、构建、e2e 冒烟、视觉基线、参考源码校验；更新状态报告/经验/运行手册/README/AGENTS；合并 `main` 并打 tag。
- **结果**：26 文件 / 165 单测；构建成功（JS gzip 201.6KB / CSS gzip 8.3KB）；`e2e-smoke.sh` EXIT 0（500 轮 275ms / 19,919 节点 / 60fps）；`e2e-visual.sh` 24 张零差异；`verify-references.sh` 通过。
- **文档**：`docs/status-report.md` 第 9 节、本计划 Gate 清单、`progress/status.md`、`plans/roadmap.md`、README/AGENTS/runbook 同步。
- **提交**：`docs(p3): close phase 3 gate` + tag `phase-3-done`；`phase/3-polish` 已合并 `main`。

## 4. 验证策略

| 层级 | 手段 | 适用 |
| --- | --- | --- |
| 单元 | Vitest 纯函数测试 | 解析、分组、配对、阈值、快捷键映射 |
| 组件 | 暂不引入 DOM 测试库；用纯函数 + e2e 断言替代 | 渲染决策 |
| 集成 | `scripts/e2e-smoke.sh`（mock LLM + 隔离 Server + Edge） | 发送、流式、能力页、设置、上下文 |
| 视觉 | `scripts/e2e-visual.mjs` 截图基线 + 人工复核 | light/dark × 桌面/窄屏 |
| 性能 | 合成 500 轮基准 + Performance 计时 | 首屏、滚动、大 diff |
| 手工 | 真实 DeepSeek 会话 | Markdown、代码块、审批、长会话 |

每项完成的最低门槛：

1. `pnpm --filter @dcode/ui test` 全绿；
2. `pnpm --filter @dcode/ui build` 成功；
3. 相关 e2e/截图证据（写入 `artifacts/`，gitignored）；
4. `progress/status.md` 更新；
5. 独立提交（代码与文档可分开）。

性能预算（目标值，允许首轮放宽后记录）：

- 500 轮合成会话首屏可交互 < 2.5s（本地 Edge）；
- 滚动平均帧率 ≥ 45fps，无 >200ms 长任务；
- 单条消息 DOM 节点 < 400；折叠后 < 120；
- 首屏 JS gzip < 350KB（引入高亮库后复核）。

## 5. Gate G3 检查清单

- [x] 助手消息 Markdown 正确渲染；代码块有语言标签与复制；未知语言可读。
- [x] 恶意 HTML/链接不执行、不可点击为危险协议。
- [x] 长会话（500 轮基准）可滚动、可搜索、无明显卡顿。
- [x] 每轮消息可折叠；工具噪音默认收纳；错误态默认可见。
- [x] Diff 统一/并排可切换；大 diff 有保护。
- [x] 审批可全键盘完成，风险说明清晰，输入框内不劫持按键。
- [x] 主题、侧栏、面板状态刷新后保留；≤900px 可用。
- [x] `Ctrl+K` 命令面板与 `?` 帮助可用。
- [x] 视觉基线连续两次零差异；light/dark 对比度检查通过。
- [x] 单测/构建/e2e 冒烟全绿；`scripts/verify-references.sh` 通过。
- [x] 文档、状态、经验更新；合并 `main`；tag `phase-3-done`。
- [x] 最终回归：26 文件 / 165 单测；构建成功；e2e-smoke EXIT 0；e2e-visual 24 张零差异。

## 6. 风险与应对

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| Markdown 自研解析不完整 | 复杂输出退化 | 先覆盖高频语法；未识别内容按纯文本显示，不丢字符；必要时换成熟解析器并记录 ADR |
| 语法高亮引入体积/构建问题 | 首屏变慢 | 先轻量 tokenizer；按需加载；体积记录；不达标回退 |
| 视觉改动过大引发审美分歧 | 返工 | 先 token 与外壳两步，截图评审后再做组件级 |
| 虚拟滚动破坏搜索/锚点 | 功能回退 | 搜索始终基于全量 rows；窗口化最后做，先折叠 + content-visibility |
| 快捷键与输入冲突 | 误操作 | 统一在非输入元素生效；`?`/`Ctrl+K` 需可配置关闭（后续） |
| 视觉基线不稳定 | CI 噪音 | 固定 viewport/字体/等待条件；只比较关键页面；允许遮罩动态区域 |

## 7. 变更记录

- 2026-12-02：创建 Phase 3 计划，拆分 17 个增量；启动 `phase/3-polish` 分支。
