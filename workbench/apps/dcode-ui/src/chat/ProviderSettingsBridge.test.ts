// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  buildChatModelCatalog,
  searchServiceForProviderBaseUrl,
} from "../../../dcode-desktop/src/chat/ProviderSettingsBridge";

function provider(overrides: Record<string, unknown> = {}) {
  return {
    providerId: "deepseek",
    providerName: "DeepSeek",
    enabled: true,
    executable: true,
    effectiveConfig: {
      visibility: "visible",
      access: { type: "api-key", apiKey: "secret-key" },
      api: { type: "openai-chat-completions", baseUrl: "https://api.deepseek.com/v1", headers: { "x-secret": "header-secret" } },
    },
    models: [{
      modelId: "deepseek-chat",
      enabled: true,
      executable: true,
      selectable: true,
      effectiveConfig: {
        properties: { contextWindow: 128000, inputFormat: { supportsText: true }, outputFormat: { supportsText: true } },
        optionSpecs: { maxOutputTokens: { max: 4096 } },
      },
    }],
    ...overrides,
  };
}

describe("provider settings bridge projection", () => {
  it("returns only whitelisted model metadata", () => {
    const catalog = buildChatModelCatalog({ revision: 7, providers: [provider()] } as any);
    expect(catalog).toEqual({
      revision: 7,
      models: [{
        providerId: "deepseek",
        modelId: "deepseek-chat",
        providerName: "DeepSeek",
        protocol: "openai-chat-completions",
        contextWindow: 128000,
        maxOutputTokens: 4096,
      }],
    });
    expect(JSON.stringify(catalog)).not.toContain("secret");
  });

  it("hides disabled, non-executable, hidden, and non-text models", () => {
    const hidden = provider({ effectiveConfig: { ...provider().effectiveConfig, visibility: "hidden" } });
    const disabled = provider({ enabled: false });
    const nonText = provider({ models: [{ ...provider().models[0], effectiveConfig: {
      properties: { inputFormat: { supportsText: false }, outputFormat: { supportsText: true } },
    } }] });
    expect(buildChatModelCatalog({ revision: 1, providers: [hidden, disabled, nonText] } as any).models).toEqual([]);
  });

  it("binds search credentials to the official vendor host", () => {
    expect(searchServiceForProviderBaseUrl("https://api.deepseek.com/v1")).toBe("deepseek");
    expect(searchServiceForProviderBaseUrl("https://open.bigmodel.cn/api/paas/v4")).toBe("zhipu");
    expect(searchServiceForProviderBaseUrl("https://example.com/deepseek")).toBeUndefined();
    expect(searchServiceForProviderBaseUrl("http://api.deepseek.com/v1")).toBeUndefined();
  });
});
