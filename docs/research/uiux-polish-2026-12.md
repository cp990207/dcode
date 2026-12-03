# UI/UX 细节审计：目录选择、表面与焦点（2026-12-03）

> 目的：把第二轮试用反馈拆成可验证的问题，并给出有依据的改造方向。
> 范围：`workbench/apps/dcode-ui` 的添加工作区、会话气泡、输入区、模型选择、侧栏图标与设置页控件。
> 约束：不修改 `.work/zcode` 核心；不新增 Server API；保留暖纸/墨色/青绿品牌基调，但把大面积强调色收回。

## 1. 方法与证据

- **真实页面**：`http://127.0.0.1:3030`，1280×800，light/dark 各一张。
  截图：`artifacts/p6/audit/before-light.png`、`before-dark.png`、`before-settings.png`（gitignored）。
- **DOM 计算样式**：浏览器内读取 `getBoundingClientRect()` 与 `getComputedStyle()`，记录到本文与测试。
- **DSH 源码**（`references/dsh`，只读）：目录选择器、侧栏图标按钮、消息气泡、主题 token。
- **Cursor**：方向性参考（VS Code 系交互惯例），不做像素级比对。
- **能力探测**：已确认 Web 客户端可通过现有 RPC 调用 `systemService.info()` 与 `fileService.readdir()`，无需新增 API。
  证据：`artifacts/p6/p6-0-dir-probe.txt`。

## 2. 问题台账

| ID | 级别 | 问题 | 证据 | 影响 |
| --- | --- | --- | --- | --- |
| UX-017 | P1 | 添加工作区只能手写 Server 绝对路径，没有可点选的目录浏览 | 添加工作区对话框只有“路径”输入框；用户反馈 | 日常创建成本高，易写错路径/盘符 |
| UX-018 | P2 | 用户消息气泡使用 `--accent-soft`，明暗主题都是大面积青绿 | dark `.bubble` = `rgb(32,48,45)`；light `#e7eeec` | 与“黑白灰高级感”冲突，大面积色块显廉价 |
| UX-019 | P2 | 输入区聚焦出现青绿边框 + 3px 青绿光环 | `.composer:focus-within { border-color: accent 45%; box-shadow: 0 0 0 3px var(--accent-soft) }` | 聚焦反馈颜色过强，像“状态告警”而不是安静的编辑态 |
| UX-020 | P2 | 模型选择 6px 圆角、26px 高、透明底，与输入区/发送按钮的层级不一致 | `.model-select` 计算值：radius 6px、height 26px、background transparent | 控件像临时拼上去，缺少“可点击控件”的体量 |
| UX-021 | P2 | 工作区“+”图标不在按钮中心：按钮 cx=246，svg cx=249，右偏 3px | 22px 按钮 + UA `padding: 1px 6px`，16px 图标超出 10px 内容盒，grid 轨道从内容盒左侧起排 | hover/focus 时图标与焦点框错位，肉眼可见 |
| UX-022 | P2 | 圆角尺度碎片化：5/6/7/8/10/12/14px 混用 | `styles.css` 多处硬编码；DSH 使用 4/8/12/16/20/28 尺度 | 同类控件观感不一致，细节“毛边” |
| UX-023 | P2 | 发送按钮、添加 Provider 等主按钮使用大面积青绿 | `.send-button` 背景 `var(--accent)`；“添加 Provider”绿色 | 与黑白灰高级感冲突；强调色被过度消耗 |
| UX-024 | P3 | 设置页 Provider 行/搜索框/添加面板的边框、圆角、间距未完全统一 | 设置截图；行高 48、搜索框 30、按钮 30；圆角 6/10 混用 | 设置页仍有一点“表单堆叠”感 |
| UX-025 | P3 | 侧栏小图标按钮的 hover/focus 几何不统一（22/26/28px，部分有 UA padding） | `.section-action.icon-only` 22px；`.composer-button` 26px；`.icon-button` 28px | 触控目标偏小，图标位置不稳定 |
| UX-026 | P3 | 菜单/对话框/toast 的圆角/阴影/边界各自为政 | `.context-menu`、`.dialog`、`.toast` 规则分散 | 覆盖层缺少统一“浮层”语言 |
| UX-027 | P2 | `styles.css` 4944 行且 `.composer`/`.bubble`/`.model-select` 等各有两套定义，后段覆盖前段 | `grep -c` 各 2 处；Phase 5 采用追加覆盖 | 后续细节修改容易被旧规则反噬；本阶段改为“改最终生效块”，并记录收敛债 |
| UX-028 | P2 | “添加工作区”等图标按钮同时有 `aria-label` 和 `title`，hover 出现光标锚定的原生黑色 tooltip，看起来像偏移的框 | `Sidebar.tsx:233-234`；原生 title 行为 | hover 观感廉价，且与焦点框混淆 |
| UX-029 | P2 | 工作区行残留 1px 边框；active 只有文字变色；`new-session` hover 出现双层边 | `.workspace-row` 332-341 / 3353-3361 未重置 border；`.new-session` inset shadow + hover border | 侧栏层级不清晰，选中目标不明显 |
| UX-030 | P2 | 停止按钮 hover 被通用 `.send-button:not(:disabled):hover` 覆盖成绿色底；暗色 hover 使用更暗的 `--panel` | CSS 特异性 0,3,0 vs 0,2,0；`.composer-button:hover`/`.icon-button:hover` | 运行中停止按钮出现“绿底红图标”；暗色 hover 像凹陷 |
| UX-031 | P2 | 会话列 960px、输入区/状态栏 880px 不对齐；后置基础规则覆盖了旧的移动端媒体查询 | `--content-max` 与 `.composer` 4659；`.topbar` 4561 vs 2946；`.statusbar` 4741 vs 2922 | 桌面错位、768px 左右边距不一致 |
| UX-032 | P2 | 键盘焦点在右键菜单为纯色填充（对比 1.15–1.27:1）；命令面板 active 仅颜色；Provider 列表 `overflow:hidden` 裁剪焦点环 | `.context-menu button:focus-visible` 4849-4853；`.palette-item.active` 1979；`.provider-list` 4119 | 键盘用户难以定位 |
| UX-033 | P3 | composer 的“添加附件”按钮没有 onClick，是可见死控件 | `App.tsx` 旧 1963-1965 | 产生错误预期，增加噪音 |

## 3. DSH 参考结论（本地源码）

1. **目录选择器是完整流程，不是单个输入框**
   - 680×500 对话框；标题 + 面包屑 + 点击进入路径编辑；目录列表；底部 `Open/Cancel`；隐藏文件开关；加载/错误状态。
   - 双层 Miller 列（当前层 + 选中目录的子层），窄屏横向滚动；选择/进入的语义明确。
   - 参考：`references/dsh/packages/client/ui-directory-picker-browse/src/client/DirectoryBrowser.tsx:1-260`、`DirectoryBrowser.module.css:1-180`。
2. **紧凑图标按钮 28×28、`padding: 0`、focus ring 内收**
   - `iconButton { width:28; height:28; padding:0; border-radius: sm }`；`focus-visible { outline-offset: -2px }`，避免外层环被容器裁剪。
   - 参考：`references/dsh/packages/client/ui-workspace/src/client/rows/WorkspaceBrowser.module.css:20-50`。
3. **用户气泡用中性专用 token，圆角更大**
   - `UserMessageBubble`：`background: var(--dsw-specific-bubble)`、`border-radius: var(--dsw-radius-xl)`（20px）、`padding: 10px 16px`。
   - 明色气泡是低饱和冷灰蓝，暗色是中性深灰，不使用品牌青绿。
   - 参考：`references/dsh/packages/client/ui-primitives/src/client/UserMessageBubble.module.css`、`design-platform.css:311-312/466-467`。
4. **主按钮是黑白，不是品牌色**
   - `--dsw-alias-button-primary-fill: var(--dsw-alias-brand-primary)`，而 `brand-primary` 明色为近黑、暗色为近白。
   - 参考：`references/dsh/packages/client/ui-theme/src/styles/design-platform.css:204-219/359-374`。
5. **圆角尺度明确**
   - `xs 4 / sm 8 / md 12 / lg 16 / xl 20 / panel 28`。
   - 参考：`references/dsh/packages/client/ui-theme/src/styles/base.css:18-23`。
6. **焦点环 2px，组件自己决定 offset**
   - `--dsw-focus-ring-width: 2px`；紧凑控件用 `-2px`，普通控件用 2px。
   - 参考：`references/dsh/packages/client/ui-theme/src/styles/focus.css:1-20`。

## 3.1 补充 DOM 审计（2026-12-03）

- **实际生效的 composer**：背景 `#fff`/`#25262b` 本身不是绿色；绿色来自相邻 `.bubble`（light `#e7eeec`、dark `rgb(32,48,45)`）、`:focus-within` 的 accent 边框 + 3px accent-soft 光环、发送按钮和全局 focus ring。
- **加号偏移**：按钮 22px、UA padding `1px 6px`、16px 图标使 grid 轨道从内容盒左侧起排；实测 button cx=246、svg cx=249（右偏 3px）。同时 `title` 会造成光标锚定的黑色原生 tooltip——两者叠加就是“黑框不在中心”的观感。
- **焦点对比度**：light focus ring `#a1b5b3` on white ≈ 2.15:1；dark ≈ 3.09:1；composer focus border 2.59/2.70:1。中性、不透明、≥3:1 的 ring 更合适。
- **内容列**：会话 960px、composer/statusbar 880px；1280px 下相差约 76px。后置基础规则还覆盖了 ≤640/≤900 的旧媒体查询（topbar/statusbar/composer/title/view-tab）。
- **选中态机制**：session 用 surface+inset 边框、workspace 只变文字色、footer/settings 用 surface+inset ring、new-session 用 border+inset shadow；需要统一为“弱填充 + 可选 2px 指示条”。
- **可点击尺寸**：session actions 20/22px、workspace actions 22px、section action 22px、toast close 20px；低于 24px 目标，且 UA padding 让部分按钮不是正方形。
- **浮层**：`ContextMenu` 高度按 `n*32+12` 计算，实际约 `31n+9`；键盘焦点仅靠 `--panel` 填充，暗色几乎不可见。
- **死控件**：composer“添加附件”按钮无 `onClick`；本阶段移除，等真实附件能力再恢复。

## 4. Cursor 方向性结论

- 控件以黑白灰为主，品牌色只出现在链接、选中指示、状态点等小面积。
- 输入区用细边框 + 极轻阴影表达层级；聚焦只加强边框/中性光环，不换色相。
- 圆角以 6–12px 为主，对话框/浮层 10–16px；同类控件统一。
- hover 用背景明度变化，少用彩色描边；focus ring 与 hover 分离，键盘可见、鼠标安静。
- 图标按钮的点击区大于图标本身（至少 24–28px），图标几何居中。

## 5. 改造方向

### 5.1 目录选择器（P6-1）

复用现有 `fileService.readdir` + `systemService.info`：

- 对话框：标题、面包屑、可编辑路径、目录列表、底部“选择此目录/取消”。
- 快捷入口：主目录、当前工作区、已注册工作区（最近使用）。
- 目录列表：仅目录、目录优先排序、父级 `..`、隐藏目录开关、加载/空/错误状态。
- 键盘：↑/↓ 移动、Enter 进入、Backspace 上一级、Esc 关闭；双击进入。
- 选择后回填“添加工作区”的路径输入框，仍保留手动输入作为兜底。
- 限制：一次最多展示 500 项；只读目录名/路径，不读取文件内容；错误给可行动文案。

### 5.2 中性表面与圆角（P6-2）

- 新增中性 token：`--bubble-bg`、`--bubble-border`、`--control-bg`、`--control-hover`、`--focus-ring`（中性）。
- 用户气泡：中性暖灰底 + hairline 内描边，圆角 16px；不再使用 `--accent-soft`。
- 输入区：聚焦只改中性边框 + 8% 中性光环；圆角 16px。
- 模型选择：28px 高、10px 圆角、`--control-bg` 底、hover 边框；保留原生 select 的可达性。
- 发送按钮/主按钮：近黑（暗色近白）底，强调色退出大面积按钮。
- 圆角尺度：4/8/10/12/16/20；替换散落的 5/6/7/14。

### 5.3 焦点与几何（P6-3）

- 所有 icon-only 按钮：固定 24/28px 方形点击区、`padding: 0`、grid 居中；紧凑按钮 focus ring `outline-offset: -2px`。
- “添加工作区”按钮改为 24×24，图标中心与按钮中心误差 ≤0.5px；E2E 加几何断言。
- 输入区/模型选择/发送按钮统一 28/30px 高度与 8/10px 圆角；composer actions 垂直居中。
- 全局 focus ring 改中性；保留 2px 可见性，不用颜色区分状态。

### 5.4 细节巡检（P6-4）

- 侧栏：工作区行、文件夹/箭头切换、hover/focus、归档过滤、空态。
- 设置：Provider 行、搜索框、添加面板、导航选中态、关于/诊断。
- 顶栏/状态栏：视图 tabs、主题按钮、模型选择、发送/停止。
- 浮层：右键菜单、确认框、toast 的圆角/阴影/边界/键盘。
- 只改最终生效块，避免继续追加互相覆盖的 CSS；在文档记录收敛债。

## 6. 非目标

- 不做 DSH 式双列 Miller 浏览器/新建文件夹（本阶段做单列 + 面包屑 + 快捷入口）。
- 不引入新的 UI 组件库或图标库。
- 不改 ZCode 核心、不新增 Server API、不改会话协议。
- 不做移动端手势、拖拽侧栏宽度、虚拟滚动。
- 不追求与 Cursor/DSH 像素级一致；保留 dcode 的暖纸与墨色识别度。

## 7. 风险

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| `fileService.readdir` 在 Web 端不可用/未来收紧 | 选择器打不开 | 保留手动路径输入；错误提示“改用手动输入”；启动时能力探测 |
| 大目录/网络盘卡顿 | 对话框无响应 | 限制 500 项；加载态；请求序号丢弃过期响应；错误可返回 |
| 中性化过度，品牌感消失 | 界面变得平淡 | 保留青绿在小面积：链接、文件夹图标、状态点、选中指示 |
| 圆角整体放大导致布局/基线大面积变化 | 回归噪音 | 先 token/组件，后统一更新视觉基线并人工审阅 |
| CSS 覆盖链继续变长 | 后续维护困难 | 本阶段只改最终生效块；在 P6-4 记录收敛债，不强行大重构 |

## 8. 关联

- [Phase 6 计划](../../plans/phase-6-polish.md)
- [Phase 5 优化记录](../uiux-optimization-log.md)
- [Phase 5 审计](uiux-audit-2026-12.md)
- [Dogfooding 台账](../../progress/dogfooding.md)
