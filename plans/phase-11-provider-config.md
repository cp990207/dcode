# Phase 11：Provider 自由配置与桌面主题（2026-12-04）

> 目标：让“第一次打开、没有任何 Provider”的用户能进入应用并自由配置任意 OpenAI / Anthropic 兼容端点；补齐模型名、思考能力/等级、协议、Provider 编辑与连接测试；让桌面原生菜单栏/标题栏跟随亮暗主题并在重启后保持。
> 分支：`phase/11-provider`（基于 `main`，tag `p11-start`）。
> 审计：[docs/research/provider-config-2026-12.md](../docs/research/provider-config-2026-12.md)。
> 证据：`artifacts/p11/`（gitignored）。
> 进度（2026-12-04）：已收口。P11-1…P11-4 完成；**331 单测**；`e2e-provider` PASS（空数据首连 1.4s、自定义端点对话、测试连接、模型编辑）；smoke/UX/韧性/视觉 52 PASS；桌面 4/4；启动/数据/边界/doctor 全绿；tag `p11-done` / `phase-11-done` / `v0.11.0`。

## 0. 目标与验收（用户可感知）

**G1 首次启动可用**

- 全新数据目录、没有任何 Provider 时，UI 10 秒内进入“已连接”，不再出现 8–10 秒一轮的“重连中”。
- 主区域显示明确提示：“还没有可用的模型 Provider”，并提供“配置 Provider”入口。
- 设置页在无 Provider 时也能加载内置模板（34 个）；模板暂时为空时仍可自定义创建。

**G2 任意端点可配置**

- 不选模板也能创建 Provider：名称、协议（OpenAI Chat Completions / OpenAI Responses / Anthropic Messages）、Base URL、API Key（可空）、至少一个模型 ID。
- 每个模型可设置：是否支持思考、思考等级、上下文窗口、最大输出 tokens、思考请求映射（高级）。
- 保存后无需重启 Server，模型下拉可见；新建会话可发送消息。

**G3 Provider 可维护**

- 已有 Provider 可改名称、协议、Base URL、Key；可添加/删除模型；可改模型思考配置；可测试模型连通性。
- 模板/内置模型可覆盖思考配置，但不可删除；个人模型可删除。

**G4 桌面外观一致**

- 亮色应用主题下，Windows 菜单栏/标题栏为亮色；暗色主题下为暗色；切换立即生效。
- 桌面重启后保持上次主题（不再因随机端口丢失 localStorage）。
- 暗色启动无亮色闪屏。

**G5 回归**

- 单测、`e2e-smoke`、`e2e-ux`、新增 `e2e-provider`、`e2e-resilience`、视觉基线、桌面四项、启动/数据/核心边界/doctor 全绿；核心零修改。

## 1. 范围与非目标

**范围内**

- 会话初始化与连接解耦；无 Provider 首次启动 CTA。
- 自定义 Provider 创建（无模板）；模型列表编辑；思考配置；协议与 URL。
- Provider 编辑、模型增删、测试连接、删除 Provider（个人 Provider）。
- 桌面 `nativeTheme` 同步 + 主题持久化 + 窗口背景。
- 单测、E2E、视觉基线、文档、Gate、experience/dogfooding。

**非目标**

- 不修改 ZCode 核心、V4 协议或 Server API；只使用现有 `providerSettingsService`。
- 不支持 Gemini（ZCode 协议枚举没有；不新增）。
- 不实现模型自动发现 / `GET /models`（无对应 RPC；避免浏览器 CORS）。
- 不实现模型显示名（ZCode 模型配置无 `name` 字段）。
- 不引入系统凭据库；Key 仍写入 gitignored 的 `provider_config.json`，UI 不回显。
- 不做拖拽排序、多 Provider 批量操作、导入/导出。
- 不自绘标题栏；保留标准 Windows 边框与原生菜单。
- 不改变 Web 端主题行为（localStorage 仍有效）。

## 2. 任务拆分

### P11-0 审计、计划与基线

- 复核桌面日志、打包 Server RPC、DSH Provider 设置页、Electron 菜单主题。
- 落库审计与计划；更新 `plans/roadmap.md`、`progress/status.md`、`AGENTS.md`、`README.md` 的阶段口径。
- 建立分支 `phase/11-provider`，tag `p11-start`；版本 `0.11.0`。
- **验收**：审计含根因证据、DSH 对照、任务映射；计划含目标、验收、非目标、回滚。
- **验证**：文档 review；`git status` 干净后提交。

### P11-1 连接与设置解耦（P0 修复）

#### P11-1.1 会话初始化失败不阻断连接

- `connection.ts`：
  - `open()` 中 `restoreSession/createSession` 包 try/catch；失败时记录 `sessionBootstrapError`，清理半成品 `sessionId`/订阅，但继续完成 `open()`。
  - `attemptConnect` 在 `open()` 成功后仍发 `connected`；错误通过新回调 `onSessionError` 通知，不进入重连。
  - 新增 `ensureSession()`：无有效会话时尝试恢复/创建；成功后清空错误并 `onView`。
  - `createSession()` 失败时回滚 `sessionId`、`view.sessionId` 与 `removeStoredSessionId()`，避免“假会话”。
- `useZCodeSession.ts`：新增 `sessionError`、`retrySession`；连接成功时清空；暴露给 App。
- `App.tsx`：
  - 无会话/有 `sessionError` 时主区域显示 CTA：“配置 Provider” → 设置页；若已有模型则“重试创建会话”。
  - Provider 创建/保存成功后调用 `retrySession()`；失败保留错误提示。
- **验收**：空数据目录启动 → `connected`；设置页可加载模板；不再出现重连循环。
- **验证**：新增 `e2e-provider`（空 Provider 启动）；连接纯逻辑单测；现有 `e2e-resilience` 不回归。
- **回滚**：恢复 `open()` 抛错行为（不推荐）；CTA 隐藏。

#### P11-1.2 设置页不依赖“已连接”状态

- `App.tsx`：设置页打开时即使 `status !== "connected"` 也尝试加载 Provider 数据；失败展示错误与“重试”。
- `SettingsPanel`：加载中显示“正在加载模板…”；空模板显示“未加载到内置模板，可直接自定义创建”。
- **验收**：连接异常时设置页仍可看到错误与重试；加载中不出现“全部模板（0）”误导。
- **验证**：E2E 断言加载态/空态文案；单测静态渲染。

### P11-2 自定义 Provider（无模板）

#### P11-2.1 纯逻辑模块

- 新增 `zcode/customProvider.ts`：
  - `CUSTOM_PROTOCOLS`：三个协议、标签、URL placeholder、默认思考映射。
  - `THINKING_PRESETS`：OpenAI effort / OpenAI reasoning_effort / Anthropic thinking+effort / Anthropic adaptive+effort / 仅开关 / 自定义。
  - `parseThinkingLevels(text)`：逗号/空格分隔、去重、保序、去空。
  - `buildCustomProviderConfig(draft)`：`access`（Key 可空）+ `api` + `visibility`；不写 `personalModelIds`。
  - `buildProviderModelInput(draft)`：模型 `properties.contextWindow`、`optionSpecs.reasoningLevel`、`optionSpecs.maxOutputTokens`。
  - `validateCustomProvider(draft)`：名称、URL、协议、模型 ID 唯一/非空、思考等级、数值。
- **验收**：任意 URL/Key/模型名可生成合法配置；Key 空不报错；思考关闭时生成 `values:["disabled"]`。
- **验证**：`customProvider.test.ts` 覆盖协议、URL、Key 空、模型重复、思考映射、数值边界。

#### P11-2.2 创建 UI

- `SettingsPanel` 添加模式切换：
  - “常用模板”（现有卡片 + 全部模板）。
  - “自定义 Provider”（默认在模板为空时选中）。
- 自定义表单字段：
  - 名称（可选，默认“自定义 Provider”）
  - 协议 select（三个）
  - Base URL（协议 placeholder；必填）
  - API Key（可选；`type=password`；提示本地端点可空）
  - 模型列表（动态行，至少一个）：模型 ID、思考开关、等级输入/预设 chips、上下文窗口、最大输出、高级映射 JSON。
- 提交：
  - `createPersonalProvider`（无 templateId，不写 personalModelIds）。
  - 逐个 `addPersonalModel`（`useRecommendedConfig=true`，稀疏 config）。
  - 任一步失败：保留表单、显示失败模型 ID 与原因；Provider 已创建时提示“已创建但模型未全部添加，可在列表中继续编辑”。
  - 成功后关闭表单、刷新 Provider、自动 `retrySession()`。
- **验收**：不选模板可创建；模型下拉出现；可发消息；模板为空也可用。
- **验证**：`e2e-provider` 从空数据创建并发送；`SettingsPanel` 静态渲染测试。

### P11-3 模型与 Provider 编辑

#### P11-3.1 RPC 包装

- `connection.ts` 新增：
  - `createCustomProvider(input)`：创建 + 加模型；返回 `{view, providerId, modelErrors}`。
  - `addProviderModel(providerId, modelId, config)`。
  - `saveProviderModel(providerId, originalModelId, nextModelId, config, basedOnRevision)`。
  - `deleteProviderModel(providerId, modelId)`。
  - `setProviderModelEnabled(providerId, modelId, enabled)`。
  - `deleteProvider(providerId)`。
  - `testProviderModel(workspacePath, providerId, modelId)`。
- `useZCodeSession.ts` 暴露对应回调；操作后更新 `providerSettings` 与模型列表。
- **验收**：所有操作走现有 RPC；失败信息可读；不需要重启。
- **验证**：单测配置构建；E2E 编辑路径。

#### P11-3.2 编辑 UI

- `ProviderEditor` 扩展：
  - 名称、协议、Base URL、Key（留空保留；显示是否已配置）。
  - 模型列表：每个模型一行摘要（ID、思考等级、上下文）；展开编辑思考开关/等级/上下文/最大输出/高级映射；保存/删除。
  - 内置模型标记“模板模型”，不可删除；个人模型可删除。
  - “添加模型”内联表单。
  - “测试连接”按钮（仅已保存模型）；显示成功/失败原因与耗时。
  - “删除 Provider”仅个人 Provider，二次确认。
- 修复 `buildProviderOverlay`：保留 `access.type`（`zhipu-coding-plan-api-key` 不再被降级）；支持协议变更与名称变更。
- **验收**：改 URL/Key/协议/模型后模型下拉更新；测试连接有明确结果；删除后列表移除。
- **验证**：`providers.test.ts` 覆盖 overlay 保留 access、协议变更；`e2e-provider` 覆盖编辑与测试连接失败提示。

### P11-4 桌面主题同步与持久化

#### P11-4.1 主进程

- 新增 `workbench/apps/dcode-desktop/src/themeState.ts`：
  - `readTheme(userData)` / `writeTheme(userData, theme)`，容错默认 `light`。
- `main.ts`：
  - 启动时读取主题，`nativeTheme.themeSource = saved`，再创建窗口。
  - `BrowserWindow.backgroundColor` 按主题取 `#f6f5f2` / `#141517`。
  - `ipcMain.on("dcode:set-theme")`：校验 `event.sender === mainWindow.webContents`、主 frame、值合法；设置 `nativeTheme.themeSource`、写文件、更新背景。
  - `nativeTheme.on("updated")` 更新背景（为未来 system 模式留口）。
- `preload.ts`：暴露 `initialTheme`（来自 `additionalArguments`）与 `setThemeSource(source)`。
- `main.ts` 创建窗口时传 `additionalArguments: ["--dcode-theme=<saved>"]`。
- **验收**：主进程启动即使用上次主题；切换立即影响原生 chrome；无 IPC 越权。
- **验证**：`themeState` 单测；桌面 `--smoke` 输出主题字段。

#### P11-4.2 渲染进程

- `main.tsx`：初始主题优先 `window.dcodeDesktop?.initialTheme`，其次 localStorage，默认 light；设置 `data-theme` 后调用 `setThemeSource`。
- `App.tsx`：主题 `useLayoutEffect` 中调用 `setThemeSource`；保持 localStorage（Web 端）。
- `vite-env.d.ts`：补 `initialTheme` / `setThemeSource`。
- **验收**：桌面重启保持主题；亮暗切换后菜单栏/标题栏同步；Web 端无影响。
- **验证**：`e2e-visual` 不受影响；桌面 lifecycle/package 烟测断言主题字段。
- **回滚**：移除 IPC 与 themeState，恢复 `nativeTheme` 默认；UI 仍可用。

### P11-5 回归与收口

- 单测：新增 `customProvider.test.ts`、`providers.test.ts` 扩展、`themeState.test.ts`。
- E2E：
  - 新增 `scripts/e2e-provider.mjs/.sh`：空数据启动 → connected → 设置模板 34 → 自定义创建 → 发消息 → 编辑模型 → 测试连接失败提示。
  - `e2e-ux.mjs`：更新 Provider 卡片断言；新增自定义模式/模型行断言；连接无 Provider 时不出现“重连中”。
  - `e2e-visual.mjs`：新增 `provider-custom` 目标；视觉基线更新。
- 桌面：`build-desktop.sh`、`test-desktop.sh` 四项；烟测断言主题。
- 文档：`docs/phase-11-gate.md`、`progress/handoff-phase-11.md`、`experience/log.md`（EXP-0059/0060）、`progress/dogfooding.md`（DF-023/024/025）、status/roadmap/README/runbook/desktop-runbook/AGENTS。
- **验收**：全量回归绿；Gate 自评分；合并 `main`，tag `p11-done` / `phase-11-done` / `v0.11.0`。

## 3. 风险与应对

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| `createSession` 失败被吞掉，用户不知道会话不可用 | 无法发消息 | CTA + `sessionError` 横幅；发送仍返回原始错误 |
| 自定义 Provider 的模型 config 不满足手册 schema | 添加模型失败 | 使用 `useRecommendedConfig=true` + 稀疏 config；先 RPC 探针验证 |
| 思考映射写错导致请求 400 | 模型调用失败 | 协议默认映射 + 高级 JSON 编辑 + 测试连接；文档给出示例 |
| Key 为空导致 Provider 不可执行 | 模型不出现在下拉 | UI 显示“未配置 Key”；允许本地端点空 Key，错误在测试/发送时可见 |
| 桌面 IPC 被任意页面调用 | 安全问题 | 校验 sender、主 frame、值枚举 |
| 主题持久化与 UI localStorage 冲突 | 启动主题不一致 | 桌面以 `initialTheme` 为准；Web 仍用 localStorage |
| 视觉基线因新表单变化 | 回归失败 | 仅新增目标/更新受影响目标；不改变既有布局 |

## 4. 交付物

- 代码：`workbench/apps/dcode-ui/src/zcode/customProvider.ts`、`connection.ts`、`useZCodeSession.ts`、`SettingsPanel.tsx`、`providerPresets.ts`、`providers.ts`、`main.tsx`、`App.tsx`、样式；`workbench/apps/dcode-desktop/src/{main,preload,themeState}.ts`。
- 测试：单测、`scripts/e2e-provider.*`、`e2e-ux` 扩展、视觉基线、桌面烟测。
- 文档：审计、计划、Gate、交接单、experience、dogfooding、status/roadmap/README/runbook。
- 版本：`0.11.0`；tag `p11-start` / `p11-done` / `phase-11-done` / `v0.11.0`。
