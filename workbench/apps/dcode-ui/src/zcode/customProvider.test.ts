import { describe, expect, it } from "vitest";
import {
  DEFAULT_THINKING_LEVELS,
  buildCustomProviderConfig,
  buildModelConfig,
  defaultThinkingPreset,
  parseThinkingLevels,
  protocolOption,
  thinkingPresetMap,
  validateCustomProvider,
  type CustomModelDraft,
  type CustomProviderDraft,
} from "./customProvider";

function model(overrides: Partial<CustomModelDraft> = {}): CustomModelDraft {
  return {
    id: "model-a",
    thinking: true,
    thinkingLevels: "low, medium, high",
    thinkingPreset: "openai-reasoning-effort",
    thinkingMap: "",
    ...overrides,
  };
}

function draft(overrides: Partial<CustomProviderDraft> = {}): CustomProviderDraft {
  return {
    name: "My Gateway",
    protocol: "openai-chat-completions",
    baseUrl: "https://gateway.example/v1",
    apiKey: "sk-test",
    models: [model()],
    ...overrides,
  };
}

describe("custom provider config", () => {
  it("builds provider config without template or model membership", () => {
    const config = buildCustomProviderConfig(draft());
    expect(config).toEqual({
      visibility: "visible",
      access: { type: "api-key", apiKey: "sk-test" },
      api: { type: "openai-chat-completions", baseUrl: "https://gateway.example/v1" },
    });
    expect(config).not.toHaveProperty("personalModelIds");
    expect(config).not.toHaveProperty("group");
    expect(config).not.toHaveProperty("builtinModelIds");
  });

  it("allows keyless local endpoints", () => {
    const config = buildCustomProviderConfig(draft({ apiKey: "  " }));
    expect(config.access).toEqual({ type: "api-key" });
  });

  it("rejects non-http and malformed URLs", () => {
    expect(() => buildCustomProviderConfig(draft({ baseUrl: "ftp://x" }))).toThrow("HTTP(S)");
    expect(() => buildCustomProviderConfig(draft({ baseUrl: "not a url" }))).toThrow("合法 URL");
  });

  it("builds thinking levels and protocol map", () => {
    const config = buildModelConfig(model(), "openai-chat-completions");
    expect(config.optionSpecs.reasoningLevel.values).toEqual(["low", "medium", "high"]);
    expect(config.optionSpecs.reasoningLevel.map).toContain("reasoning_effort");
    expect(config.properties).toBeUndefined();
  });

  it("supports context window and max output", () => {
    const config = buildModelConfig(
      model({ contextWindow: "200000", maxOutputTokens: "64000" }),
      "anthropic-messages",
    );
    expect(config.properties.contextWindow).toBe(200000);
    expect(config.optionSpecs.maxOutputTokens.max).toBe(64000);
  });

  it("turns thinking off with a disabled-only level", () => {
    const config = buildModelConfig(model({ thinking: false }), "anthropic-messages");
    expect(config.optionSpecs.reasoningLevel).toEqual({ values: ["disabled"], map: "{}" });
  });

  it("validates custom JSON maps and keeps CEL maps", () => {
    expect(() =>
      buildModelConfig(
        model({ thinkingPreset: "custom", thinkingMap: '{"reasoning":{"effort":reasoningLevel}}' }),
        "openai-responses",
      ),
    ).not.toThrow();
    expect(() =>
      buildModelConfig(model({ thinkingPreset: "custom", thinkingMap: "{oops" }), "openai-responses"),
    ).toThrow("括号");
    expect(() =>
      buildModelConfig(
        model({ thinkingPreset: "custom", thinkingMap: 'reasoningLevel == "max" ? {"a":1} : {"a":2}' }),
        "openai-responses",
      ),
    ).not.toThrow();
  });

  it("rejects invalid numbers", () => {
    expect(() => buildModelConfig(model({ contextWindow: "0" }), "openai-responses")).toThrow(
      "正整数",
    );
    expect(() => buildModelConfig(model({ maxOutputTokens: "1.5" }), "openai-responses")).toThrow(
      "正整数",
    );
  });
});

describe("thinking levels", () => {
  it("splits, trims, dedupes and preserves order", () => {
    expect(parseThinkingLevels(" low, high，low  max ")).toEqual(["low", "high", "max"]);
  });

  it("uses the protocol-specific default preset", () => {
    expect(defaultThinkingPreset("openai-responses")).toBe("openai-effort");
    expect(defaultThinkingPreset("anthropic-messages")).toBe("anthropic-effort");
    expect(defaultThinkingPreset("openai-chat-completions")).toBe("openai-reasoning-effort");
  });

  it("returns the toggle map and custom map", () => {
    expect(thinkingPresetMap("toggle")).toContain("reasoningLevel");
    expect(thinkingPresetMap("custom", " {} ")).toBe("{}");
    expect(thinkingPresetMap("unknown")).toBe("");
  });

  it("exposes protocol labels and placeholders", () => {
    expect(protocolOption("anthropic-messages").label).toBe("Anthropic Messages");
    expect(protocolOption("nope").id).toBe("openai-chat-completions");
  });
});

describe("custom provider validation", () => {
  it("passes a complete draft", () => {
    expect(validateCustomProvider(draft())).toBeUndefined();
  });

  it("requires at least one model", () => {
    expect(validateCustomProvider(draft({ models: [] }))).toBe("至少添加一个模型");
  });

  it("rejects empty and duplicate model ids", () => {
    expect(validateCustomProvider(draft({ models: [model({ id: "  " })] }))).toBe(
      "模型 ID 不能为空",
    );
    expect(
      validateCustomProvider(draft({ models: [model(), model({ id: "model-a" })] })),
    ).toBe("模型 ID 重复：model-a");
  });

  it("rejects empty thinking levels", () => {
    expect(
      validateCustomProvider(draft({ models: [model({ thinkingLevels: " , " })] })),
    ).toBe("思考等级不能为空");
  });

  it("keeps the documented default levels", () => {
    expect(parseThinkingLevels(DEFAULT_THINKING_LEVELS)).toEqual(["low", "medium", "high"]);
  });
});
