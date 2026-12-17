import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ModelDraftFields, ProviderCreateForm, ProviderEditor } from "./ProviderForms";

const noop = async () => undefined;
const noopModel = async () => ({ modelErrors: [] });
const callbacks = {
  onCreate: async () => ({ providerId: "new-provider" }),
  onCreateCustom: noopModel,
  onSave: noop,
  onAddModel: noop,
  onSaveModel: noop,
  onDeleteModel: noop,
  onSetModelEnabled: noop,
  onDeleteProvider: noop,
  onTestModel: async () => ({ success: true }),
};

const template = {
  templateId: "deepseek",
  templateNameMap: { "zh-CN": "DeepSeek", "en-US": "DeepSeek" },
  config: {
    access: {
      type: "api-key",
      apiKeyManagementUrl: "https://platform.deepseek.com/api_keys",
    },
    api: { type: "anthropic-messages", baseUrl: "https://api.deepseek.com/anthropic" },
    builtinModelIds: ["deepseek-v4-pro"],
  },
};

const provider = {
  providerId: "new-provider",
  providerName: "Probe Custom",
  enabled: true,
  executable: true,
  effectiveConfig: {
    api: { type: "anthropic-messages", baseUrl: "https://api.example.com/anthropic" },
  },
  personalConfig: { access: { type: "api-key", apiKey: "sk-test" } },
  models: [
    {
      modelId: "probe-model",
      builtin: false,
      enabled: true,
      executable: true,
      issues: [],
      effectiveConfig: {
        properties: { contextWindow: 1_000_000 },
        optionSpecs: {
          reasoningLevel: {
            values: ["low", "high"],
            map: '{"thinking":{"type":"enabled"},"output_config":{"effort":reasoningLevel}}',
          },
        },
      },
    },
  ],
};

const templateProvider = {
  ...provider,
  providerId: "new-provider-deepseek",
  providerName: "DeepSeek",
  templateId: "deepseek",
  personalConfig: { access: { type: "api-key", apiKey: "sk-test" } },
  models: [{ ...provider.models[0], modelId: "deepseek-v4-pro", builtin: true }],
};

const minimaxPlanTemplate = {
  templateId: "minimax-m-plan-cn",
  templateNameMap: { "zh-CN": "MiniMax M Plan", "en-US": "MiniMax M Plan" },
  config: {
    access: { type: "api-key", apiKeyManagementUrl: "https://platform.minimax.cn/console/plan" },
    api: { type: "anthropic-messages", baseUrl: "https://api.minimax.cn/anthropic" },
    builtinModelIds: ["MiniMax-M4", "MiniMax-M3.1-Flash"],
  },
};

const minimaxPlanProvider = {
  ...provider,
  providerId: "minimax-m-plan-cn",
  providerName: "MiniMax M Plan",
  templateId: "minimax-m-plan-cn",
  personalConfig: { access: { type: "api-key", apiKey: "sk-test" } },
  models: [{ ...provider.models[0], modelId: "MiniMax-M4", builtin: true }],
};

describe("ProviderCreateForm", () => {
  it("defaults to custom mode when templates are empty", () => {
    const html = renderToStaticMarkup(
      <ProviderCreateForm
        templates={[]}
        loading={false}
        onClose={() => undefined}
        onCreate={callbacks.onCreate}
        onCreateCustom={callbacks.onCreateCustom}
        onAddModel={callbacks.onAddModel}
      />,
    );
    expect(html).toContain("自定义 API");
    expect(html).toContain("Base URL");
    expect(html).toContain("创建自定义 Provider");
    expect(html).toContain("未加载到内置模板");
    expect(html).toContain("API Key（可留空暂存）");
    expect(html).toContain("核心要求非空 API Key 才可对话");
  });

  it("renders a template select, summary and advanced-only override fields", () => {
    const html = renderToStaticMarkup(
      <ProviderCreateForm
        templates={[template]}
        loading={false}
        onClose={() => undefined}
        onCreate={callbacks.onCreate}
        onCreateCustom={callbacks.onCreateCustom}
        onAddModel={callbacks.onAddModel}
      />,
    );
    expect(html).toContain("从模板添加");
    expect(html).toContain("DeepSeek API");
    expect(html).toContain("1 个模型");
    expect(html).toContain("高级设置（显示名称、Base URL）");
    expect(html).toContain("https://platform.deepseek.com/api_keys");
    expect(html).toContain("获取 API Key");
  });

  it("offers the plan models a template does not ship yet", () => {
    const html = renderToStaticMarkup(
      <ProviderCreateForm
        templates={[minimaxPlanTemplate]}
        loading={false}
        onClose={() => undefined}
        onCreate={callbacks.onCreate}
        onCreateCustom={callbacks.onCreateCustom}
        onAddModel={callbacks.onAddModel}
      />,
    );
    expect(html).toContain("套餐新增模型");
    expect(html).toContain("DeepSeek-Flash");
    expect(html).toContain("同时添加套餐新模型（1）");
  });
});

describe("ProviderEditor", () => {
  it("renders the saved API key state, model summary and actions", () => {
    const html = renderToStaticMarkup(
      <ProviderEditor provider={provider} revision={3} {...callbacks} />,
    );
    expect(html).toContain("保存 Provider");
    expect(html).toContain("删除 Provider");
    expect(html).toContain("probe-model");
    expect(html).toContain("low · high");
    expect(html).toContain("测试");
    expect(html).toContain("添加模型");
    expect(html).toContain("••••••••");
    expect(html).toContain("更换 API Key");
    expect(html).toContain("清除 API Key");
  });

  it("keeps a template provider's protocol read-only", () => {
    const html = renderToStaticMarkup(
      <ProviderEditor provider={templateProvider} revision={3} {...callbacks} />,
    );
    expect(html).toContain("高级设置（显示名称、Base URL）");
    expect(html).toContain("由模板决定，不可修改");
    expect(html).not.toContain('aria-label="API 协议"');
  });

  it("does not render a delete action for builtin models", () => {
    const html = renderToStaticMarkup(
      <ProviderEditor
        provider={{ ...provider, models: [{ ...provider.models[0], builtin: true }] }}
        revision={3}
        {...callbacks}
      />,
    );
    expect(html).toContain("模板模型");
    expect(html).not.toContain("删除模型 probe-model");
  });

  it("marks an unconfigured key", () => {
    const html = renderToStaticMarkup(
      <ProviderEditor
        provider={{ ...provider, personalConfig: { access: { type: "api-key" } } }}
        revision={3}
        {...callbacks}
      />,
    );
    expect(html).toContain("未配置");
    expect(html).toContain("粘贴 API Key");
  });

  it("lists the plan models a provider is still missing", () => {
    const html = renderToStaticMarkup(
      <ProviderEditor provider={minimaxPlanProvider} revision={3} {...callbacks} />,
    );
    expect(html).toContain("套餐新模型");
    expect(html).toContain("DeepSeek-Flash");
    expect(html).toContain("全部添加");
  });

  it("hides the plan section once the model is owned", () => {
    const html = renderToStaticMarkup(
      <ProviderEditor
        provider={{
          ...minimaxPlanProvider,
          models: [
            ...minimaxPlanProvider.models,
            { ...provider.models[0], modelId: "DeepSeek-Flash", builtin: false },
          ],
        }}
        revision={3}
        {...callbacks}
      />,
    );
    expect(html).not.toContain("套餐新模型");
  });
});

describe("ModelDraftFields", () => {
  it("keeps thinking controls primary and the request map in advanced", () => {
    const html = renderToStaticMarkup(
      <ModelDraftFields
        value={{
          id: "probe-model",
          thinking: true,
          thinkingLevels: "low, high",
          thinkingPreset: "anthropic-effort",
          thinkingMap: "",
        }}
        protocol="anthropic-messages"
        onChange={() => undefined}
      />,
    );
    expect(html).toContain("思考等级");
    expect(html).toContain("请求映射");
    expect(html).toContain("Anthropic thinking + output effort");
    expect(html).toContain("高级：上下文、输出上限与请求映射");
  });

  it("explains when thinking is disabled", () => {
    const html = renderToStaticMarkup(
      <ModelDraftFields
        value={{
          id: "probe-model",
          thinking: false,
          thinkingLevels: "low, high",
          thinkingPreset: "anthropic-effort",
          thinkingMap: "",
        }}
        protocol="anthropic-messages"
        onChange={() => undefined}
      />,
    );
    expect(html).toContain("不发送思考参数");
  });
});
