import { describe, expect, it } from "vitest";
import {
  accountStatusLabel,
  buildNewProviderConfig,
  buildProviderOverlay,
  filterProviders,
  providerKeyConfigured,
  providerKind,
  providerModelNames,
  providerTemplateLabel,
  visibleProviders,
} from "./providers";

const template = {
  templateId: "deepseek",
  templateNameMap: { "zh-CN": "DeepSeek", "en-US": "DeepSeek" },
  config: { api: { type: "anthropic-messages", baseUrl: "https://api.deepseek.com/anthropic" } },
};

describe("new provider config", () => {
  it("builds an api-key overlay without group or builtin model ids", () => {
    const config = buildNewProviderConfig(template, {
      apiKey: "  sk-test  ",
      baseUrl: "https://proxy.example.com",
    });

    expect(config).toEqual({
      access: { type: "api-key", apiKey: "sk-test" },
      visibility: "visible",
      api: { type: "anthropic-messages", baseUrl: "https://proxy.example.com" },
    });
    expect(config.group).toBeUndefined();
    expect(config.builtinModelIds).toBeUndefined();
  });

  it("rejects an empty key and a base URL without a template api type", () => {
    expect(() => buildNewProviderConfig(template, { apiKey: " " })).toThrow("API Key");
    expect(() =>
      buildNewProviderConfig({ templateId: "custom", config: {} }, {
        apiKey: "sk-test",
        baseUrl: "https://proxy.example.com",
      }),
    ).toThrow("Base URL");
  });

  it("keeps a coding-plan access type and its key management URL", () => {
    const config = buildNewProviderConfig(
      {
        templateId: "zai-api",
        config: {
          access: {
            type: "zhipu-coding-plan-api-key",
            apiKeyManagementUrl: "https://z.ai/manage-apikey/apikey-list",
          },
          api: { type: "anthropic-messages", baseUrl: "https://api.z.ai/api/anthropic" },
        },
      },
      { apiKey: "sk-plan" },
    );

    expect(config.access).toEqual({
      type: "zhipu-coding-plan-api-key",
      apiKey: "sk-plan",
      apiKeyManagementUrl: "https://z.ai/manage-apikey/apikey-list",
    });
  });
});

describe("provider overlay", () => {
  const provider = {
    personalConfig: {
      group: "standard-personal",
      access: { type: "api-key", apiKey: "old-key" },
      api: { type: "anthropic-messages", baseUrl: "https://old.example.com" },
      modelOrder: ["deepseek-v4-pro"],
    },
    effectiveConfig: { api: { type: "anthropic-messages" } },
  };

  it("keeps the stored key when the input key is blank", () => {
    const config = buildProviderOverlay(provider, {
      baseUrl: "https://new.example.com",
    });

    expect(config.access.apiKey).toBe("old-key");
    expect(config.api).toEqual({
      type: "anthropic-messages",
      baseUrl: "https://new.example.com",
    });
    expect(config.modelOrder).toEqual(["deepseek-v4-pro"]);
    expect(config.visibility).toBe("visible");
  });

  it("replaces the key only when a new one is provided", () => {
    const config = buildProviderOverlay(provider, { apiKey: "  sk-new  " });

    expect(config.access).toEqual({ type: "api-key", apiKey: "sk-new" });
    expect(config.api.baseUrl).toBe("https://old.example.com");
  });

  it("works for a provider without a personal layer", () => {
    const config = buildProviderOverlay(
      { effectiveConfig: { api: { type: "openai-chat-completions" } } },
      { apiKey: "sk-new", baseUrl: "https://new.example.com" },
    );

    expect(config).toEqual({
      access: { type: "api-key", apiKey: "sk-new" },
      visibility: "visible",
      api: { type: "openai-chat-completions", baseUrl: "https://new.example.com" },
    });
  });

  it("preserves a coding-plan access type when replacing the key", () => {
    const config = buildProviderOverlay(
      {
        effectiveConfig: {
          access: { type: "zhipu-coding-plan-api-key" },
          api: { type: "anthropic-messages", baseUrl: "https://api.z.ai/api/anthropic" },
        },
      },
      { apiKey: "sk-plan" },
    );

    expect(config.access).toEqual({ type: "zhipu-coding-plan-api-key", apiKey: "sk-plan" });
    // Base URL is inherited from the template; no need to copy it into the
    // personal overlay just to change the key.
    expect(config.api).toBeUndefined();
  });

  it("preserves a coding-plan access type when saving only the endpoint", () => {
    const config = buildProviderOverlay(
      {
        personalConfig: { visibility: "visible" },
        effectiveConfig: {
          access: { type: "zhipu-coding-plan-api-key", apiKey: "sk-plan" },
          api: { type: "anthropic-messages", baseUrl: "https://api.z.ai/api/anthropic" },
        },
      },
      { baseUrl: "https://proxy.example.com" },
    );

    expect(config.access).toEqual({ type: "zhipu-coding-plan-api-key" });
    expect(config.api).toEqual({
      type: "anthropic-messages",
      baseUrl: "https://proxy.example.com",
    });
  });

  it("supports changing the protocol without losing the base URL", () => {
    const config = buildProviderOverlay(provider, { protocol: "openai-responses" });

    expect(config.api).toEqual({
      type: "openai-responses",
      baseUrl: "https://old.example.com",
    });
  });

  it("clears a saved key while keeping its access type and management URL", () => {
    const config = buildProviderOverlay(
      {
        personalConfig: {
          access: {
            type: "zhipu-coding-plan-api-key",
            apiKey: "old-key",
            apiKeyManagementUrl: "https://z.ai/manage-apikey",
          },
        },
      },
      { clearApiKey: true },
    );

    expect(config.access).toEqual({
      type: "zhipu-coding-plan-api-key",
      apiKeyManagementUrl: "https://z.ai/manage-apikey",
    });
    expect(config.access.apiKey).toBeUndefined();
  });

  it("a newly typed key wins over a staged clear", () => {
    const config = buildProviderOverlay(provider, {
      apiKey: "sk-new",
      clearApiKey: true,
    });

    expect(config.access.apiKey).toBe("sk-new");
  });
});

describe("provider display helpers", () => {
  it("reads template names, key presence and model names", () => {
    expect(providerTemplateLabel(template)).toBe("DeepSeek");
    expect(
      providerKeyConfigured({ personalConfig: { access: { type: "api-key", apiKey: "x" } } }),
    ).toBe(true);
    expect(providerKeyConfigured({ personalConfig: { access: { type: "api-key" } } })).toBe(false);
    expect(
      providerModelNames({
        models: [{ modelId: "a" }, { modelId: "b" }, { modelId: "c" }],
      }, 2),
    ).toEqual(["a", "b"]);
  });

  it("filters providers by name, id and model", () => {
    const rows = [
      { providerName: "DeepSeek", providerId: "deepseek", models: [{ modelId: "deepseek-v4-pro" }] },
      { providerName: "Z.AI", providerId: "zai", templateId: "zai", models: [{ modelId: "glm-5" }] },
    ];
    expect(filterProviders(rows, "deep")).toEqual([rows[0]]);
    expect(filterProviders(rows, "ZAI")).toEqual([rows[1]]);
    expect(filterProviders(rows, "glm-5")).toEqual([rows[1]]);
    expect(filterProviders(rows, "  ")).toBe(rows);
    expect(filterProviders(rows, "missing")).toEqual([]);
  });

  it("distinguishes account, template, custom and builtin providers", () => {
    expect(providerKind({ accountState: { availability: "available" } })).toBe("account");
    expect(providerKind({ templateId: "deepseek" })).toBe("template");
    expect(providerKind({ personalConfig: {} })).toBe("custom");
    expect(providerKind({})).toBe("builtin");
    expect(accountStatusLabel({ availability: "available", entitled: true })).toBe("账户可用");
    expect(accountStatusLabel({ availability: "pending" })).toBe("待授权");
  });

  it("keeps only user-added providers in the settings list", () => {
    const rows = [
      { providerId: "account:zai", accountState: { availability: "available" } },
      { providerId: "builtin", effectiveBuiltinConfig: { access: { type: "api-key" } } },
      { providerId: "tpl", templateId: "deepseek", personalConfig: {} },
      { providerId: "custom", personalConfig: {} },
    ];
    expect(visibleProviders(rows).map((row) => row.providerId)).toEqual(["tpl", "custom"]);
  });
});
