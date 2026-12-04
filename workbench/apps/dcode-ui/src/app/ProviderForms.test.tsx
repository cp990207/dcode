import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ModelDraftFields, ProviderCreateForm, ProviderEditor } from "./ProviderForms";

const noop = async () => undefined;
const noopModel = async () => ({ modelErrors: [] });
const callbacks = {
  onCreate: noop,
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
    access: { type: "api-key" },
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

describe("ProviderCreateForm", () => {
  it("defaults to custom mode when templates are empty", () => {
    const html = renderToStaticMarkup(
      <ProviderCreateForm
        templates={[]}
        loading={false}
        onClose={() => undefined}
        onCreate={callbacks.onCreate}
        onCreateCustom={callbacks.onCreateCustom}
      />,
    );
    expect(html).toContain("自定义 Provider");
    expect(html).toContain("Base URL");
    expect(html).toContain("创建自定义 Provider");
    expect(html).toContain("未加载到内置模板");
    expect(html).toContain("API Key（可留空暂存）");
    expect(html).toContain("核心目前要求非空 API Key");
  });

  it("renders curated template cards when templates exist", () => {
    const html = renderToStaticMarkup(
      <ProviderCreateForm
        templates={[template]}
        loading={false}
        onClose={() => undefined}
        onCreate={callbacks.onCreate}
        onCreateCustom={callbacks.onCreateCustom}
      />,
    );
    expect(html).toContain("常用模板");
    expect(html).toContain("DeepSeek");
    expect(html).toContain("全部模板（1）");
  });
});

describe("ProviderEditor", () => {
  it("renders provider fields, model summary and actions", () => {
    const html = renderToStaticMarkup(
      <ProviderEditor provider={provider} revision={3} {...callbacks} />,
    );
    expect(html).toContain("保存 Provider");
    expect(html).toContain("删除 Provider");
    expect(html).toContain("probe-model");
    expect(html).toContain("low · high");
    expect(html).toContain("测试");
    expect(html).toContain("添加模型");
    expect(html).toContain("已配置，留空保留");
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
});

describe("ModelDraftFields", () => {
  it("shows thinking controls when enabled", () => {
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
