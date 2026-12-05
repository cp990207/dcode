# Phase 12 交接单：模型与 Provider 设置交互复刻

> 状态：工程验收通过并已收口（Gate G12）；分支 `phase/12-provider-ux` 已合并 `main`，tag `p12-done` / `phase-12-done` / `v0.12.0`。
> 分支：`phase/12-provider-ux`（tag `p12-start`）。
> Gate：[docs/phase-12-gate.md](../docs/phase-12-gate.md)；计划：[plans/phase-12-provider-ux.md](../plans/phase-12-provider-ux.md)；审计：[docs/research/provider-settings-ux-2026-12.md](../docs/research/provider-settings-ux-2026-12.md)。

## 1. 问题与目标

用户反馈模型配置页“逻辑与交互体验不好”：ZCode 账户相关 Provider 没必要保留；选择模板后不知道还要填什么。DSH 的 Models 设置是「一个 Provider 列表 + 一个添加入口」：目录 Provider 只问 API Key，URL/模型属于继承或高级区；自定义 Provider 才要求协议、端点和模型。

本阶段不新增 RPC、不改核心，只重组 `providerSettingsService` 数据的呈现与写入顺序。

## 2. 列表

- `zcode/providers.ts` 新增 `visibleProviders()`：只保留 `templateId`（模板）或 `personalConfig`（自定义）的 Provider。
- `SettingsPanel.tsx`：
  - 列表、搜索、统计、导航计数全部基于过滤后的数组；10 个 `account:*` 与纯内置 Provider 不再渲染。
  - `openProviderId` 单展开；打开添加卡片收起当前行，打开行收起添加卡片。
  - 页头「N 个 Provider · M 个模型 · K 个 Key 已配置」。
  - 创建成功显示「已添加 …」状态条。

## 3. 添加 Provider

### 模板模式

- 分组下拉：常用厂商（Kimi / MiniMax / GLM / DeepSeek）+ 全部模板；选项带套餐/API 直连与模型数。
- 选中摘要：名称、徽标、协议、端点、模型数、模型预览、`apiKeyManagementUrl` →「获取 API Key」。
- 必填只有 API Key（显示/隐藏）；空 Key 就地提示并聚焦。
- 高级折叠：显示名称、Base URL 覆盖。
- 两个模式面板首次渲染后保持挂载（`hidden`），切换不丢草稿。

### 自定义模式

- 字段：显示名称、协议、Base URL、API Key（可留空暂存，提示不可对话）。
- 模型行折叠：摘要显示模型 ID、思考/上下文/输出；首行与新增行默认展开；至少保留一行。
- 模型字段分层：ID + 支持思考 → 思考等级 → 高级（上下文、输出、请求映射）。
- 提交仍走 `createCustomProvider`（先建 Provider，再逐个 `addPersonalModel(..., useRecommendedConfig=true)`）。

## 4. 编辑 Provider

- 页头：名称、providerId、模板/协议徽标、Key/模型状态。
- API Key：
  - 已配置：`••••••••` + 更换（edit）+ 清除（trash）。
  - 清除暂存到保存；可撤销；输入新 Key 自动取消清除。
  - 未配置：密码框 + 显示/隐藏。
- 模板 Provider：名称/Base URL 在「高级设置」；协议只读徽标，不渲染协议选择。
- 自定义 Provider：名称/协议/Base URL 常驻。
- 模型行：启用复选框、ID、摘要、测试、展开箭头、删除（个人模型）；展开后保存/取消。
- 删除 Provider：独立危险区，二次确认；提示只删除个人配置，模板仍可重新添加。

## 5. 纯逻辑与测试

- `buildProviderOverlay` 新增 `clearApiKey`：保留 access.type 与 apiKeyManagementUrl，删除 apiKey。
- `providerDraft.ts` 新增 `modelDraftSummary()`；`modelThinkingSummary()` 过滤 `disabled`/`off`。
- 单测：47 文件 / 339 通过；新增 `providerDraft.test.ts`、`visibleProviders`、clearKey 用例。
- E2E：
  - `e2e-provider`：空数据首连 → 模板加载 → 自定义创建/对话/落盘 → 编辑/测试连接/模型增删 → 模板创建（只填 Key、切模板清空 Key、协议只读）→ Key 更换/清除/撤销与落盘校验 → 删除。
  - `e2e-ux`：导航「模型」、34 模板、摘要端点/获取 Key、列表仅 1 个用户 Provider、无账户/内置行、0.12.0/Phase 12。
  - `e2e-smoke`：折叠断言改为等待布局后的 `innerText`，连续两次 PASS。
- 全量：视觉 52、韧性、启动 5、数据 5、核心边界、doctor、桌面 4/4。

## 6. 版本与产物

- UI/桌面 `0.12.0`；阶段文案 `Phase 12 · 模型与 Provider 交互复刻`。
- 桌面产物：`dcode-0.12.0-win-x64.zip` / NSIS / portable / `win-unpacked`；烟测 4/4 PASS。

## 7. 未决与后续

- 账户/内置 Provider 仅从设置页隐藏；模型下拉链路未改（登录账户模型仍可能出现）。
- 模型发现、模型显示名、拖拽排序、系统凭据库仍未实现（受核心/RPC 限制）。
- 视觉首轮曾报告 2 张差异，重跑 52 张 PASS；`palette-light-narrow` 3px 抗锯齿在容差内。
- 收口：已合并 `main`；tag `p12-done` / `phase-12-done` / `v0.12.0`。
