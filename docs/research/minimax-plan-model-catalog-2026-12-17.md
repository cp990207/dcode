# MiniMax 套餐新模型（DeepSeek）适配调研

> 日期：2026-12-17
> 触发：用户反馈「MiniMax 的 token plan 有新模型（比如 deepseek）可以用了」，要求 dcode 适配。
> 结论：内置 Provider 配置由上游 CDN 整份下发且核心源码哈希锁定，**不能**改核心内置配置；唯一持久可用的缝是核心已开放的 `addPersonalModel`，因此在 dcode UI 层维护一份「套餐模型目录」，按厂商声明的参数写入个人 Provider 配置。

## 1. 现状核实

### 1.1 用户侧配置

`%APPDATA%/dcode/zcode-data/.zcode/v2/provider_config.json`：

- `providerOrder`: `["minimax-m-plan-cn"]`
- `providerConfigRules.providerRules`: 仅一条 `minimax-m-plan-cn`（`templateId` 同名），`personalModelIds: []`，`builtinModelIds` 未写入（由模板继承）。

即用户只有一个 MiniMax M Plan（国内）Provider，且没有任何个人模型。

### 1.2 内置 Provider 配置版本

| 位置 | revision | `minimax-m-plan-cn` 成员 |
| --- | --- | --- |
| 工作副本 `workbench/.work/zcode/config/provider/zcode-builtin.json` | 44 | `MiniMax-M3.1-Flash`、`MiniMax-M3.1-Flash-Preview` |
| 运行时 `…/.zcode/v2/runtime/provider/bundled/zcode-builtin.json` | 44 | 同上 |
| 运行时 `…/runtime/provider/windows-x86_64/4.0.0/endpoint-…/zcode-builtin.json` | **52** | `MiniMax-M4`、`MiniMax-M3.1-Flash`、`MiniMax-M3.1-Flash-Preview` |
| 运行时 `minimax`（按量）成员（revision 52） | 52 | `MiniMax-M4`、`MiniMax-M3.1-Flash`、`MiniMax-M3`、`MiniMax-M2.7`、`MiniMax-M2.7-highspeed`、`MiniMax-M2.5`、`MiniMax-M2.5-highspeed` |

revision 52 来自上游 CDN（`zcode-builtin-refresh.json` → `releaseUrl: https://cdn-zcode.z.ai/zcode/assets/zcode-builtin-production-r52-minimax-m4.json`，`releaseDownloadedAt` 为当日）。**上游已把 `MiniMax-M4` 收进模板，但两个 MiniMax 模板都没有 DeepSeek。**

## 2. 为什么不能改核心内置配置

1. **核心边界 Gate**：`scripts/verify-core-boundary.sh` 用 `references/zcode/.dcode-manifest.sha256` 逐文件校验工作副本，改 `config/provider/zcode-builtin.json` 会直接报 `[modified]`，Phase 收口条件要求它为 0 违规。
2. **上游会整份覆盖**：内置配置在运行时由 `ZCodeBuiltinRemoteSynchronizer` 从 CDN 拉取后**整份替换** active 文件（`runtime/provider/<platform>/<version>/<endpoint>/zcode-builtin.json`）。任何打进包或写进 runtime 的补丁，最多存活约一小时（刷新周期），且需要持续与上游竞速。
3. **架构不变式**：`AGENTS.md` 规定 ZCode Agent 核心只读，模型接入属于核心范围；改动需要 ADR 且风险面覆盖全部 Provider。

## 3. 可用缝：个人 Provider 配置

核心已开放 `addPersonalModel(providerId, modelId, config, useRecommendedConfig)`：

- `packages/provider/src/config-service.ts:322`：写入 `personalModelIds` + `modelOrder`，并在 `models` 写一条精确模型规则；
- `packages/provider/src/facades.ts:358`：带 `ProviderModelMembership` 的门面入口；
- `packages/provider/src/resolver.ts`：解析时把 `builtinModelIds` 与 `personalModelIds` 合并成模型列表，个人模型与内置模型同级；
- 模型规则解析（`packages/provider/src/config/model-config.ts:366`）：内置 `model`/`model-api`/`provider-site` 规则先命中，个人精确规则最后 overlay。

dcode 侧已有封装：`connection.ts` 的 `addProviderModel` → `providerSettingsService.addPersonalModel(..., true)`。

**结论**：把模型写进个人配置后，它在核心里是一等公民——模型下拉可见、连接测试可用、思考档位与上下文窗口按规则生效，并且**能扛过上游刷新**。上游日后把模型收进模板时，解析端会按 `builtinIds` 去重，个人条目自然被吸收。

## 4. MiniMax 官方模型矩阵（2026-12）

来源：`platform.minimax.cn`（国际站 `platform.minimaxi.com` 302 到同一文档）：

- [模型对比](https://platform.minimax.cn/docs/guides/text-models-matrix)
- [Anthropic Messages API 参考](https://platform.minimax.cn/docs/api-reference/text-chat-anthropic)
- [M Plan 介绍](https://platform.minimax.cn/docs/m-plan/intro)

`model` 字段允许值枚举：`MiniMax-M4`、`MiniMax-M4-Highspeed`、`MiniMax-Internal-Model`、`MiniMax-M3.1-Flash`、`DeepSeek-Flash`、`MiniMax-M3`。

| model ID | 上下文 | 最大输出 | thinking | effort | 输入 |
| --- | --- | --- | --- | --- | --- |
| `MiniMax-M4` | 1M | 256K | 仅 adaptive，默认开 | low·medium·high·xhigh·max（默认 max） | 文/图/视频 |
| `MiniMax-M4-Highspeed` | 1M | 256K | 仅 adaptive，默认开 | 同上 | 文/图/视频 |
| `MiniMax-M3.1-Flash` | 1M | 512K | 仅 adaptive，默认开 | 同上 | 文/图/视频 |
| `MiniMax-M3` | 1M | 512K | adaptive/disabled | 不支持深度调节 | 文/图/视频 |
| `DeepSeek-Flash` | 1M | 384K | enabled/adaptive/disabled，默认开 | low·medium·high·xhigh·max（默认 high）；`none` 关闭思考 | 文/图 |

M Plan 页面按档位列出的语言模型是 `M4`、`M3.1 Flash`、**`DeepSeek V4.1 Flash`**（另有视频模型 `H3`、图片模型 `H3 Image`/`H3 Image Highspeed`，不是对话模型，不纳入）。

**命名口径**：M Plan 页面只写显示名「DeepSeek V4.1 Flash」，API 参考的 `model` 枚举里对应字符串是 `DeepSeek-Flash`。本轮采用 API 枚举里的 `DeepSeek-Flash`，并用内置「连接测试」给出真实结论。

## 5. 与核心既有规则的叠加

核心 revision 52 已含 `.*deepseek-flash.*` 规则（`modelMatch` 大小写不敏感，`matchesRule(..., ignoreCase=true)`）：

- `model` 规则：图片输入开、视频关、`reasoningLevel.values = ["disabled","low","high","max"]`、`maxOutputTokens.max = 384000`；
- `model-api`（anthropic-messages）规则：`disabled → thinking.type=disabled`，其余 `thinking.type=enabled` + `output_config.effort`。

与官方矩阵的差异：缺 `medium`/`xhigh` 两档，输出上限写成 384000 而非 384KiB。因此 dcode 目录写入**显式**的上下文、档位与输出上限，按个人精确规则 overlay 生效，不依赖核心默认值的猜测。

## 6. 方案取舍

| 方案 | 结论 |
| --- | --- |
| 改核心 `zcode-builtin.json` | 否决：核心边界 Gate 失败 + 上游整份覆盖 |
| 在 runtime 内置配置上打补丁 | 否决：同上游竞速，几小时内失效 |
| 用内置配置更高 revision 压过上游 | 否决：永久遮蔽上游规则更新，维护性陷阱 |
| **个人 Provider 配置 + UI 侧策展目录** | **采纳**：持久、可见可撤销、自愈、只动 dcode 自有 UI 层 |

UI 落点两处：

1. 创建表单：选中带目录的模板时展示套餐新模型，默认勾选「同时添加套餐新模型」，创建成功后逐个写入；单个失败不连累其余，失败项留在编辑器里重试。
2. Provider 编辑器：「套餐新模型」区块列出当前缺失条目，逐个「添加」与「全部添加」。

## 7. 已知限制

- `DeepSeek-Flash` 的 id 取自 API 枚举，未经本轮真实 Key 推理验证；目录条目均可一键「连接测试」，失败会显式报错而不是静默失效。
- M Plan 的 `H3`/`H3 Image` 是视频与图片生成模型，dcode 的对话链路不适用，未纳入目录。
- 目录目前只覆盖 MiniMax 两个模板；结构按 `templateId` 可扩展，其余厂商维持现状。
- 目录不声明模型是否存在于某个端点：按量端点（`api.minimaxi.com`）与国际文档同源，但同样以连接测试为准。
