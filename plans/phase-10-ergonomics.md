# Phase 10：输入、模型与启动体验（2026-12-04）

> 目标：落实第五轮试用反馈——输入区 `/` 自动补全、Provider 常用模板（套餐/API 直连）、启动连接状态降噪；并按 DSH 对照补齐三项低风险人体工学细节。
> 分支：`phase/10-ergonomics`（基于 `main`，tag `p10-start`）。
> 审计：[docs/research/uiux-ergonomics-2026-12.md](../docs/research/uiux-ergonomics-2026-12.md)。
> 证据：`artifacts/p10/`（gitignored）。

## 0. 范围与非目标

**范围内**

- 输入区 `/` 命令面板：
  - 触发：行首/空白/标点后的 `/`；URL 中的 `/` 不触发。
  - 分组：命令（内置 + 用户/插件）、技能、智能体。
  - 插入：`/name`、`$skill-name`、`@agent-name`；保留光标前后文本。
  - 键盘：↑/↓ 循环、Enter/Tab 选中、Esc 关闭；IME composing 不响应；面板打开时 Enter 不发送。
  - 数据：V4 `workspace-config` 广播 + `commandsService` + `skillsService` + `subagentsService`。
- Provider 常用模板：
  - 设置页“添加 Provider”新增 Kimi / MiniMax / GLM / DeepSeek 常用卡片，区分“套餐”与“API 直连”。
  - 保留“全部模板”折叠列表。
  - 新建 Provider 继承模板 `access.type` 与 `apiKeyManagementUrl`。
- 启动连接降噪：
  - 初始 connecting 延迟 1.2s 显示；connected 不显示常驻状态；reconnecting/error/closed 显示。
  - 模型列表改为 connected 后后台加载，不阻塞会话可用。
- DSH 人体工学增量：
  - IME 安全 Enter；
  - 输入框 1–8 行自适应；
  - 会话跟随底部 + “回到底部”按钮。
- 版本：UI `0.10.0`，关于页 `Phase 10 · 输入、模型与启动体验`。
- 单测、UX E2E、视觉基线、全量回归、Gate 文档、experience 记录。

**非目标**

- 不修改 ZCode 核心与 V4 协议；不新增 Server API。
- 不实现 `@` 文件/会话补全；占位符改为真实能力描述。
- 不实现图片粘贴、附件、语音、多模态输入。
- 不做 Provider 模型清单编辑 / 自定义模型 ID；模型仍由核心目录决定。
- 不做连接轮询或 Provider 连通性预检。
- 不重构 `styles.css`；新增样式放独立 CSS 文件。
- 不做命令面板（Ctrl+K）与斜杠面板的合并；两者职责不同。

## 1. 任务拆分

### P10-0 审计与计划

- 复核输入区、设置页、连接状态、会话滚动现状；对照 ZCode `SlashCommandPlugin`、V4 `workspace-config`、DSH `ui-input-trigger`/`use-scroll-follow`。
- 落库审计与计划；更新 `plans/roadmap.md`、`progress/status.md`、`AGENTS.md`；建立分支与 `p10-start`。
- **验收**：审计含 UX-048…057 编号、证据文件:行号、决策与非目标；计划含可独立验证的任务与回滚路径。

### P10-1 输入区 `/` 命令面板

#### P10-1.1 纯逻辑：触发、合并、过滤、插入

- 新增 `app/composerCommands.ts`：
  - `detectSlashTrigger(draft, caret)`：返回 `{ start, query }` 或 `null`；要求 `/` 位于开头、空白或标点之后；排除 `//` 与 `scheme:/`。
  - `mergeComposerCommands({ builtin, user, skills, agents })`：按 `name` 去重，内置优先，用户/插件补描述；输出三个分组。
  - `filterComposerCommands(groups, query)`：多词 AND，名称前缀优先、名称包含其次、描述包含最后；空查询保持目录顺序。
  - `insertComposerCommand(draft, trigger, item)`：替换 `/query` token 为插入值 + 空格，返回 `{ nextDraft, caret }`。
- **验收**：URL 不触发；`/` 后输入过滤正确；插入保留前后文本与光标。
- **验证**：`composerCommands.test.ts` 覆盖触发边界、去重、排序、插入。

#### P10-1.2 数据：命令/技能/智能体加载

- `connection.ts`：
  - 连接后订阅 `workspace-config`；保存 `slashCommands`（含 `builtin|custom`、`inputHint`）。
  - 新增 `loadSkills()`（已有）、`loadSubagents()`（`subagentsService.list`）。
  - `close()` 取消 `workspace-config` 订阅。
- `useZCodeSession.ts`：
  - 连接成功后后台并行加载 commands / skills / agents / workspace-config；失败只记录，不阻断会话。
  - 暴露 `composerCommands`、`composerCommandsLoading`、`composerCommandsError`、`refreshComposerCommands()`。
- **验收**：面板打开即有内置命令；`/comp` 能命中 `/compact`；技能/智能体分组可用；单路失败时其他分组仍展示。
- **验证**：`capabilities.test.ts` 增加 subagent 归一化；E2E 断言三个分组。
- **回滚**：删除订阅与加载，面板只保留静态空态。

#### P10-1.3 面板 UI 与键盘

- 新增 `app/ComposerCommandMenu.tsx`：
  - 锚定在输入区上方，复用 `usePopoverPosition`（宽度随输入区，最大高度 360px）。
  - 分组标题“命令 / 技能 / 子智能体”；行内 `名称 + 描述`；当前项高亮。
  - footer 提示：无查询时“输入内容以搜索命令、技能或子智能体”；有查询时隐藏。
  - `role="listbox"` / `role="option"`；textarea 使用 `aria-activedescendant`。
  - 行用 `onMouseDown` 选中，焦点不离开 textarea；选中后滚动到可视区。
- `App.tsx` 输入区：
  - 维护 `slashState`（`open/query/selectedIndex`），由 `onChange`/`onSelect`/`onKeyDown` 驱动。
  - ↑/↓ 循环；Enter/Tab 选中；Esc 关闭；IME composing 忽略。
  - 面板打开时 Enter 不发送；关闭后 Enter 恢复发送。
  - 外点关闭，但点击 textarea 或输入区按钮不关闭。
- 样式：新增 `styles-composer-menu.css`，沿用暖纸/墨色/黛青 token，260–360px 高度，圆角 14–16px。
- **验收**：键盘全路径可用；鼠标选中不丢焦点；面板不遮挡输入文本；读屏可感知当前项。
- **验证**：`panels.test.tsx` 静态渲染分组/空态；`e2e-ux.sh` 键盘路径。
- **回滚**：移除面板，输入区恢复纯 textarea。

#### P10-1.4 E2E 与视觉

- `e2e-ux.mjs` 新增：
  - 输入 `/` → 面板出现、分组标题与提示语正确；
  - `ArrowDown` + `Enter` → 草稿为 `/...`；
  - `/comp` → 选中后为 `/compact `；
  - `Esc` → 面板关闭、草稿保留；
  - IME composing 的 Enter 不发送（注入 `compositionstart` 后按 Enter）。
- 视觉基线：新增 `slash-menu`（明暗 × 1280/768），其余目标零差异。
- **验收**：E2E PASS；视觉 52 张（48 + 4）通过。

### P10-2 Provider 常用模板

#### P10-2.1 预设目录与分组

- 新增 `zcode/providerPresets.ts`：
  - `RECOMMENDED_PROVIDER_PRESETS`：厂商、套餐/API、templateId、标题、说明、排序。
  - `resolveProviderPresets(templates)`：校验 templateId 存在；缺失隐藏；返回分组（Kimi / MiniMax / GLM / DeepSeek）。
  - `groupRemainingTemplates(templates, usedIds)`：其余模板按厂商/名称排序，供“全部模板”。
  - `providerPresetBadge(preset)`：`套餐` / `API 直连`。
- **验收**：10 个常用卡片（Kimi 3、MiniMax 2、GLM 4、DeepSeek 1）；模板缺失不崩。
- **验证**：`providerPresets.test.ts` 用内置模板夹具断言映射与缺失降级。

#### P10-2.2 access 语义修复

- `providers.ts` `buildNewProviderConfig`：
  - 读取模板 `config.access.type`（`api-key` / `zhipu-coding-plan-api-key`）与 `apiKeyManagementUrl`；
  - 写入 `access: { type, apiKey, apiKeyManagementUrl }`；
  - 无模板时回落 `api-key`。
- **验收**：GLM Coding Plan 新建后 `access.type` 保持 `zhipu-coding-plan-api-key`；普通模板仍为 `api-key`。
- **验证**：`providers.test.ts` 增加套餐/普通/无模板三例。

#### P10-2.3 设置页模板选择 UI

- `SettingsPanel.tsx` `ProviderCreateForm`：
  - 顶部“常用模板”卡片网格：厂商名、套餐/API 徽标、协议、模型数、说明；点击选中。
  - 选中卡片后展示 Key / 名称 / Base URL 表单；Base URL 默认取模板端点，可覆盖。
  - “全部模板”折叠 `<details>`，保留原 select；与卡片选中双向同步。
  - 无匹配预设时自动回落到全部模板。
- 样式：新增 `styles-provider-presets.css`，卡片使用中性表面 + 1px 边框，选中态黛青描边。
- **验收**：默认展示常用卡片；选中“Kimi Code（国内）”后提交 `templateId=kimi-code-cn`；GLM 两个套餐端点可区分。
- **验证**：`panels.test.tsx`/`SettingsPanel` 静态渲染；`e2e-ux.sh` 打开添加面板、选择卡片、断言表单端点。

#### P10-2.4 E2E

- `e2e-ux.mjs` 新增：打开设置 → 添加 Provider → 断言常用卡片数量与徽标 → 选择 GLM Coding Plan → Base URL 为 `https://open.bigmodel.cn/api/anthropic` → 取消。
- **验收**：E2E PASS；不写入真实 Key。

### P10-3 启动连接降噪

#### P10-3.1 延迟显示策略

- 新增 `zcode/connectionStatus.ts`：
  - `connectionStatusView(status, { initialDelayElapsed, hasConnected })`：
    - `connecting` 且未超时 → `hidden`；
    - `connected` → `hidden`；
    - `reconnecting/error/closed` → 显示对应文案；
  - `useDelayedFlag(active, delayMs)` hook（`app/useDelayedFlag.ts`）。
- **验收**：正常启动不出现“连接中”；异常时 0ms 显示；连接成功后常驻文案消失。
- **验证**：`connectionStatus.test.ts` 覆盖四态与延迟边界。

#### P10-3.2 顶栏/侧栏接入与连接提前

- `App.tsx` 顶栏：移除 `conn-state` 常驻；仅异常时渲染状态 pill。
- `Sidebar.tsx`：初始 connecting 在 1.2s 内不显示；reconnecting/closed 立即显示。
- `connection.ts` `open()`：
  - 先完成 hello/初始化/项目/会话订阅/恢复会话，再 `onStatus("connected")`；
  - `loadModels()`、workspace-config、commands/skills/agents 改为 connected 后并行后台加载。
- `e2e-resilience.sh` 保持 PASS；新增断言：初始加载无“连接中”文本，断线后出现“重连中”。
- **验收**：首屏不再出现“检查连接”观感；断线仍有明确反馈。
- **验证**：`e2e-ux.sh` + `e2e-resilience.sh`。

### P10-4 DSH 人体工学增量

#### P10-4.1 IME 安全 Enter

- `onComposerKeyDown`：`event.nativeEvent.isComposing || event.keyCode === 229` 时直接返回；斜杠面板同样忽略。
- **验收**：中文输入法选词 Enter 不发送；compositionend 后 Enter 正常发送。
- **验证**：单测纯函数 `shouldSubmitOnEnter(eventLike)`；E2E 注入 composition 事件。

#### P10-4.2 输入框 1–8 行自适应

- `Composer` textarea：`rows=1`，通过 ref 在 `value` 变化时设置 `height = min(scrollHeight, 8 行)`；超过 8 行内部滚动；发送后恢复 1 行。
- **验收**：单行高度约 1 行；8 行封顶；发送后回落。
- **验证**：E2E 填多行文本断言高度变化与封顶。
- **回滚**：恢复 `rows={2}`。

#### P10-4.3 会话跟随底部

- 新增 `app/scrollFollow.ts`：
  - `isNearBottom({ scrollTop, scrollHeight, clientHeight }, threshold=24)`；
  - `nextFollowState(current, metrics, movedByReader)`。
- `App.tsx` `ChatView`：
  - 容器 ref；`rows` 变化时若 `following` 则滚到底部；
  - 用户滚动离开底部 24px 后暂停跟随；
  - 非跟随且内容可滚动时显示“回到底部”浮动按钮；点击恢复跟随。
  - 切换会话/首次加载时强制到底部。
- **验收**：流式输出跟随；上滚阅读不被抢；按钮出现/消失正确。
- **验证**：`scrollFollow.test.ts` 纯函数；`e2e-ux.sh` 注入长内容后滚动断言。
- **回滚**：移除 hook，恢复纯 `overflow: auto`。

### P10-5 回归与收口

- UI `0.10.0`，关于页 `Phase 10 · 输入、模型与启动体验`。
- 全量回归：构建、单测、smoke、UX E2E、韧性、视觉、启动、数据、核心边界、doctor。
- 桌面端：`build-desktop.sh` + `test-desktop.sh`（输入区/设置改动需重打包验证）。
- 文档：`plans/roadmap.md`、`progress/status.md`、`AGENTS.md`、`README.md`、`docs/status-report.md`、`docs/runbook.md`、`docs/visual-baseline.md`。
- Gate `docs/phase-10-gate.md`：交付矩阵、回归结果、自评分、限制、回滚。
- 合并 `main`，tag `p10-done` / `phase-10-done`；产品版本 tag `v0.10.0`。

## 2. 依赖与顺序

```
P10-0 → P10-1.1 → P10-1.2 → P10-1.3 → P10-1.4
      → P10-2.1 → P10-2.2 → P10-2.3 → P10-2.4
      → P10-3.1 → P10-3.2
      → P10-4.1 → P10-4.2 → P10-4.3 → P10-4.4
      → P10-5
```

P10-1 与 P10-2 可并行；P10-3 与 P10-4 依赖 P10-1 的输入区改动，放在其后减少冲突。

## 3. 验收清单（Gate 前）

- [x] `/` 面板可打开、过滤、键盘选择、插入；命令/技能/智能体分组齐全。
- [x] URL、`//`、纯文本中的 `/` 不误触发；IME composing 不误发送。
- [x] 设置页常用模板覆盖 Kimi / MiniMax / GLM / DeepSeek，套餐与 API 徽标清晰；套餐 access 类型不被覆盖。
- [x] 启动不再出现常驻“连接中/已连接”；断线仍有明确提示。
- [x] 会话流式跟随底部；上滚暂停；回到底部按钮可用。
- [x] 输入框 1–8 行自适应；发送后回落。
- [x] 全量回归绿；视觉 52 张；核心零修改。
- [x] 文档/Gate/版本/合并/tag 完成。

## 4. 回滚策略

- 斜杠面板：移除 `ComposerCommandMenu` 与 `composerCommands`，输入区恢复纯 textarea。
- Provider 模板：移除常用卡片，恢复扁平 select；`buildNewProviderConfig` 可回到硬编码 `api-key`（不推荐）。
- 连接降噪：恢复常驻状态文案；`open()` 恢复串行 `loadModels`。
- 人体工学：恢复 `rows={2}`、移除跟随 hook；不影响数据与协议。
- 所有改动只在 `workbench/apps/dcode-ui` 与其工作副本，核心零修改。

## 5. 进度

| 任务 | 状态 | 证据 |
| --- | --- | --- |
| P10-0 | ✅ 完成 | 审计、计划、分支 `phase/10-ergonomics`、tag `p10-start` |
| P10-1 | ✅ 完成 | `composerCommands`、`ComposerCommandMenu`、workspace presentation 订阅、300 单测、UX E2E |
| P10-2 | ✅ 完成 | `providerPresets`（10 卡片）、`buildNewProviderConfig` access 继承、设置页卡片、E2E |
| P10-3 | ✅ 完成 | `connectionStatus`、延迟显示、connected 后台加载、E2E 连接断言 |
| P10-4 | ✅ 完成 | IME 安全 Enter、1–8 行自适应、`scrollFollow` + 回到底部、E2E |
| P10-5 | ✅ 完成 | 300 单测、视觉 52、桌面 4/4、Gate、`v0.10.0` |

## 6. 实现偏差与决策补记

- **workspace-config 可能空种子**：任务索引同步器会在无 live session 时先创建 publisher；之后订阅拿到的是空快照，且宿主不会在会话创建时补发。改为 `readWorkspacePresentation` 作为内置命令主来源，`workspace-config` 仅做增量补充；空快照不覆盖已有目录。
- **命令目录加载时机**：`readWorkspacePresentation` 依赖 live session，放在连接成功后后台执行；不阻塞 connected。
- **Provider 卡片数量**：最终为 10 张（Kimi 3 / MiniMax 2 / GLM 4 / DeepSeek 1），比初版多 Kimi 国际与 GLM 双套餐端点。
- **跟随底部影响既有测试**：`?perf=500` 首屏现在直接到底部，首个 `.message-fold` 在 `content-visibility: auto` 下需要滚动后再等一帧才渲染；冒烟改为 `waitForFunction`。
- **桌面测试硬编码版本**：`test-desktop.sh` 原写死 `dcode-0.9.0-portable.exe`，版本升级后误测旧包；改为从 `apps/dcode-ui/package.json` 读取版本。
- **视觉基线**：新增 `slash-menu`（52 张）；行内不再展示 `inputHint`，保持与参考截图一致的“名称 + 描述”。
