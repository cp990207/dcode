import { describe, expect, it } from "vitest";
import {
  detectThinkingPreset,
  modelContextSummary,
  modelDraftSummary,
  modelThinkingSummary,
} from "./providerDraft";

describe("provider draft summaries", () => {
  it("hides the disabled level when real reasoning levels exist", () => {
    const model = {
      modelId: "probe",
      effectiveConfig: {
        properties: { contextWindow: 256_000 },
        optionSpecs: {
          reasoningLevel: { values: ["disabled", "low", "high"], map: "{}" },
        },
      },
    };
    expect(modelThinkingSummary(model, "anthropic-messages")).toBe("low · high");
    expect(modelContextSummary(model)).toBe("256K");
  });

  it("summarizes a draft row with thinking, context and output", () => {
    expect(
      modelDraftSummary({
        id: "probe",
        thinking: true,
        thinkingLevels: "low, high",
        thinkingPreset: "custom",
        thinkingMap: "{}",
        contextWindow: "256000",
        maxOutputTokens: "64000",
      }),
    ).toBe("思考 low · high · 上下文 256000 · 输出 64000");
  });

  it("detects known request-map presets", () => {
    expect(
      detectThinkingPreset('{"reasoning_effort": reasoningLevel}'),
    ).toBe("openai-reasoning-effort");
    expect(detectThinkingPreset("{}")).toBeUndefined();
  });
});
