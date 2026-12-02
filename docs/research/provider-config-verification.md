# 真实 Provider 配置路径验证（配置层）

> 日期：2026-12-02
> 目的：确认“只提供真实 API Key 是否足够”在配置层是否成立。
> 结论：**使用 ZCode 内置 Provider 模板时，个人配置只需 providerId + templateId + API Key；真实鉴权与请求尚未验证。**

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

## 4. 未验证项

- 使用真实 Key 的鉴权与计费；
- 真实请求的流式回复、工具调用、错误码与限流；
- 非模板供应商的自定义 baseURL/模型元数据。

## 5. 复现命令（示意）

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

## 6. 结论

“只缺一个真实 API Key”在配置层成立（前提是使用内置模板供应商）。但要完成 Phase 2 验收，还需要真实请求验证，以及 P2-2/P2-5/P2-6/P2-7/P2-8 等能力项。
