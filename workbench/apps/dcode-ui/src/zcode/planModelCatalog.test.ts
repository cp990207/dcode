import { describe, expect, it } from "vitest";
import {
  PLAN_MODEL_CATALOG,
  missingPlanModels,
  planModelCatalogFor,
  planModelConfig,
  planModelSummary,
} from "./planModelCatalog";

describe("planModelCatalog", () => {
  it("exposes the MiniMax plan and API templates", () => {
    expect(Object.keys(PLAN_MODEL_CATALOG)).toEqual(["minimax-m-plan-cn", "minimax"]);
    expect(planModelCatalogFor("minimax-m-plan-cn").map((entry) => entry.modelId)).toEqual([
      "DeepSeek-Flash",
    ]);
    expect(planModelCatalogFor("minimax").map((entry) => entry.modelId)).toEqual([
      "DeepSeek-Flash",
      "MiniMax-M4-Highspeed",
    ]);
    expect(planModelCatalogFor("kimi-code-cn")).toEqual([]);
    expect(planModelCatalogFor(undefined)).toEqual([]);
  });

  it("hides models the provider already owns, ignoring case", () => {
    expect(
      missingPlanModels("minimax-m-plan-cn", ["MiniMax-M4", "deepseek-flash"]).map(
        (entry) => entry.modelId,
      ),
    ).toEqual([]);
    expect(
      missingPlanModels("minimax", ["MiniMax-M4-Highspeed"]).map((entry) => entry.modelId),
    ).toEqual(["DeepSeek-Flash"]);
    expect(missingPlanModels("minimax", ["DeepSeek-Flash"]).map((entry) => entry.modelId)).toEqual([
      "MiniMax-M4-Highspeed",
    ]);
  });

  it("builds a model config with the vendor declared limits", () => {
    const [deepseek] = planModelCatalogFor("minimax-m-plan-cn");
    const config = planModelConfig(deepseek);
    expect(config.properties.contextWindow).toBe(1_000_000);
    expect(config.optionSpecs.maxOutputTokens.max).toBe(393_216);
    expect(config.optionSpecs.reasoningLevel.values).toEqual([
      "disabled",
      "low",
      "medium",
      "high",
      "xhigh",
      "max",
    ]);
    expect(config.optionSpecs.reasoningLevel.map).toContain('"thinking"');
    expect(config.optionSpecs.reasoningLevel.map).toContain("output_config");
  });

  it("keeps adaptive-only models without a disabled level", () => {
    const highspeed = planModelCatalogFor("minimax").find(
      (entry) => entry.modelId === "MiniMax-M4-Highspeed",
    );
    expect(highspeed).toBeDefined();
    expect(planModelConfig(highspeed!).optionSpecs.reasoningLevel.values).toEqual([
      "low",
      "medium",
      "high",
      "xhigh",
      "max",
    ]);
    expect(planModelConfig(highspeed!).optionSpecs.reasoningLevel.map).toContain("adaptive");
  });

  it("summarises the catalog entry for display", () => {
    const [deepseek] = planModelCatalogFor("minimax-m-plan-cn");
    expect(planModelSummary(deepseek)).toBe("上下文 1M · 输出 384K · 思考 low · medium · high · xhigh · max");
  });
});
