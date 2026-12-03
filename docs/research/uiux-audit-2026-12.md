# UI/UX 审计：侧边栏、设置与视觉系统（2026-12-03）

> 目的：把“感觉简陋”拆成可验证的问题，并给出有依据的改进方向。
> 范围：`workbench/apps/dcode-ui` 的侧边栏、顶栏、设置页、会话操作与视觉 token。
> 约束：不改 ZCode 核心；配色基调保留；所有结论必须有截图、DOM 或源码证据。

## 1. 方法与证据

- **现状截图**（1280×800，浅色/暗色/设置页顶部/设置页底部）：
  `artifacts/ux-audit-2026-12/before-{light,dark,settings-top,settings-bottom}.png`（gitignored）。
- **DOM/样式核对**：浏览器内读取 `.session`、`.session-actions`、`.settings-view` 等真实节点。
- **DSH 参考源码**（`references/dsh`，只读）：侧边栏、工作区行、归档、设置页。
- **Cursor 参考**：本机未安装，不做像素级比对；按其公开产品与 VS Code 系交互惯例分析（见 §4）。
- **协议可行性**：用第二工作区路径连接现有 Server 的探测已通过（见 §5）。

## 2. 现状问题台账

| ID | 级别 | 问题 | 证据/复现 | 用户影响 |
| --- | --- | --- | --- | --- |
| UX-001 | P1 | **聚焦会话没有归档入口**：激活行只有“重命名”，归档按钮仅在非激活行 hover 出现 | 浏览器 DOM：active session actions=`["重命名会话"]`，其余=`["重命名会话","归档会话"]` | 必须先把别的会话聚焦才能归档；与用户报告一致 |
| UX-002 | P1 | **工作区是静态装饰行**：无展开箭头、无“在此工作区新建会话”、无工作区菜单；标签硬编码 `workspace`，不读 `server-info` 的 label/path | `App.tsx:548-555`；页面只显示 `workspace` | 工作区层级不可理解，无法创建/管理更多工作区 |
| UX-003 | P2 | 会话行是两行卡片：标题+时间，hover 才显示操作；无 `focus-within`，键盘不可达 | `.session` padding 7/9、active 用边框+阴影；`.session:hover .session-actions` only | 信息密度低、操作不可发现、键盘/触屏不友好 |
| UX-004 | P2 | **设置页没有二级导航**：Provider 列表、添加表单、关于、诊断混在一条长滚动里；顶栏仍显示会话标题和“对话/轨迹/能力” | `App.tsx:1919-2070`；`.settings-view` 单列 `padding 22px 8vw` | 找不到设置项；设置与会话视图语义混杂 |
| UX-005 | P2 | 视觉层级不一致：会话行/Provider 卡片/虚线表单/米色按钮/圆形发送按钮风格混用；1px 浅边框承担所有边界 | 截图 `before-settings-top/bottom` | 页面显得“拼装”，缺少统一质感 |
| UX-006 | P2 | 图标是文字符号：`✎ ⌫ ⟨ ☰ ⋯ ◐`，跨字体基线不稳、语义弱 | `App.tsx:532,624,636,718,764,766` | 操作识别成本高，观感廉价 |
| UX-007 | P2 | 会话列表丢掉 sessions-index 已有状态：`phase`、`pendingInteraction`、`hasBackgroundWork`、`lastOutcome` 均未展示 | 对比 `sessions-index.ts:29-58` 与 `App.tsx:154-158` | 运行中/等待审批/失败会话在侧栏不可区分 |
| UX-008 | P2 | 归档只是一个文本 toggle，归档块另起一段；归档后当前会话仍停留在主视图 | `App.tsx:651-678`；`archiveSession` 只过滤列表 | 归档当前会话后状态悬空，需手工再点会话 |
| UX-009 | P2 | 空态/反馈不足：无会话只有“暂无会话”；重命名/归档/复制无 toast；归档无确认 | 截图；代码无 toast 组件 | 操作结果不确定，误操作成本高 |
| UX-010 | P3 | 顶栏 `⋯` 是死按钮；设置页标题仍是会话标题；无位置感 | `App.tsx:766` | 产生“这里应该有功能”的错误预期 |
| UX-011 | P3 | 搜索是独立输入框，常驻占高；DSH 是 section header 内联展开 | `.session-search`；`Rows.module.css` 搜索节 | 侧栏更拥挤，视觉噪音大 |
| UX-012 | P3 | 会话列表 `max-height:45vh`、归档 `24vh`，大量留白；没有利用侧栏高度 | `.session-list` | 长列表滚动不自然 |
| UX-013 | P3 | hover-only 操作没有 `(hover:hover)` 保护，触屏上可能“粘住” | `.session:hover .session-actions` | 平板/触屏体验差 |
| UX-014 | P3 | 主题只有明/暗两态，无跟随系统；设置页没有外观分区 | `App.tsx:145-151` | 与 Cursor/DSH 的常规预期不一致 |
| UX-015 | P3 | 侧栏宽度固定 260px，不可调整；折叠是瞬时显隐，无过渡 | `.app` grid 260px；`.sidebar-collapsed` | 长标题/长路径空间不足，折叠生硬 |
| UX-016 | P3 | 顶栏/侧栏/设置大量重复的圆角/阴影值，缺少统一组件级 token | `styles.css` 多处硬编码 | 后续改版成本高，细节容易漂移 |

> 配色本身获得肯定（暖纸底、墨色文字、青绿强调），本阶段不改变色相，只调整层级与用法。

## 3. DSH 的交互结论（本地源码）

1. **侧栏是树，不是卡片**
   - 工作区行 + 会话行统一 32px 高；选中态用 `interactive-bg-hover` 填充，不用边框卡片。
   - 工作区行：文件夹图标，hover 时文件夹换成展开箭头；右侧出现“工作区菜单 / 新建会话”。
   - 会话行：状态点 + 标题 + 时间；hover 时时间换成操作（置顶/归档/更多）。
   - 参考：`references/dsh/packages/client/ui-workspace/src/client/rows/Rows.module.css:1-360`、`Rows.tsx:200-270`。
2. **归档对当前会话同样可用**
   - 归档按钮在所有会话行的 hover 操作里；归档运行中的会话先弹确认，列出会被停止的后台任务/轮次。
   - 归档后进入 “All conversations (show archived)” 过滤器，可恢复。
   - 参考：`ui-workspace/src/client/session-actions/ArchiveSession.tsx:1-140`。
3. **工作区可展开/折叠、可在其中新建会话**
   - 树节点 `aria-expanded`，工作区行本身是 treeitem；新建会话按钮带 shortcut/aria-label。
   - 参考：`Rows.tsx:200-250`，视觉基线 `apps/web/tests/expected/workspace-new-session-folding/sidebar.expected.md`。
4. **设置是独立导航空间**
   - 824×800 面板，左侧 212px 导航（40px 行高、选中填充），右侧独立滚动；<768px 导航变横向条。
   - 内容用分组卡片（0.5px 边框、大圆角），行内标题 14px、说明 12px。
   - 参考：`ui-settings-general/src/client/SettingsRoot.tsx:60-150`、`SettingsRoot.module.css:100-360`、`GeneralSection.module.css`。
5. **搜索内联、操作按需出现**
   - Section header 内的搜索按钮展开为 28/32px 输入；hover 操作不挤压标题（marquee/clip 处理）。
6. **上下文菜单与 hover card**
   - 工作区/会话都支持右键菜单；工作区 hover card 显示路径、创建时间、复制路径。

## 4. Cursor 的交互结论（方向性参考）

> 本机未安装 Cursor，无法做像素级审计；以下为其公开产品与 VS Code 系交互惯例，作为方向而非逐像素规范。

1. **紧凑的行 + hover 操作**：会话历史/文件列表使用单行 28-32px，选中态为弱填充；hover 才出现重命名、删除、更多。
2. **右键菜单是主路径**：重命名、归档/删除、复制路径、在 Finder/Explorer 中显示等放在 context menu；hover 按钮只是快捷入口。
3. **设置是独立页面**：左侧分类导航（General / Models / Features / MCP / Rules…），顶部搜索，内容区窄列 + 分组卡片；不把设置塞进会话视图。
4. **命令面板优先**：`Ctrl/Cmd+K`、`Ctrl/Cmd+Shift+P` 覆盖大多数导航动作；快捷键在 tooltip 中展示。
5. **克制的边框与阴影**：多用 0.5-1px 分隔线与背景色差，少用“每个条目一张卡片”；圆角 4-8px 为主。
6. **状态可见**：运行中/等待确认/错误用点或短标签表达，不靠用户点开才知道。

## 5. 关键可行性：多工作区

- ZCode Server 的 `/api/server-info` 只广告一个 `ZCODE_SERVER_WORKSPACE`，但会话/项目 RPC 支持任意存在的目录：
  - `projectService.saveProject` 会校验目录存在（`packages/services/src/extensions/pluginProjects.ts:77`）。
  - 2026-12-03 探测：用 `workbench/.work/workspace-tree-test` 作为第二个 workspace 连接现有 Server，`connected`，成功创建/订阅会话（探测测试已删除，避免依赖运行中 Server）。
- 结论：**可以在 UI 层维护工作区注册表**（localStorage），添加路径时先通过当前连接的 `projectService` 校验，再切换连接。无需修改核心。
- 限制：同一时刻只保持一个活动工作区的会话订阅；切换工作区会重建连接。侧栏里非活动工作区折叠显示，展开即切换并加载。

## 6. 设计方向（本阶段采用）

1. **安静、紧凑、可扫描**：侧栏 32px 行高、弱填充选中、hover 显示操作；标题优先，时间/状态让位。
2. **树优先**：工作区 → 会话两层；工作区是容器，不只是一行标签；每个工作区可有“新建会话”。
3. **操作可达性优先于“干净”**：当前会话也必须有归档/更多；hover、键盘 focus、右键菜单三条路径等价。
4. **设置独立成页**：左侧二级导航 + 右侧内容；会话顶栏在设置页隐藏。
5. **统一控制件**：SVG 图标、30/32px 控件、6/10/14px 圆角、1px/0.5px 边框、两种阴影；主按钮只有一个强调色。
6. **反馈闭环**：归档/重命名/复制有 toast；危险/中断性操作有确认；空态给下一步动作。
7. **保留配色**：暖纸底、墨色、青绿强调不改；暗色继续用同一套层级 token。

## 7. 非目标

- 不复制 DSH 源码/样式资产；只参考交互与结构（DSH 为 MIT，如后续复用需保留声明）。
- 不改 ZCode 核心、不新增 Server API。
- 不做移动端手势、虚拟滚动、像素级跨机器视觉比对。
- 不引入新的大型 UI 依赖（图标用手写 SVG，组件用现有 React）。

## 8. 风险

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 多工作区依赖非正式协议行为 | 未来核心升级可能收紧 | 所有切换经 `projectService` 校验；失败可回退；文档标注限制 |
| 归档运行中会话 | 工作可能继续/丢失 | 运行中归档先确认并请求停止；文案说明 |
| localStorage 注册表过期 | 打开失败 | 连接失败显示错误与“移除/重试”；默认工作区始终来自 server-info |
| 视觉改动导致基线大面积变化 | 回归噪音 | 分两步：结构/交互先行，视觉基线统一 `--update` 并人工审阅 |
| `App.tsx` 体量大 | 改动风险 | 先抽 `Sidebar`/`SettingsView`，保持 props 显式，逐块替换 |
