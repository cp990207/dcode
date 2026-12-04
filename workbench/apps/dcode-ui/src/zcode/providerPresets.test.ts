import { describe, expect, it } from "vitest";
import {
  RECOMMENDED_PROVIDER_PRESETS,
  providerPresetBadge,
  providerProtocolLabel,
  remainingProviderTemplates,
  resolveProviderPresets,
} from "./providerPresets";

const templates = [
  {
    templateId: "kimi-code-cn",
    config: {
      api: { type: "openai-chat-completions", baseUrl: "https://api.kimi.com/coding/v1" },
      builtinModelIds: ["k3", "k3.1-pro"],
    },
  },
  {
    templateId: "moonshot-kimi",
    config: {
      api: { type: "anthropic-messages", baseUrl: "https://api.moonshot.cn/anthropic" },
      builtinModelIds: ["kimi-k3"],
    },
  },
  {
    templateId: "minimax",
    config: {
      api: { type: "anthropic-messages", baseUrl: "https://api.minimaxi.com/anthropic" },
      builtinModelIds: ["MiniMax-M3"],
    },
  },
  {
    templateId: "bigmodel-api",
    config: {
      access: { type: "zhipu-coding-plan-api-key" },
      api: { type: "anthropic-messages", baseUrl: "https://open.bigmodel.cn/api/anthropic" },
      builtinModelIds: ["GLM-5.3"],
    },
  },
  {
    templateId: "deepseek",
    config: {
      api: { type: "anthropic-messages", baseUrl: "https://api.deepseek.com/anthropic" },
      builtinModelIds: ["deepseek-v4-pro"],
    },
  },
  {
    templateId: "openai",
    config: {
      api: { type: "openai-responses", baseUrl: "https://api.openai.com/v1" },
      builtinModelIds: ["gpt-5"],
    },
  },
];

describe("resolveProviderPresets", () => {
  it("groups existing templates by vendor in display order", () => {
    const { groups } = resolveProviderPresets(templates);
    expect(groups.map((group) => group.vendor)).toEqual(["Kimi", "MiniMax", "GLM", "DeepSeek"]);
    expect(groups[0].presets.map((preset) => preset.templateId)).toEqual([
      "kimi-code-cn",
      "moonshot-kimi",
    ]);
  });

  it("labels plan vs API and surfaces protocol/base URL/model count", () => {
    const { groups } = resolveProviderPresets(templates);
    const kimiPlan = groups[0].presets[0];
    expect(kimiPlan.badge).toBe("套餐");
    expect(kimiPlan.protocolLabel).toBe("OpenAI Chat");
    expect(kimiPlan.baseUrl).toBe("https://api.kimi.com/coding/v1");
    expect(kimiPlan.modelCount).toBe(2);
    expect(groups[0].presets[1].badge).toBe("API 直连");
  });

  it("hides cards whose template is missing instead of failing", () => {
    const { groups } = resolveProviderPresets([templates[4]]);
    expect(groups.map((group) => group.vendor)).toEqual(["DeepSeek"]);
    expect(groups[0].presets.every((preset) => preset.templateId === "deepseek")).toBe(true);
  });

  it("keeps the remaining templates for the all-templates list", () => {
    const { recommendedIds } = resolveProviderPresets(templates);
    expect(
      remainingProviderTemplates(templates, recommendedIds).map((template) => template.templateId),
    ).toEqual(["openai"]);
  });

  it("exposes the badge and protocol labels", () => {
    expect(providerPresetBadge("plan")).toBe("套餐");
    expect(providerPresetBadge("api")).toBe("API 直连");
    expect(providerProtocolLabel("anthropic-messages")).toBe("Anthropic 协议");
    expect(providerProtocolLabel("unknown")).toBe("unknown");
    expect(RECOMMENDED_PROVIDER_PRESETS).toHaveLength(10);
  });
});
