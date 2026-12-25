# dcode 对话模式调研与现状核对

2026-12-24 · dcode 评审基线 `main@4e4be9a`，产品 `0.19.0` · DSH 核对 `dsh-v0.4.0-alpha.1` @ `e018ed8b99eca2bef24dcd5299146e4e9ab002c4`（2026-12-23） · 静态代码、公开接口文档与既有测试核对；实现后完成最小真实模型请求，真实搜索因本机无合格厂商凭据保持待验。

## 设计起点

用户希望像在网页聊天框里一样直接提问，尤其想了解实时信息。判断设计是否成立，先试三句话。“这周六，云城有哪些展览开到晚上？”需要带日期搜索。“哪一场需要预约？”需要理解上一轮的场馆。“把刚才的安排缩成一条微信。”只需改写已有信息。城市、场馆和时间均为演示数据。

Phase 26.3 的三栏密度和本地草稿可以直接沿用。最值得新增的界面只有按日期排列的历史、联网选择、回答中的引用和按需打开的来源面板。搜索对话只查本地记录，搜索网页才把检索词交给外部服务。

## 从现有代码查到的约束

下表路径相对仓库。UI 指 `workbench/apps/dcode-ui/src/`，桌面指 `workbench/apps/dcode-desktop/src/`。

| 位置 | 当前行为 | 开发影响 |
| --- | --- | --- |
| UI `app/ModeRail.tsx`、`app/modeState.ts`、`app/useModeState.ts` | 已有 `code/chat/work`、Ctrl+2 提示、独立查询/折叠、三元组草稿及 250ms 保存 | 保持 `dcode-mode-state:v1`，只扩展对话会话标识。模式 `chat` 和 Code 画布的 `tab="chat"` 是两个维度 |
| UI `app/App.tsx` 的 `draftSessionId`、`ModeSidebar`、`UnsupportedModeView`、`unsupportedMode` | 非 Code 草稿一律落在 `new`，中心是不可发送的占位页 | 对话单独分支，保留工作占位与 Code 发送前的模式守卫。通过历史 ID 切换草稿 |
| 同文件 `requestNewSession`、全局快捷键、`runCommand`、`openDetails` | 非 Code 下有的路径清空草稿，有的路径切回 Code。命令面板还列 Code 会话 | 按模式分发按钮、快捷键、命令和历史结果。来源单独维护选中轮次，不能调用会切模式的 `openDetails` |
| UI `app/useZCodeSession.ts`、`zcode/connection.ts` 的 `ensureProject`、`bootstrapSession` | 顶层 hook 就绪后自动连接项目、订阅、恢复或创建会话。添加 Provider/模型后还会 `ensureSession()` | 冷启动直达对话时需要延迟 Code 初始化。已启动的 Code 保留连接与待确认提示。对话配置模型时避免触发建会话副作用 |
| UI `app/App.tsx` 的错误横幅与 `mode-statusbar`、桌面 `main.ts` 的 `waitForUiConnection` | 非 Code 仍显示 Code 的连接状态，启动页轮询 `.conn-state.connected` 最多 30 秒 | 区分“界面可用”“模型可用”“搜索已配置”。冷启动对话应按本地历史和输入框就绪收起启动页。Code 连接失败不覆盖对话 |
| 桌面 `uiStorage.ts`、`dcode-runtime-env.mjs` | 同步 UI 存储单值上限 256 KiB，端口随机，已有隔离的 Provider 配置路径 | 完整历史另存桌面用户数据目录，避免将消息流同步写回布局。不得以当前项目、端口或真实 HOME 作历史键 |
| UI `zcode/providerPresets.ts`、`zcode/customProvider.ts`、`zcode/connection.ts` | 模板有套餐/按量差别，支持配置三类协议。设置使用 `providerSettingsService` | 复用已授权个人模型配置和脱敏视图，单独选择聊天模型。协议可配置不代表支持普通对话、原生搜索或有套餐权益 |
| UI `markdown/MarkdownView.tsx`、`markdown/parse.ts`、`components/OverlayPortal.tsx` | Markdown 按节点渲染，已有代码块、链接、浮层 | 只在对话正文解析受信来源编号，跳过代码和链接。复用弹层定位、主题、焦点管理 |
| `scripts/e2e-ux/redesign.mjs`、`scripts/e2e-ux/workspace-session.mjs`、`experience/log.md` 的 EXP-0112 | 已验证跨模式草稿、设置返回、工作禁发、Code 后台运行、非 Code 无 Code Composer | 迁移占位页选择器，同时增加实际命令计数和网络断言，避免只删旧检查 |

## DSH 最新实现核对

[dsh-v0.4.0-alpha.1](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.0-alpha.1) 的标签对象已核实为 [`e018ed8b99eca2bef24dcd5299146e4e9ab002c4`](https://github.com/deepseek-ai/deepseek-harness/commit/e018ed8b99eca2bef24dcd5299146e4e9ab002c4)，提交时间 2026-12-23。本地 `references/dsh` 仍为 2026-12-14 的 `bb6cdc38265d`；本轮只读核对该标签的源码与包文档，未更新或修改 `references/`。

| 主题 | 最新实现与发现 | dcode 决策 |
| --- | --- | --- |
| 聊天宿主 | `ui-chat` 渲染已记录的 Session 对话节点、历史图片、操作与滚动状态，包文档明确其不组装或修改模型请求；未提供可直接复用的无工作区独立聊天后端 | **回避**：不复制 DSH 的 Session/Agent 生命周期；dcode 使用独立 `ChatService`，只借鉴交互与展示契约 |
| 检索缝 | `ctx.web` 将搜索/抓取封装为可替换 provider，提供显式选择、唯一可用 provider 自动选择、`listProviders()`、`searchReady()`、稳定 `WebError` 与 `AbortSignal` 取消 | **采用**：独立 `SearchAdapter`、规范化来源 DTO、显式服务选择、稳定错误码和取消传播；不引入 Cordis 运行时 |
| DeepSeek 直连 provider | `deepseek-search-api` 每次搜索只发一个直接请求，不消耗辅助模型 token；发送 `query/count/need_content`，可附最多 128 字符的 `ori_question`；将 `snippet` 作为展示摘要、`summary` 作为模型证据、`date` 映射为发布时间；拒绝重定向，不自动重试或切换 provider | **采用**：默认 DeepSeek Search API、直接结构化检索、来源快照和禁止静默回退 |
| 设置与凭据 | 设置页分别选择 Search/Fetch provider；DeepSeek API 的 `count` 为 1–50、默认 10，计费方式为 `auto/account/api-key`；端点与 Key 环境变量引用仅由 YAML 配置，读取有代际守卫，保存先写 provider 配置再写选择 | **适配**：dcode 不采用跨厂商自动计费回退；按服务独立保存厂商绑定 Key（`safeStorage` 密文），旧版 Provider 引用仅作兼容回退。默认优先 DeepSeek，不把模型 Key 默认转给搜索 |
| 模型工具层 | `web_search` 支持多查询并发、按 URL 去重、轮询合并和结果上限，并向模型声明外部内容不可信；任一查询失败会使整批失败并丢弃成功结果。`web_fetch` 可访问任意 HTTP(S) 目标，官方说明明确其默认不审批且可到达内网 | **适配/回避**：dcode 由本地编排器控制每轮 1–2 次查询，保留已成功证据并标注缺口；首版不注册通用搜索/抓取工具，不自动访问结果 URL、远程图标或图片 |
| 限速 | DSH 该版本仍将 `searchRequestsPerSecond` 默认设为 5，并按单进程实例窗口节流；其文档称之为账号 5 QPS | **回避**：不把上游默认值当作现行 API 上限。DeepSeek 官方文档已核实为账号维度 100 QPS，dcode 使用可配置、保守的产品侧限流，仍保持每轮 1–2 次查询 |
| 自动选择 | DSH 在未固定 provider 时可优先选择 DeepSeek 模型路由对应的服务；设置页的自动说明是固定文案，环境变量选择不一定可见 | **回避**：dcode 始终显示当前实际服务，默认 DeepSeek 但不静默切换；智谱必须显式选择并重新确认费用与凭据 |

## 搜索 API 已核对契约

以下为公开接口文档核对结果；真实账号权限、返回字段覆盖率、中文召回、时延与账单仍须在 Phase 27.0 用获授权凭据实测，不能用固定夹具代替。

### DeepSeek Search API（默认）

- **端点与认证**：`POST https://api.deepseek.com/v1/tools/search`，`Authorization: Bearer <DeepSeek API Key>`，`Content-Type: application/json`。
- **请求**：`query` 必填，1–10,000 个 Unicode 字符且不能全为空白；`count` 可选，1–50，默认 10；`need_content` 可选，默认 `false`，为 `true` 时才请求页面正文。
- **结果**：`results[]` 已核对 `title`、`url`、`snippet`、`summary`、`content`、`site_name`、`site_icon`、`date`、`authority`，另有 `rerank_score`。`snippet` 适合展示，`summary` 适合作为模型证据，`date` 为 UTC RFC 3339 或未知，`authority` 为 0–4，-1 表示未知。
- **计费与限流**：按每 1,000 次成功请求 **$0.75** 计费；只有产生结果的 HTTP 200 计费，失败、无结果和超时不收费。Search QPS 为账号维度 **100 QPS**，跨该账号所有 API Key 累计。
- **dcode 初始映射**：默认 `count=5`、`need_content=false`；本地生成来源短 ID 并记录检索时间，`snippet` 进来源面板，`summary` 进模型证据，`date` 保留日期/时间精度，`site_name` 与 `authority` 仅作辅助排序。dcode 优先使用用户显式保存的 DeepSeek 独立搜索 Key；没有独立 Key 时才回退到旧版同厂商 Provider 引用，不自动复用对话模型 Key。

官方来源：[Search API 指南](https://api-docs.deepseek.com/guides/search/)、[Search & Fetch 计费](https://api-docs.deepseek.com/quick_start/pricing/)。

### 智谱网络搜索（可选）

- **端点与认证**：`POST https://open.bigmodel.cn/api/paas/v4/web_search`，标准 HTTP Bearer 认证。
- **请求**：`search_query` 必填，最多 70 个字符；`search_engine` 必填，可选 `search_std`、`search_pro`、`search_pro_sogou`、`search_pro_quark`；`count` 默认 10、范围 1–50，Sogou 仅接受 10/20/30/40/50；`content_size` 为 `medium` 或 `high`。另有默认 `false` 的 `search_intent`。
- **结果**：`search_result[]` 字段为 `link`、`title`、`content`、`publish_date`、`media`、`icon`、`refer`。
- **价格与启用条件**：公开接口页未给出可核实的计费与配额，不能假定免费或包含在模型套餐内。只有在用户显式选择、账号权限和计费确认后才启用；优先使用用户显式保存的智谱独立搜索 Key，没有独立 Key 时才回退旧版同厂商 Provider 引用，不转发其他厂商 Key。

官方来源：[智谱网络搜索接口](https://docs.bigmodel.cn/api-reference/工具-api/网络搜索)、[智谱联网搜索指南](https://docs.bigmodel.cn/cn/guide/tools/web-search)。

## 联网的可行路径

- 在固定版本的只读参考中，`references/zcode/apps/zcode-cli/packages/core/src/tool/handlers/websearch.ts` 是 Agent 工具。`packages/adapters/src/model/tool-transform.ts`（相对 `apps/zcode-cli/`）的原生 WebSearch 分支同时检查 Anthropic 类型和 `supportsNativeWebSearch`。其他协议会抛错。不可只根据模型名或旧域名清单点亮按钮。
- `references/zcode/packages/provider-node/src/index.ts` 导出了配置与注册表相关能力。`references/zcode/packages/provider/src/resolver.ts` 序列化的完整注册表可能包含 Key 和自定义请求头。需要在可信进程做白名单投影，仅返回 ID、展示名、能力和可用性。注册表不是已验证的通用对话流接口。
- 首版默认使用 DeepSeek Search API 的独立结构化检索，用户所选对话模型负责组织证据。DeepSeek 与智谱都使用显式、厂商绑定的独立搜索 Key；旧版同厂商 Provider 引用只在没有独立 Key 时兼容回退，不能自动转发。独立 Key 由 `FileSearchCredentialStore` 通过 Electron `safeStorage`（Windows DPAPI）加密写入 `<userData>/chat/search-credentials.json`，`chat/settings.json` 仅存元数据；保存/删除走显式 IPC，Key 不回传渲染进程或日志。安全存储不可用、文件损坏或解密失败时 fail-closed。真实账号权限、返回字段覆盖率、中文召回和耗时仍待实测，不能假定套餐通用或免费。详见 [ADR-013](../adr/ADR-013-standalone-search-credentials.md)。
- 对持续变化的页面，网页发布日期、检索时刻和信息所描述的时间不同。[Tavily 搜索实践](https://docs.tavily.com/documentation/best-practices/best-practices-search)也明确区分发布日期过滤与内容新鲜度。活动看适用日期，新闻看发布时间，价格、比分等缺少数据时点时只说明可核实的范围。首版不依赖第二家服务。
- 独立检索多一次网络访问，可能需要额外配置和费用。原生搜索可作为后续选择，前提是能可靠禁用、强制检索并回传可绑定的引用。避免同一轮静默切换服务或重复计费。

## 推荐先验证的四件事

1. 空用户目录恢复到对话，设置页可独立添加个人 Provider，Code 的项目与建会话调用数均为零。
2. 模型仍只在可信进程只读解析 Provider 配置；搜索独立 Key 验证保存、更换与清除后修订号和授权失效，且明文不进入设置、渲染进程或日志。先拿一个按量模型测普通流式回复和取消，再扩展协议。
3. 对固定问题记录匿名的命中数、有效引用数与耗时。用脱敏固定响应覆盖无结果、日期缺失、误引、冲突和断流。人工抽查原文是否支持回答，URL 存在无法证明语义正确。
4. Windows 打包版验证对话历史跨启动端口恢复，Code 在后台等待授权时仍可安全切回。参考 [ADR-012 决策](../adr/ADR-012-workspace-free-chat.md) 与 [Phase 27 计划](../../plans/phase-27-chat.md)。

## 实现后验证（2026-12-24）

- 独立 `ChatService`、`ChatStore`、Provider 模型配置只读桥接、三种模型协议与双搜索适配器已实现。搜索按服务保存独立 Key，使用 `safeStorage` 密文文件且只提供显式写入 IPC；旧版 Provider 引用兼容回退。聊天侧栏普通/归档搜索统一复用 `session-search-wrap sidebar-search` 几何。
- 新增改动通过 UI 93 文件 / 676 单测、聚焦 chat UX、Provider、smoke、视觉 108、韧性、架构、核心边界、pipeline 85 项、桌面 fast、portable 启动与 portable 聊天/凭据重启持久化；独立验收尚未完成。
- 真实模型最小请求使用本机已有 `MiniMax M Plan / DeepSeek-Flash / anthropic-messages`，返回 `DCODE_CHAT_OK`，耗时 1560ms；未打印或落盘 Key。
- 本机仍没有可用的 DeepSeek Search 或智谱独立搜索 Key，因此真实搜索请求未发送，AC12 的真实检索部分保持待验，须由用户提供获授权 Key 后完成。搜索适配器与凭据存储已通过固定端点、字段映射、URL 安全、取消、错误映射和密文落盘单测。
- 脱敏证据：`artifacts/phase27-chat/real-validation/report.json`；桌面证据：`artifacts/phase27-chat/desktop/desktop-chat.json`。

## 反馈修订：Search API 与模型自主搜索的边界（2026-12-24，ADR-014）

用户实测反馈：`auto` 仍然按关键词触发、并弹窗让用户决定是否搜索和检索内容，`always` 每次固定触发。复核官方文档确认：`POST /v1/tools/search` 是原始 JSON 检索接口，官方明确把它定位为 agent/自有代码调用的工具；想让模型自己决定并执行搜索的原生能力是 Web Tools（`deepseek_web_search`），而 Web Tools 要求 DeepSeek 官方模型（文档指定 `deepseek-flash`），无法覆盖任意第三方聊天模型。

因此新增 [ADR-014](../adr/ADR-014-model-driven-web-search-tool.md)，采用客户端 `web_search(query)` 函数工具 + 当前对话模型 Tool Calling：检索后端仍是用户保存的 DeepSeek/智谱 Search API（不强迫更换聊天模型），意图与检索词由当前聊天模型决定。`auto` 不再使用 `searchDecision` 正则门禁；`always` 保留固定检索语义但优先用模型查询；`off` 不再调用 planner 或搜索。新增 `confirmBeforeSearch`（默认 `false`），只有用户开启或点「记住选择」前的手动确认模式下才弹窗。DeepSeek `summary` 映射为模型证据 `evidence`（`snippet` 继续展示）。注意：这里走的是客户端直接调用 Search API，**每次成功搜索仍按厂商 Search API 价格计费**，不等于 DeepSeek 服务端 `deepseek_web_search` 的免费搜索计费口径；模型按需调用能减少不必要的搜索次数。
