# 输入、模型与启动体验审计（2026-12）

> 触发：第五轮试用反馈（2026-12-04）。范围：输入区 `/` 自动补全、Provider 模板、启动连接状态，以及 DSH 对照下的人体工学差距。
> 结论：四项均可在不修改 ZCode 核心、不新增 Server API 的前提下完成。斜杠目录走 V4 `workspace-config` 广播；Provider 模板直接复用核心内置的 34 个模板；连接状态改为“异常才显示”；DSH 对照补三项低风险交互。

## 1. 现状盘点

| 编号 | 位置 | 现状 | 问题 |
| --- | --- | --- | --- |
| UX-048 | `App.tsx:2031-2037` | 输入框占位符写着“/ 调用指令”，但输入 `/` 没有任何候选 | 用户需要记住命令名；发现成本高，与截图中的 ZCode 体验差距明显 |
| UX-049 | `SettingsPanel.tsx:399-412` | 新建 Provider 只有一个扁平 `<select>`，34 个模板全部平铺，显示 `名称 (templateId)` | 没有“套餐 / API 直连”区分；Kimi、MiniMax、GLM、DeepSeek 与海外/小众 Provider 混在一起 |
| UX-050 | `providers.ts:24-38` | 新建 Provider 固定写 `access.type = "api-key"` | 覆盖了 GLM Coding Plan 模板的 `zhipu-coding-plan-api-key` 语义，套餐类模板被当成普通 API Key |
| UX-051 | `App.tsx:780-790`、`Sidebar.tsx:396-403` | 启动即显示“连接中”/“正在连接…”；成功后永久显示“已连接” | 正常启动被状态文案打扰；连接成功后仍占位，像“一直在检查连接” |
| UX-052 | `connection.ts:132-185` | `open()` 串行等待模型列表后才订阅会话并置为 connected | 模型列表慢时“连接中”被拉长；模型列表并不阻塞会话可用 |
| UX-053 | `App.tsx:980-1040`、`styles.css:624-629` | 会话区只有 `overflow: auto`，没有任何跟随底部逻辑 | 流式输出时停在旧位置；长会话新增内容不可见，也没有“回到底部”入口 |
| UX-054 | `App.tsx:2031-2037` | textarea 固定 `rows={2}` | 长输入只能在 2 行里滚动，编辑大段需求困难 |
| UX-055 | `App.tsx:426-431` | Enter 直接发送，未判断 IME composition | 中文输入法按 Enter 选词时会误发送 |
| UX-056 | `App.tsx:2035` | 占位符承诺“@ 文件或对话”，但没有任何 `@` 补全 | 文案与实际能力不一致 |
| UX-057 | `App.tsx:426-431` | 空输入按 ↑ 无历史召回 | 重发上一条指令需要重新输入 |

证据：

- 输入区：`workbench/apps/dcode-ui/src/app/App.tsx:1996-2068`。
- Provider 表单：`workbench/apps/dcode-ui/src/app/SettingsPanel.tsx:341-456`。
- 连接状态：`App.tsx:780-790`、`Sidebar.tsx:396-403`。
- 会话滚动：`App.tsx:1007-1039`、`styles.css:624-629`。
- 内置模板：`references/zcode/config/provider/zcode-builtin.json`（34 条 `templateRules`）。

## 2. 参考实现事实

### 2.1 ZCode 斜杠面板

- 输入 `/` 打开“命令 / 技能 / 智能体”三段式面板；无查询时展示提示“输入内容以搜索命令、技能或子智能体”。
  - `references/zcode/packages/ui/src/SlashCommandPlugin.tsx:459-493`。
- 分组顺序与插入值：
  - 命令：`/name`；
  - 技能：`$skill-name`；
  - 子智能体：`@agent-name`。
  - `references/zcode/packages/ui/src/slashCommandPanelSections.tsx:15-100`、`mentions/mentionMarkdown.ts:78-80`。
- 键盘：↑/↓ 移动，Enter/Tab 选中，Esc 关闭；选中后焦点留在输入框。
  - `SlashCommandPlugin.tsx:380-457`。
- 空查询时按“最佳匹配”预选，但展示顺序仍按分组。
  - `SlashCommandPlugin.tsx:240-260`。

### 2.2 ZCode 命令目录广播

- V4 `workspace-config` topic 的载荷包含 `configOptions` 与 `slashCommands`；命令项字段为 `name/description/inputHint/source`，`source` 区分 `builtin|custom`。
  - `references/zcode/packages/shared/src/zcode-protocol-v4/workspace-config.ts:46-68`。
- 协议目录当前只发布 4 个内置命令：`/goal`、`/workflow`、`/compact`、`/init`；`/site-analytics` 等来自插件/自定义命令。
  - `references/zcode/apps/zcode-cli/packages/bootstrap/src/slash-command-surface.ts:8-23`。
  - `references/zcode/packages/shared/src/zcode-slash-command-help.ts:1-9`。
- 客户端订阅方法：`subscribeWorkspaceConfigV4`、`onDynamicWorkspaceConfigFrame`。
  - `references/zcode/packages/services/src/zcode-agent/zcodeAgentService.ts:7869-7905`。
- 该目录才包含 `/goal`、`/compact`、`/init` 等内置命令；`commandsService.list` 只覆盖用户/插件命令文件。
  - `references/zcode/packages/services/src/commands/commandsService.ts:537-587`。

### 2.3 DSH 输入触发器

- 触发检测是纯函数：从光标向前扫描，要求 `/` 位于行首、空白或标点之后；并显式排除 URL 中的 `/`（`https:/`、`//`）。
  - `references/dsh/packages/client/ui-input-trigger/src/core/detect.ts:1-70`。
- 面板锚定在输入区上方，最高 400px；焦点始终留在输入框，用 `aria-activedescendant` 暴露当前项；行使用 `mousedown` 选中，避免焦点被抢。
  - `references/dsh/packages/client/ui-input-trigger/src/client/MenuView.tsx:30-180`。
- 分组按来源展示；空组自动关闭；键盘高亮循环移动。
  - `.../core/menu.ts:1-160`。

### 2.4 DSH 会话跟随

- 跟随阈值 24px；内容增长时只有“在底部附近”才自动跟随。
  - `references/dsh/packages/client/ui-chat/src/client/chat/use-scroll-follow.ts:60-70`。
- 用户上滚后停止跟随；回到底部后恢复跟随。
  - `.../use-chat-reading.ts:20-120`。

### 2.5 Provider 模板

核心已内置 34 个模板，其中与本反馈直接相关：

| 厂商 | 套餐模板 | API 直连模板 |
| --- | --- | --- |
| Kimi | `kimi-code-cn`（国内）、`kimi-code-intl`（国际） | `moonshot-kimi` |
| MiniMax | `minimax-m-plan-cn` | `minimax` |
| GLM | `zai-api`（Z.ai）、`bigmodel-api`（BigModel） | `zai-standard-api`、`bigmodel-standard-api` |
| DeepSeek | 无 | `deepseek` |

- 模板字段包含 `templateNameMap`、`access.type`、`api.type`、`api.baseUrl`、`builtinModelIds`、`logo`。
  - `references/zcode/config/provider/zcode-builtin.json`。
- GLM 套餐模板的 `access.type` 为 `zhipu-coding-plan-api-key`；普通模板为 `api-key`。
  - `references/zcode/packages/provider/src/config/provider-data-schema.ts:22-36`。
- DSH 的目录 Provider 采用“选择内置 Provider → 只填 Key”的模式，Kimi/MiniMax/GLM/DeepSeek 的默认端点由目录给出；DSH 没有单独的 Kimi/MiniMax/GLM 预设文件，只有 pi-ai catalog（如 `kimi-coding`、`moonshotai-cn`、`minimax-cn`、`zai`、`zai-coding-cn`、`deepseek`）。
  - `references/dsh/packages/llm/llm-pi-ai/src/provider-data.generated.ts:18-52`。
  - DSH 设置页文案：“从内置目录中选择 OpenAI、Anthropic、Kimi 等提供商，填入其 API 密钥即可使用。”
  - `references/dsh/packages/client/ui-settings-models/src/client/locales.ts:199-203`。
- 因此“套餐 vs API 直连”的显式语义以 ZCode 内置模板为准（DSH 只靠 provider id/端点区分）。
- 核心存在 `testModelConnectivity` RPC，但 dcode UI 启动流程不调用它；本轮的“连接检查”指首次 WebSocket 连接状态，不新增模型探测。
  - `references/zcode/packages/services/src/model-provider/providerFacadeServices.ts:67-70`。

## 3. 决策

1. **斜杠面板**：新增 `ComposerCommandMenu`，数据来自三路：
   - `workspace-config.slashCommands`（内置命令，主来源）；
   - `commandsService.list`（用户/插件命令，补充描述与来源）；
   - `skillsService.list` + `subagentsService.list`（技能/智能体分组）。
   合并去重后按“命令 → 技能 → 智能体”展示；插入 `/name`、`$name`、`@name`。
2. **触发规则**：仅当 `/` 位于草稿开头、空白或标点之后时打开；URL 中的 `/` 不触发。查询只取 `/` 到光标之间的文本。
3. **键盘**：↑/↓ 循环、Enter/Tab 选中、Esc 关闭；IME composing 期间不响应；面板打开时 Enter 不发送消息。
4. **Provider 模板**：在设置页新增“常用模板”卡片区，按 Kimi / MiniMax / GLM / DeepSeek 分组，标注“套餐”或“API 直连”，并保留“全部模板”折叠列表。模板配置继续以核心 `getView().providerTemplates` 为唯一事实源，UI 只做策展映射；模板缺失时自动隐藏对应卡片。
5. **access 语义**：新建 Provider 时继承模板的 `access.type` 与 `apiKeyManagementUrl`，用户填写的 Key 只覆盖 `apiKey` 字段；不再硬编码 `api-key`。
6. **启动连接**：连接状态改为“异常才显示”。初始 connecting 延迟 1.2s 才显示；connected 不显示常驻文案；reconnecting/error/closed 显示。模型列表改为连接成功后后台加载，不再阻塞 connected。
7. **DSH 人体工学**：本轮补三项低风险增量——IME 安全 Enter、输入框 1–8 行自适应、会话跟随底部 + “回到底部”按钮。`@` 文件补全暂不在本轮实现，先把占位符改为真实能力，避免继续承诺。
8. **测试与追溯**：纯函数单测 + 静态渲染测试 + `e2e-ux` 键盘路径 + 视觉基线新增 `slash-menu`（明暗 × 1280/768）。

## 4. 非目标与风险

- 不修改 ZCode 核心、V4 协议；不新增 Server API。
- 不实现 `@` 文件/会话补全；不实现图片粘贴、附件、语音。
- 不做 Provider 模型清单编辑、自定义模型 ID 输入；仍由模板/核心模型目录决定。
- 不做连接预检轮询；不主动探测 Provider 连通性（核心没有该 UI 契约，启动也不应增加探测）。
- 风险：`workspace-config` 订阅失败时面板只能显示用户/插件命令；UI 需静默降级，不阻断输入。
- 风险：命令目录随会话/工作区变化；本轮按连接时拉取 + 重新订阅，不做逐会话差异刷新。
- 风险：跟随底部与“用户正在上滚阅读”冲突；用 24px 阈值 + 用户滚动即暂停跟随，避免抢滚动。
- 风险：Provider 模板 ID 随核心升级变化；卡片映射必须做存在性校验，缺失即隐藏，不硬失败。

## 5. 验证计划

- 单测：触发检测/过滤/插入（`composerCommands.test.ts`）、连接状态延迟（`connectionStatus.test.ts`）、滚动阈值（`scrollFollow.test.ts`）、Provider 预设映射与 access 继承（`providerPresets.test.ts`、`providers.test.ts`）。
- 静态渲染：`panels.test.tsx` 增加命令面板分组/空态；Provider 模板卡片。
- E2E：`e2e-ux.sh` 覆盖 `/` 面板键盘路径、Esc、Enter 发送、IME composing、输入框增高、回到底部、Provider 模板选择。
- 视觉：`slash-menu` 目标（明暗 × 1280/768），其余目标零差异。
- 回归：构建、258+ 单测、smoke、UX E2E、韧性、视觉、启动、数据、核心边界、doctor、桌面四项（受影响时）。

## 6. 实现补记（2026-12-04）

- `workspace-config` 在无 live session 时可能先被任务索引同步器创建为空 publisher，之后订阅只拿到空快照；实现改为 `readWorkspacePresentation` 作为内置命令主来源，topic 仅做增量补充（EXP-0056）。
- 内置命令目录在 connected 后后台加载；面板首次打开可能短暂只有用户/插件命令，属于可接受降级。
- 最终 Provider 卡片为 10 张：Kimi 3（2 套餐 + API）、MiniMax 2（套餐 + API）、GLM 4（2 套餐 + 2 API）、DeepSeek 1。
- 视觉新增 `slash-menu`，基线从 48 张扩展到 52 张；行内不展示 `inputHint`，保持“名称 + 描述”的参考形态。
