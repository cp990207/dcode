# Provider 自由配置与桌面外观审计（2026-12-04）

> 触发：第六轮试用反馈——桌面端无法设置模型 Provider、模板列表为空；希望不依赖模板，自由填写 URL / Key / 模型名 / 是否支持思考 / 思考等级 / OpenAI 或 Anthropic 协议；桌面菜单栏在亮暗两种主题下都是深色。
> 结论先行：**不是模板数据缺失，而是“没有 Provider → 建会话失败 → 永久重连 → 设置页不加载 Provider 数据”的鸡生蛋死锁**；同时 UI 只支持“模板 + Key”创建，编辑只覆盖 Key/Base URL；桌面原生菜单栏从未同步 `nativeTheme`。
> 关联计划：[plans/phase-11-provider-config.md](../../plans/phase-11-provider-config.md)。

## 1. 取证方法与证据

- 用户桌面数据：`%APPDATA%/dcode/zcode-data/.zcode/v2/provider_config.json` 的 `providerRules` 为空（未写入任何 Provider）。
- 用户桌面日志：`%APPDATA%/dcode/logs/server.log` 在 11:15 前后每 8–10 秒重复：
  - `rpc:register channel "provider-settings"`（每次重连都会重新注册）
  - `sendConversationCommandV4 FAIL ... 当前没有可用的模型供应商和模型，请先登录或配置 API Key。`
  - `code: 'ZCODE_AGENT_PROVIDER_NOT_READY'`、`providerCount: 0`
- 用打包产物 `release/win-unpacked/resources` 单独启动 Server，RPC 调用 `providerSettingsService.getView()`：**返回 34 个内置模板、6 个 Provider**。说明模板与打包资源正常。
- 用同一 Server 打开 UI：界面显示“重连中 3/8”；打开设置 → 添加 Provider，显示“全部模板（0）”。与用户现象一致。
- 剩下的差异是工作区路径；改为绝对路径后，UI 仍因 `createSession` 失败进入重连。与用户桌面（绝对路径）日志一致。

## 2. 根因：没有 Provider 时永远到不了 connected

调用链：

1. `ZCodeSessionClient.open()` 在完成项目/订阅后，执行：
   ```ts
   if (!(await this.restoreSession())) {
     await this.createSession();
   }
   ```
   （`workbench/apps/dcode-ui/src/zcode/connection.ts:192-194`）
2. `createSession()` 发送 `createSession` 命令；没有 Provider 时 Server 返回 `ZCODE_AGENT_PROVIDER_NOT_READY`，客户端抛出（`connection.ts:359-369`）。
3. `open()` 抛出 → `attemptConnect()` 捕获 → 进入指数退避重连（`connection.ts:148-165`）→ 下一次 `open()` 再次建会话失败。形成 8–10 秒一轮的永久重连。
4. `connected` 事件永远不会发出；而设置页加载 Provider 数据的副作用是：
   ```ts
   if (tab === "settings" && connected) void refreshProviderSettings();
   ```
   （`workbench/apps/dcode-ui/src/app/App.tsx:450`）
   因此 `providerSettings` 一直为空，`templates = []`，模板卡片与“全部模板”都是 0。
5. 用户无法在 UI 里创建第一个 Provider，因为创建表单本身依赖模板列表；即使模板列表正常，提交还要求 `templateId` 与 API Key（`SettingsPanel.tsx:512-514`）。

**结论**：Provider 配置入口被会话初始化绑定，形成“先有模型才能连上，先连上才能配模型”的死锁。这是 P0 级首次启动阻断，也是“模板为空”的直接原因。

## 3. 当前 Provider UI 能力缺口

| 能力 | 当前实现 | 缺口 |
| --- | --- | --- |
| 无模板创建 | 只能从 `providerTemplates` 选模板 | 模板为空时完全不可用；无法配置中转/本地/自建端点 |
| URL | 仅模板已有 `api.type` 时可覆盖 | 无模板时不能填；不能选协议 |
| Key | 创建时必填；编辑留空保留 | 本地无鉴权端点不能留空；不能清除；无格式校验 |
| 协议 | 继承模板；编辑不暴露 | 不能选 `openai-chat-completions` / `openai-responses` / `anthropic-messages` |
| 模型名 | 模板 `builtinModelIds` 决定 | 不能添加/删除/重命名模型 |
| 思考支持 | 只能消费内置 `reasoningLevel` | 不能开关、不能选等级、不能改请求映射 |
| 上下文/输出上限 | 后端支持 | UI 未暴露 |
| 测试连接 | 后端 `testModelConnectivity` 已存在 | UI 未暴露 |
| 删除 Provider | 后端 `deletePersonalProvider` 已存在 | UI 未暴露 |

关键文件：

- `workbench/apps/dcode-ui/src/app/SettingsPanel.tsx:342-502`：模板唯一创建表单。
- `workbench/apps/dcode-ui/src/app/SettingsPanel.tsx:275-340`：编辑仅 Key / Base URL。
- `workbench/apps/dcode-ui/src/zcode/providers.ts:31-33`：API Key 必填；`:45-50`：无 `api.type` 拒绝覆盖 URL；`:58-83`：overlay 只处理 Key/URL；`:75` 编辑时把 access 类型硬编码为 `api-key`（会降级 GLM 套餐）。
- `workbench/apps/dcode-ui/src/zcode/connection.ts:476-503`：只包装了 `getView` / `createPersonalProvider` / `savePersonalProviderOverlay`。
- 后端实际能力（只读参考）：
  - `references/zcode/packages/provider/src/facades.ts:49-54`：`createPersonalProvider` 的 `templateId` 可选。
  - 同文件 `:68-96`：`addPersonalModel`、`savePersonalModelDraft`、`deletePersonalModel`、`setPersonalModelEnabled`。
  - `references/zcode/packages/services/src/model-provider/providerFacadeServices.ts:47-63`：`testModelConnectivity`。
  - `references/zcode/packages/provider/src/config/provider-data-schema.ts:4-8`：协议枚举为 `anthropic-messages` / `openai-chat-completions` / `openai-responses`。
  - `references/zcode/packages/shared/src/model-config.ts:71-115`：`properties.contextWindow`、`optionSpecs.reasoningLevel.values/map`、`optionSpecs.maxOutputTokens.max`。

## 4. DSH 对照（references/dsh）

DSH 的 Models 设置页由 `packages/client/ui-settings-models` 实现，关键模式：

1. **一个 Add，两种模式**：`catalog`（目录内 Provider）与 `custom`（自定义模型 API）用分段控件切换；自定义模式在 `llm-pi-ai` 命名空间挂载且声明协议时可用。
2. **自定义 Provider 字段**：Provider ID（永久、正则校验）、显示名、协议、Base URL、API Key（多数协议可空）、模型列表（至少一个）。
3. **模型行**：ID、显示名、上下文窗口、最大输出、输入模态、思考等级；折叠一行摘要，展开编辑；支持增删与拖拽排序。
4. **思考是模型级能力**：开关 + 等级 → wire value 映射；关闭时不发送参数；协议限制由适配器 schema 驱动。
5. **测试/发现**：`Fetch models` 用当前未保存的 URL/协议/Key 探测，不写入；失败显示在 Models 标题下。
6. **Key 只写不读**：设置只存凭据引用，UI 只显示 masked preview；Replace/Clear 显式操作。
7. **协议默认 URL 只做 placeholder**：切换协议不覆盖用户已输入的 URL。

对 dcode 的可迁移点（受 ZCode schema 限制）：

- 自定义 Provider + 协议选择 + Base URL + 可选 Key + 模型列表（必须）。
- 模型级思考开关/等级（必须）。
- 测试连接（用后端 `testModelConnectivity`，必须可选）。
- Provider 编辑与模型增删（必须）。
- 不支持：模型显示名（ZCode 模型配置无 `name` 字段）、模型发现（无对应 RPC）、拖拽排序（优先级低）、凭据保险库（ZCode 密钥在 provider config 内）。

## 5. 桌面菜单栏/标题栏深色

现状：

- 桌面窗口使用标准 Windows 边框 + 原生应用菜单：`Menu.setApplicationMenu(...)`（`workbench/apps/dcode-desktop/src/main.ts:47-114`）。
- 从未设置 `nativeTheme.themeSource`；默认 `"system"`，所以菜单栏与标题栏跟随 Windows 应用模式。
- UI 主题是独立的 `data-theme`，只改网页内容（`App.tsx:299-319`）；没有 IPC 通知主进程。
- 因此 Windows 处于深色应用模式时，UI 切到亮色，菜单栏/标题栏仍是深色；切到暗色则一致。用户看到的“两种主题都深色”就是该组合。
- 额外问题：桌面 Server 每次随机端口（`serverProcess.ts:30-40,114-117`），origin 变化导致 `localStorage["dcode-theme"]` 每次启动丢失；桌面端实际上每次启动都回到亮色。
- `backgroundColor` 固定 `#f6f5f2`（`main.ts:147`），暗色启动时页面加载前会闪白。

修复方向：

- `main.ts` 读取/保存 `userData/theme.json`；启动时先 `nativeTheme.themeSource = saved`，再创建窗口；`backgroundColor` 按主题取值。
- 新增 `dcode:set-theme` IPC（校验 sender/frame/value）；主进程设置 `nativeTheme.themeSource` 并更新窗口背景。
- `preload.ts` 暴露 `initialTheme` 与 `setThemeSource`；`main.tsx` / `App.tsx` 在应用主题时上报。
- `--smoke` 输出 `themeSource` / `shouldUseDarkColors` / `uiTheme`，供桌面脚本断言。
- 不引入自绘标题栏；Electron 44 的 `nativeTheme` 已同时驱动菜单栏与标准标题栏。

## 6. 结论与任务映射

| 问题 | 根因 | 任务 |
| --- | --- | --- |
| 首次启动无法配 Provider / 模板为空 | 建会话失败导致永久重连，设置页数据被 `connected` 门控 | P11-1 |
| 无模板不能配 Provider | UI 只支持模板创建 | P11-2 |
| 不能设模型名/思考/协议 | UI 未暴露后端模型配置 | P11-2/P11-3 |
| 不能改已有 Provider / 不能测连接 | UI 只包了 3 个 RPC | P11-3 |
| 菜单栏亮色下仍深色 | 未同步 `nativeTheme` | P11-4 |
| 桌面主题每次重启丢失 | 随机端口导致 localStorage origin 变化 | P11-4 |

## 7. 实施结果（2026-12-04）

- P0 死锁已修复：`open()` 不再因 `createSession` 失败进入重连；设置页去 `connected` 门控；无会话时显示配置入口；配置 Provider 后 `ensureSession()` 原地补建。`e2e-provider` 空数据首连 1.4s，等待 3s 无重连。
- DSH 模式已迁移（受 ZCode schema 限制）：
  - 模板 / 自定义双模式；自定义协议三选一、Base URL、可空 Key、动态模型列表；
  - 模型级思考开关、等级列表、请求映射预设/自定义、上下文窗口、最大输出；
  - Provider 名称/协议/URL/Key 编辑、模型增删启停、测试连接、删除 Provider；
  - Key 只写不读，UI 不回显；空 Key 明确标记“不可执行”。
- 未迁移：模型显示名、模型发现、拖拽排序、系统凭据库（ZCode 无对应字段/RPC；Key 仍在 gitignored `provider_config.json`）。
- 新增回归：`scripts/e2e-provider.mjs/.sh`（空数据首启 → 34 模板 → 自定义端点 → 对话 → 测试连接成功/失败 → 模型编辑/增删 → 落盘校验）。
- 桌面主题：`nativeTheme.themeSource` + `userData/theme.json` + `dcode:get-theme`/`dcode:set-theme` IPC；打包烟测预置 dark 并断言原生/UI 一致；另跑一次空 profile 断言仍能 connected。
