# 模型与 Provider 设置交互审计（2026-12-04）

> 触发：第七轮试用反馈——模型配置页逻辑与交互体验不好；ZCode 账户相关 Provider 没有必要保留；选择模板后到底还需要填什么需要重新斟酌；希望按 DSH 的模型设置交互复刻。
> 结论先行：当前实现把「选模板、填协议、填 URL、填 Key、配模型、配思考映射」平铺成一张长表单，并把 10 个 ZCode 账户 Provider 混进列表；DSH 则是「一个 Provider 列表 + 一个添加入口」——目录 Provider 只问 API Key，URL/模型属于继承或高级区；自定义 Provider 才要求协议、端点和模型。模板流程的主要问题不是字段缺失，而是**字段暴露顺序和默认值**。
> 关联计划：[plans/phase-12-provider-ux.md](../../plans/phase-12-provider-ux.md)。

## 1. 现状取证

### 1.1 当前 UI

- 设置导航：`模型与 Provider` 是第一个分区；头部统计包含全部 Provider（含账户与内置），搜索也搜索它们。
- Provider 列表（`SettingsPanel.tsx:157-167`）：逐个渲染 `settings.providers`，因此 10 个 `account:*` 账户 Provider 和纯内置 Provider 与用户自己的 Provider 混在一起；每行可展开编辑，允许同时展开多个。
- 添加 Provider（`ProviderForms.tsx:61-127`）：
  - 模式切换「常用模板 / 自定义 Provider」。
  - 模板模式：10 张常用模板卡片 + 「全部模板」下拉 + 名称 + API Key + Base URL 覆盖；提交按钮要求 `templateId` 与 `apiKey` 非空。
  - 自定义模式：名称、协议、Base URL、API Key、动态模型列表；每个模型行直接展开，首屏同时出现「模型 ID / 思考开关 / 思考等级 / 请求映射 / 高级上下文与输出」。
- Provider 编辑（`ProviderForms.tsx:621-832`）：
  - 主表单同时暴露名称、协议、Base URL、API Key；模板 Provider 的协议也可改。
  - API Key 只有一个密码框，已配置时占位文字「已配置，留空保留」，没有「更换 / 清除」的显式状态。
  - 模型行常驻摘要 + 测试 + 编辑 + 删除；编辑展开后直接出现全部字段。

### 1.2 数据事实

- ZCode 内置 Provider（`references/zcode/config/provider/zcode-builtin.json`）共 10 个，全部是 `access.type = "zhipu-account"` 的账户 Provider（Z.AI / BigModel 的套餐、团队、Start、Off-peak、Highspeed）。
- 34 个模板全部是 `api-key` 或 `zhipu-coding-plan-api-key`；模板已包含 `api.type`、`api.baseUrl`、`builtinModelIds`、`apiKeyManagementUrl`。
- 结论：选择模板后，**唯一不可缺少的输入是 API Key**；显示名称有模板名兜底；Base URL 只有中转/代理场景才需要覆盖；模型由 `builtinModelIds` 继承。
- 核心的 Provider 可执行性要求 `access.apiKey` 非空（EXP-0060）；空 Key 只能保存草稿，不能对话。

### 1.3 问题清单

| 编号 | 问题 | 影响 |
| --- | --- | --- |
| UX-P12-01 | 账户/内置 Provider 混入列表与搜索 | 用户看到大量不可编辑、与自己无关的条目；统计失真 |
| UX-P12-02 | 模板创建把名称、Key、URL 同时平铺 | 用户不知道哪些必填；URL 覆盖容易被误填 |
| UX-P12-03 | 模板与自定义使用同一套「全能表单」心智 | 简单任务（填 Key）和复杂任务（声明端点）没有分层 |
| UX-P12-04 | 自定义模型行首屏暴露思考映射 | 高级配置淹没基础字段（模型 ID） |
| UX-P12-05 | 编辑模板 Provider 可改协议 | 协议与模板模型/思考映射绑定，误改会让模型不可用 |
| UX-P12-06 | 已保存 Key 没有「更换 / 清除」状态 | 用户不知道 Key 是否已保存，也无法显式清除 |
| UX-P12-07 | 多个 Provider 可同时展开 | 页面高度失控，视觉焦点分散 |
| UX-P12-08 | 创建成功后无页面级反馈 | 表单关闭后只有列表变化，缺少「已添加」确认 |

## 2. DSH 对照

DSH 的 Models 设置页位于 `references/dsh/packages/client/ui-settings-models`，关键交互：

### 2.1 页面结构

- 提供商列表：一行一个 Provider，名称 + 状态点（Key 已配置/缺失）；一次只展开一张编辑卡片；展开后行本身成为编辑区，不再出现第二个「编辑」按钮。
- 添加：一个「Add model provider」按钮打开一张卡片；卡片内用分段控件切换：
  - **Third-party model provider**：从内置目录选择一个尚未配置的 Provider，主字段只有 API Key；模型目录默认继承，高级设置里才是 Base URL / 重试策略。
  - **Custom model API**：声明目录之外的端点，要求 Provider ID、显示名、协议、Base URL、API Key（部分协议可空）、至少一个模型。
- 自定义卡片切协议只切换 URL 示例，不覆盖已输入的地址；端点必须是 HTTP(S) URL。

### 2.2 API Key

- 已保存的 Key 不进入输入框：显示 Host 生成的脱敏预览（拿不到预览时显示 8 个点）+「更换 API Key」+「清除 API 密钥」两个图标按钮。
- 输入草稿可点眼睛显示/隐藏；离开字段或按 Enter 后，合法草稿恢复为只读掩码。
- 「清除」暂存到保存时执行，取消保留原 Key。
- 新建卡片没有已保存 Key，空 Key 只在协议允许原生认证时才合法。

### 2.3 模型列表

- 每行默认折叠为一行文字：模型 ID + 显示名；点「模型选项」或整行展开。
- 展开后编辑：模型 ID、显示名、上下文窗口、最大输出、输入类型、推理等级（Off/low/medium/high 等，每档可映射 API 参数值）。
- 「添加模型」新增的行默认展开；拖拽排序（折叠行才可拖）。
- 模板/目录 Provider 的模型列表默认继承；用户改动后显示「已自定义 / 恢复默认」。
- 提供「Fetch available models」用当前表单端点探测，结果以可搜索选择器呈现，不直接写入。

### 2.4 校验与反馈

- 保存/创建按钮平时可点；点击时统一校验，拒绝的字段就地标红并展开所在折叠区，键盘焦点落到第一个错误字段。
- 保存成功在列表上方显示「Saved {provider}」状态消息。
- 删除 Provider 走确认弹窗；模板/目录 Provider 不做删除入口（配置移除由「清除」或未配置状态表达），自定义 Provider 可删除。

## 3. 复刻边界（受 ZCode 能力约束）

| DSH 能力 | ZCode 对应 | 决策 |
| --- | --- | --- |
| Provider ID 用户自定义 | 核心自动生成 `new-provider` 等 ID | 不暴露 Provider ID；显示名称由用户填 |
| 模型显示名 | ZCode 模型配置无 `name` 字段 | 不实现 |
| 模型输入类型 | ZCode 模型规则有 `inputFormat`，但自定义模型用推荐配置兜底 | 不暴露；保持核心默认 |
| Fetch models | 无 `GET /models` RPC | 不实现 |
| 拖拽排序 | 有 `reorderPersonalModels`，但非本次重点 | 不实现；保留模型增删 |
| 已保存 Key 预览 | 核心不提供 masked preview | 显示 8 个点 + 更换/清除 |
| 原生认证/空 Key | 核心要求非空 Key 才可执行 | 保留「可留空暂存」但明确不可对话 |
| 模板模型不可删除 | 模板模型为 builtin，可覆盖思考但不可删 | 保留 |
| 一次只开一个 Provider | 纯 UI | 实现 |
| 模板协议只读 | 协议与模型规则绑定 | 实现 |

## 4. 目标交互

### 4.1 Provider 列表

- 只显示用户添加的 Provider：`templateId` 存在（模板）或 `personalConfig` 存在（自定义）；`accountState` 与纯内置 Provider 不渲染，也不进入搜索与统计。
- 行内容：状态点、名称、模板/自定义标签、模型数与前几个模型名；右侧状态徽标（Key 已配置 / Key 未配置 / 不可用）。
- 一次只展开一个；再次点击当前行收起。
- 列表顶部统计只计算可见 Provider 与模型。

### 4.2 添加 Provider

**模板模式**

1. 单个下拉选择模板，按「常用（Kimi / MiniMax / GLM / DeepSeek）」与「全部模板」分组；选项带套餐/API 直连与模型数。
2. 选中后显示模板摘要卡：名称、类型徽标、协议、端点、模型数、前几个模型；有 `apiKeyManagementUrl` 时提供「获取 API Key」外链。
3. 必填：API Key（可显示/隐藏）。
4. 高级折叠：显示名称（默认模板名）、Base URL 覆盖（占位显示模板端点，提示仅中转/代理需要）。
5. 提交后关闭卡片，页面显示「已添加 {名称}」；模型下拉自动刷新。

**自定义模式**

1. 基础字段：显示名称、协议、Base URL、API Key（可留空暂存并提示不可对话）。
2. 模型列表：至少一个；首行默认展开，新增行默认展开；折叠行摘要显示模型 ID 与思考/上下文摘要。
3. 模型字段分层：
   - 基础：模型 ID、是否支持思考。
   - 思考开启后：等级列表。
   - 高级折叠：上下文窗口、最大输出、请求映射预设/自定义。
4. 提交时统一校验，错误就地展示；Provider 已创建但模型失败时保留结果说明。

### 4.3 编辑 Provider

- 打开行即编辑区；页头显示名称与 providerId（小字），不再显示第二个「编辑」。
- API Key：
  - 已配置：只读掩码 + 更换 + 清除；清除在保存时生效，可撤销。
  - 未配置：密码框 + 显示/隐藏。
- 模板 Provider：名称、Base URL 在「高级设置」折叠；协议只读展示。
- 自定义 Provider：名称、协议、Base URL 常驻。
- 模型：
  - 折叠摘要：启用开关、模型 ID、思考/上下文摘要、模板/个人标签、测试按钮、展开箭头、删除（个人模型）。
  - 展开后编辑；「保存模型」提交，「取消」丢弃本次草稿。
- 删除 Provider 放在高级区/底部危险区，二次确认。
- 保存成功在编辑区内显示「已保存」，并刷新模型下拉。

## 5. 验收与测试映射

| 验收 | 测试 |
| --- | --- |
| 列表不含账户/内置 Provider | `providers.test.ts` + `e2e-ux` 断言列表行数/无账户文字 |
| 模板摘要与仅 Key 必填 | `ProviderForms.test.tsx` + `e2e-provider` 模板创建 |
| 自定义模型行折叠 | `ProviderForms.test.tsx` + `e2e-provider` 展开/填写 |
| 已保存 Key 的更换/清除 | `providers.test.ts`（overlay clear）+ `ProviderForms.test.tsx` |
| 模板协议只读 | 渲染测试断言无协议 select |
| 一次只展开一个 Provider | `e2e-ux` 或静态逻辑测试 |
| 版本/阶段 | `e2e-ux` 关于页断言 0.12.0 / Phase 12 |

## 6. 结论

Phase 12 不新增 ZCode RPC，不修改核心；只重组现有 `providerSettingsService` 数据的呈现与写入顺序。交互复刻的核心是「模板 = 填 Key」「自定义 = 声明端点 + 模型」「编辑 = Key 状态 + 折叠模型」，而不是把 DSH 的每个字段都搬过来。

## 7. 实施结果（2026-12-04）

- 列表：设置页只渲染用户添加的模板/自定义 Provider；账户与纯内置 Provider 不进入列表、搜索、统计；一次只展开一个，打开添加卡片会收起当前行。
- 添加：模板模式改为分组下拉 + 模板摘要（协议/端点/模型预览/获取 Key 链接）+ 仅 API Key；显示名称与 Base URL 覆盖收进「高级设置」。自定义模式首行模型默认展开，其余新增行默认展开，折叠摘要显示模型 ID、思考、上下文与输出。
- 编辑：已保存 Key 显示 8 点掩码 + 更换/清除；清除暂存到保存时生效并可撤销；模板 Provider 协议只读（页头徽标 + 高级说明），自定义 Provider 仍可改协议；模型行折叠为摘要，展开后编辑并支持取消；删除 Provider 移入独立危险区。
- 交互细节：模板/自定义两个面板首次渲染后保持挂载（隐藏），切换模式不丢草稿；创建成功在列表上方显示「已添加」；模型摘要过滤 `disabled` 档位，不再出现「disabled · low · high」。
- 验证：47 文件 / 339 单测；`e2e-provider` PASS（模板只填 Key、切模板清空 Key、模板协议只读、自定义模型展开、Key 掩码/更换/清除/撤销、测试连接成功/失败、模型增删）；`e2e-ux` PASS（导航「模型」、34 模板、摘要端点/获取 Key、列表仅 1 个用户 Provider、无账户/内置行、0.12.0/Phase 12）；`e2e-smoke` PASS；`e2e-visual` 52 张 PASS；`e2e-resilience`、启动 5 组、数据 5 组、核心边界、`doctor --deep` 均 PASS。
- 桌面复核：2026-12-04 已补跑 `test-desktop.sh`，四项 4/4 PASS（staging / lifecycle / win-unpacked / portable）；0.12.0 产物均已构建。
