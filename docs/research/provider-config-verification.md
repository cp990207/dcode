# 真实 Provider 配置路径验证（配置层 + 实机）

> 日期：2026-12-02
> 目的：确认“只提供真实 API Key 是否足够”在配置层是否成立。
> 结论：**使用 ZCode 内置 Provider 模板时，个人配置只需 providerId + templateId + API Key；DeepSeek 已通过真实读取、写入+审批与 UI 展示验证。**

## 1. 背景

dcode 沿用 ZCode 的 Personal Provider 配置：

```
$ZCODE_DATA_BASE_DIR/.zcode/v2/provider_config.json
```

Phase 1/2 的验证一直使用本地 mock Provider（`anthropic-messages`，指向 mock LLM）。需要确认接入真实模型时，是否还要手写 baseURL、模型清单与能力元数据。

## 2. 验证方法

1. 新建临时数据目录 `workbench/.work/provider-probe`（已清理）。
2. 写入仅含模板引用的 Personal Provider 配置：

```json
{
  "schemaVersion": 1,
  "config": {
    "providerOrder": ["deepseek"],
    "providerConfigRules": {
      "providerRules": [
        {
          "providerId": "deepseek",
          "providerName": "DeepSeek",
          "templateId": "deepseek",
          "enabled": true,
          "config": {
            "group": "standard-personal",
            "access": { "type": "api-key", "apiKey": "sk-probe-not-real" },
            "visibility": "visible"
          }
        }
      ]
    },
    "modelConfigRules": {
      "providerModelRules": [],
      "manualProviderModelRules": []
    },
    "defaultModelSelection": { "providerId": "deepseek", "modelId": "deepseek-v4-pro" }
  }
}
```

3. 用同一份构建产物在 3031 端口启动独立 Server（避免影响 3030 的主实例）。
4. 通过 `@zcode/client` 完成 V4 握手后调用 `modelSelectionService.getView({ selection: null })`。

## 3. 结果

`getView` 返回的 Provider：

- `providerId`: `deepseek`
- `templateId`: `deepseek`
- `api`: `anthropic-messages`，`baseUrl`: `https://api.deepseek.com/anthropic`（继承自模板）
- 模型：`deepseek-flash`、`deepseek-v4-pro`（继承自模板）
- 模型能力元数据完整：1M 上下文、工具调用、reasoningLevel 选项等（继承自内置模型规则）

关键含义：

- baseURL、API 协议、模型清单、能力元数据**不需要**手写；
- 个人配置只需要选择模板并填 API Key；
- 配置修改后需要重启 Server 才会刷新 Registry。

## 4. 实机验证（2026-12-02）

使用 DeepSeek 官方 Key，在 3030 主实例验证：

| 项 | 结果 |
| --- | --- |
| 默认选择 | `deepseek-v4-pro` + reasoningLevel `max` |
| 读取任务 | `Read` README.md → success；助手正确回答第一行；约 9.5s / 221 output tokens |
| 写入任务 | `Write` 创建 `dcode-real-check.txt` → 审批 `allowOnce` accepted → `Read` 读回 `DEEPSEEK_OK`；约 13.5s / 350 output tokens |
| UI | 会话标题、模型、工具卡、结果、221 tok、上下文 3% 正常显示 |
| 错误 | 无鉴权/协议/限流错误 |

证据：`artifacts/real-model/p2-0-deepseek.log`、`p2-0-deepseek-approval.log`、`ui-observation.txt`。

## 5. 仍未验证

- 其他 Provider、自定义 baseURL、非模板模型；
- 限流、超时、鉴权失败等错误分支；
- 长期会话的缓存命中与成本。

## 6. 复现命令（示意）

```bash
# 临时数据目录 + 上面的 provider_config.json
cd workbench/.work/zcode
ZCODE_DATA_BASE_DIR=.../provider-probe \
ZCODE_WEB_STATIC_ROOT=.../apps/dcode-ui/dist \
PORT=3031 \
node packages/server/dist/entry-http.js

# 在 apps/dcode-ui 下用 tsx 调用 modelSelectionService.getView
```

临时目录与探针脚本已清理，未进入版本库。

## 7. 结论

“只缺一个真实 API Key”在配置层成立（前提是使用内置模板供应商）；DeepSeek 已完成真实请求验证。Phase 2 仍需补齐 MCP、会话管理、Skills/Commands、检查点、子 Agent 等能力项。
