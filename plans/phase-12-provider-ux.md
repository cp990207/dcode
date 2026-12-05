# Phase 12：模型与 Provider 设置交互复刻（2026-12-04）

> 目标：按 DSH Models 设置的交互模型重组 dcode 的 Provider 配置——隐藏 ZCode 账户/内置 Provider；模板创建只问 API Key；自定义 Provider 才要求协议、端点与模型；已保存 Key 有明确的更换/清除状态；模型行默认折叠；一次只展开一个 Provider。
> 分支：`phase/12-provider-ux`（基于 `main`，tag `p12-start`）。
> 审计：[docs/research/provider-settings-ux-2026-12.md](../docs/research/provider-settings-ux-2026-12.md)。
> 证据：`artifacts/p12/`（gitignored）。
> 进度（2026-12-05）：P12-0…P12-5 完成并收口；47 文件 / 339 单测；`e2e-provider`/`e2e-ux`/`e2e-smoke`×2/视觉 52/韧性 PASS；启动 5 组、数据 5 组、核心边界、doctor、桌面 4/4 PASS；已合并 `main`，tag `p12-done` / `phase-12-done` / `v0.12.0`。Gate [docs/phase-12-gate.md](../docs/phase-12-gate.md)。

## 0. 目标与验收（用户可感知）

**G1 列表只属于用户**

- 设置 → 模型与 Provider 只显示用户添加的 Provider（模板 Provider + 自定义 Provider）。
- ZCode 账户 Provider（`account:*`）与纯内置 Provider 不出现在列表、搜索、统计中。
- 一次只展开一个 Provider；再次点击当前行收起。

**G2 模板创建只填 Key**

- 添加卡片模板模式：选择模板 → 看到模板摘要（协议、端点、模型数、获取 Key 链接）→ 填写 API Key → 添加。
- 显示名称与 Base URL 覆盖收进「高级设置」，默认不干扰。
- 模板 Provider 创建后协议只读，不能误改导致模型不可用。

**G3 自定义创建分层**

- 自定义模式基础字段：显示名称、协议、Base URL、API Key（可留空暂存，明确提示不可对话）。
- 模型列表至少一个；模型行默认折叠，摘要显示模型 ID + 思考/上下文；展开后编辑思考等级，上下文/输出/请求映射在行内高级折叠。
- 新增模型行默认展开。

**G4 编辑状态清晰**

- 已保存 API Key 显示掩码行 + 「更换」「清除」；清除在保存时生效，可撤销。
- 模型行折叠摘要含启用开关、模型 ID、思考/上下文、模板/个人标签、测试、删除、展开。
- 保存 Provider / 保存模型 / 测试连接均有就地反馈；创建成功有页面级确认。

**G5 回归**

- 单测、`e2e-smoke`、`e2e-ux`、`e2e-provider`、`e2e-resilience`、视觉基线、启动/数据/核心边界/doctor 全绿；核心零修改。

## 1. 范围与非目标

**范围内**

- Provider 列表过滤与单展开；统计/搜索/空态更新。
- 添加卡片结构重组：模板下拉 + 模板摘要 + 仅 Key；自定义模型行折叠。
- Provider 编辑器：Key 保存态、模板协议只读、高级折叠、模型行折叠、保存/取消语义。
- 纯逻辑：`visibleProviders`、`buildProviderOverlay` 清除 Key、模板选项/摘要。
- 单测、E2E、文档、版本 `0.12.0`。

**非目标**

- 不修改 ZCode 核心、Provider RPC、`provider_config.json` 结构。
- 不实现模型发现（无 RPC）、模型显示名（无字段）、拖拽排序、Provider ID 自定义（核心自动生成）。
- 不删除账户 Provider 数据；只是不在设置页渲染。
- 不改变模型下拉的可用模型来源与对话链路。
- 不引入系统凭据库；Key 仍写入 gitignored 配置文件。

## 2. 任务拆分

### P12-0 审计、计划与基线

- 复核当前 `SettingsPanel` / `ProviderForms` / `customProvider` / `providers` 与 DSH `ui-settings-models`。
- 落库审计与计划；更新 `plans/roadmap.md`、`progress/status.md`、`AGENTS.md`、`README.md` 阶段口径。
- 建立分支 `phase/12-provider-ux`，tag `p12-start`；UI/桌面版本 `0.12.0`，阶段文案 `Phase 12 · 模型与 Provider 交互复刻`。
- **验收**：审计含现状、DSH 对照、复刻边界、目标交互与测试映射；计划含目标、验收、非目标、回滚。
- **验证**：文档 review；`git status` 干净后提交。

### P12-1 Provider 列表收口

- `zcode/providers.ts`：
  - 新增 `visibleProviders(providers)`：仅保留 `templateId` 或 `personalConfig` 的 Provider。
  - 新增 `providerModelCount` / `providerModelPreview` 复用。
- `app/SettingsPanel.tsx`：
  - 使用 `visibleProviders` 计算列表、搜索、统计；`settings-nav-count` 同步。
  - `openProviderId` 单展开状态；行不再各自持有 `open`。
  - 页头统计改为「N 个 Provider · M 个模型 · K 个 Key 已配置」。
- **验收**：无账户/内置 Provider 行；统计/搜索不包含它们；同时只展开一个。
- **验证**：`providers.test.ts`；`e2e-ux` 断言列表不含「账户登录/内置」。

### P12-2 添加 Provider 流程

#### P12-2.1 模板模式字段最小化

- `ProviderForms.tsx`：模板模式改为：
  - 分组下拉（常用厂商 + 全部模板），选项展示套餐/API 与模型数。
  - 选中摘要卡：名称、徽标、协议、端点、模型数、模型预览；`apiKeyManagementUrl` 外链「获取 API Key」。
  - API Key 输入（显示/隐藏）。
  - `<details>` 高级设置：显示名称、Base URL 覆盖。
  - 提交校验：Key 为空就地提示并聚焦；成功后关闭并通知页面。
- `providerPresets.ts`：新增模板选项/摘要辅助（复用 `resolveProviderPresets` / `remainingProviderTemplates`）。
- **验收**：模板创建主流程只有「选模板 + 填 Key」；名称/URL 默认不出现。
- **验证**：`ProviderForms.test.tsx`；`e2e-provider` 模板创建路径。

#### P12-2.2 自定义模式模型行折叠

- 新增 `ModelDraftRow`（组件内）：
  - 折叠摘要：模型 ID（空则「新模型」）、思考/上下文摘要、展开箭头、删除。
  - 展开后 `ModelDraftFields`：模型 ID、支持思考；思考等级；高级折叠（上下文、输出、请求映射）。
- `CustomProviderForm`：首行默认展开；新增行默认展开；删除至少保留一行。
- **验收**：首屏不再出现请求映射；模型基础字段优先。
- **验证**：渲染测试；`e2e-provider` 展开模型行后填写。

### P12-3 Provider 编辑器

- `ApiKeyField`（新增组件内）：
  - `saved`：只读 `••••••••` + 更换（pencil）+ 清除（trash）。
  - 编辑态：密码框 + 眼睛显示/隐藏。
  - 清除暂存：提示「保存后清除」+ 撤销；输入新 Key 自动取消清除。
- `ProviderEditor`：
  - 页头显示名称 + providerId 小字。
  - 模板 Provider：名称/Base URL 收进「高级设置」，协议只读展示。
  - 自定义 Provider：名称/协议/Base URL 常驻。
  - 模型行折叠：启用复选框、ID、摘要、测试、展开、删除；展开后保存/取消。
  - 删除 Provider 放在底部危险区，二次确认。
- `providers.ts`：`buildProviderOverlay` 支持 `clearApiKey`（删除 access.apiKey，保留 access.type / apiKeyManagementUrl）。
- **验收**：Key 状态可辨认；模板协议不可改；模型行折叠；保存/取消不丢草稿或明确丢弃。
- **验证**：`providers.test.ts`、`ProviderForms.test.tsx`、`e2e-provider`。

### P12-4 样式与可访问性

- `styles-provider-config.css`：
  - 模板摘要卡、Key 掩码行、折叠模型行、高级折叠、单展开行状态。
  - 保持既有 token/圆角/边框；复选框显式复位（EXP-0062）。
- 可访问性：`aria-expanded`、`aria-invalid`、错误 `role="alert"`、图标按钮 `aria-label`。
- **验收**：1280 与 768 宽度无横向溢出；键盘可展开/收起/提交。
- **验证**：`e2e-provider` 无横向溢出断言；视觉回归。

### P12-5 回归与收口

- 单测：`providers.test.ts`、`ProviderForms.test.tsx`、`providerPresets.test.ts`；更新 `version.test.ts` 阶段文案。
- E2E：
  - `e2e-provider`：模板创建（选择模板 + Key + 高级折叠）、自定义创建（模型行展开）、编辑（Key 掩码/更换、模型折叠、测试连接）。
  - `e2e-ux`：导航/模板选择/摘要/无账户行/版本 0.12.0。
  - `e2e-smoke`：添加表单仍可加载模板。
  - 视觉：`e2e-visual` 基线（如受设置页无视觉目标影响则无变化）。
- 桌面：`build-desktop.sh` + `test-desktop.sh` 四项。
- 文档：`docs/phase-12-gate.md`、`progress/handoff-phase-12.md`、`experience/log.md`（EXP-0064…）、`progress/dogfooding.md`（DF-030…）、status/roadmap/README/AGENTS。
- **验收**：全量回归绿；Gate 自评分；合并 `main`，tag `p12-done` / `phase-12-done` / `v0.12.0`。

## 3. 风险与应对

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 过滤账户 Provider 后用户以为账户模型丢失 | 误解 | 列表页脚一句「账户/内置 Provider 不在此管理」；模型下拉不受影响 |
| 模板 Provider 只读协议与既有数据冲突 | 编辑受限 | 自定义 Provider 仍可改协议；模板协议本来由模板决定 |
| 清除 Key 后 Provider 不可执行 | 模型消失 | 清除前提示；保存后徽标显示「Key 未配置 / 不可用」 |
| 模型行折叠导致 E2E 选择器失效 | 回归失败 | 同步更新 `e2e-provider` / `e2e-ux`；保留稳定 class |
| 模板下拉替代卡片后视觉信息变少 | 选择困难 | 选项带厂商/套餐/模型数；选中摘要补齐端点与模型预览 |
| 已保存 Key 无真实掩码 | 安全/一致 | 固定 8 个点，不读取、不回显完整 Key |

## 4. 交付物

- 代码：`workbench/apps/dcode-ui/src/zcode/providers.ts`、`providerPresets.ts`、`app/SettingsPanel.tsx`、`app/ProviderForms.tsx`、`components/Icon.tsx`、`styles-provider-config.css`。
- 测试：`providers.test.ts`、`ProviderForms.test.tsx`、`providerPresets.test.ts`、`scripts/e2e-provider.mjs`、`scripts/e2e-ux.mjs`。
- 文档：审计、计划、Gate、交接单、experience、dogfooding、status/roadmap/README/AGENTS。
- 版本：`0.12.0`；tag `p12-start` / `p12-done` / `phase-12-done` / `v0.12.0`。
