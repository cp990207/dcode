# ADR-013：独立搜索凭据与安全存储

- **状态**：接受
- **日期**：2026-12-24
- **相关**：[ADR-012](ADR-012-workspace-free-chat.md)、[Phase 27 计划](../../plans/phase-27-chat.md)、[现状调研](../research/chat-mode-web-search-2026-12-24.md)

## 背景

对话模式需要复用 Code 的模型 Provider 配置，但网页搜索的账号权限、计费和 Key 生命周期与模型调用并不相同。若搜索只能引用模型 Provider，用户即使已有可用聊天模型，也可能因为没有 DeepSeek 或智谱 Provider 而无法搜索；把搜索 Key 写进普通设置或回传渲染进程则会扩大泄露面。

## 决策

1. 搜索凭据与 Code 模型 Provider 解耦。设置 → 对话 → 网页搜索按服务保存独立 Key，DeepSeek 为默认，智谱必须显式选择。独立 Key 是首选凭据；旧版同厂商 Provider 引用仅作为兼容回退，不得自动转发其他厂商的模型 Key。
2. 独立 Key 由主进程 `FileSearchCredentialStore` 写入 `<userData>/chat/search-credentials.json`。文件只保存 Electron `safeStorage` 生成的密文（Windows 为 DPAPI 保护的 Base64 密文）、版本、修订号与更新时间，采用临时文件原子替换。`chat/settings.json` 只保存服务、默认联网档位、旧版 Provider 关联和授权元数据，不保存 Key。
3. 搜索服务与端点固定在可信服务端：DeepSeek 使用 `POST https://api.deepseek.com/v1/tools/search`，智谱使用 `POST https://open.bigmodel.cn/api/paas/v4/web_search`。渲染进程不能提交任意端点或请求头，搜索 Key 只发往对应厂商的固定官方端点。
4. 凭据写入仅通过显式的 `saveStandaloneSearchCredential` / `deleteStandaloneSearchCredential` IPC，不提供读取或导出 Key 的接口。设置视图只返回是否配置、是否独立 Key 与授权状态；修订号仅在可信进程内部用于失效旧授权。Key 不回传渲染进程、不写日志，仅在可信进程发起搜索时解密。
5. 独立 Key 存在时优先使用；没有独立 Key 时才解析用户显式选择或保留的旧版同厂商 Provider 引用。清除搜索凭据只删除独立 Key、旧关联与记住的搜索授权，不删除 Code Provider 中的模型 Key。
6. 安全存储不可用、后端为 `basic_text`、凭据文件损坏或解密失败时拒绝保存/读取并提示重新配置，保持 fail-closed；不回退明文或弱加密，不静默跨厂商替换 Key。普通对话不受搜索凭据故障影响。

## 后果

- 正面：搜索配置不再依赖模型 Provider 目录，Key 的生命周期和计费边界清楚；渲染进程与日志不接触明文 Key；旧配置可继续通过 Provider 引用使用。
- 负面：需要额外维护加密凭据文件、修订号与授权失效逻辑；DPAPI 密文依赖 Windows 用户/机器安全上下文，跨环境恢复后可能需要重新录入。
- 兼容：`chat/settings.json` 保持元数据格式，旧版 `credentialProviderId` 仍可读取；不改 ZCode 核心、V4、Server API 或模型 Provider 配置格式。

## 回滚

可关闭独立 Key 设置入口和对应 IPC，保留旧版 Provider 引用回退；已生成的 `search-credentials.json` 可保留为未使用文件或安全删除，无需迁移模型配置。若发现安全边界问题，优先停用搜索并保留普通对话，不得以明文存储或回传 Key 作为回退方案。

## 验证

新增凭据存储、IPC、设置与侧栏回归已通过：UI 93 文件 / 676 单测、聚焦 chat UX、Provider、smoke、视觉 108、韧性、架构、核心边界、pipeline 85 项、桌面 fast、portable 启动与 portable 聊天/凭据重启持久化均通过。真实搜索与 AC12 仍待用户提供可用的 DeepSeek 或智谱搜索 Key；独立验收与 G27 尚未完成。
