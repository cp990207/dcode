import { describe, expect, it } from "vitest";
import { formatModelLabel, formatThoughtLevel } from "./modelLabel";

describe("formatModelLabel", () => {
  it("prettifies common provider ids", () => {
    expect(formatModelLabel("deepseek-v4-pro")).toBe("DeepSeek V4 Pro");
    expect(formatModelLabel("deepseek-v4.1-flash")).toBe("DeepSeek V4.1 Flash");
    expect(formatModelLabel("glm-5")).toBe("GLM 5");
    expect(formatModelLabel("gpt-4o-mini")).toBe("GPT 4o Mini");
    expect(formatModelLabel("claude-sonnet-4-5-20250929")).toBe("Claude Sonnet 4 5 20250929");
    expect(formatModelLabel("qwen3-coder-plus")).toBe("Qwen3 Coder Plus");
  });

  it("keeps unknown ids readable and never empty", () => {
    expect(formatModelLabel("my_custom.model")).toBe("My Custom.model");
    expect(formatModelLabel("")).toBe("未选择模型");
    expect(formatModelLabel("   ")).toBe("未选择模型");
  });
});

describe("formatThoughtLevel", () => {
  it("maps known levels", () => {
    expect(formatThoughtLevel("max")).toBe("Max");
    expect(formatThoughtLevel("high")).toBe("High");
    expect(formatThoughtLevel("nothink")).toBe("不思考");
    expect(formatThoughtLevel("disabled")).toBe("关闭");
  });

  it("falls back to a capitalized raw value", () => {
    expect(formatThoughtLevel("deep")).toBe("Deep");
    expect(formatThoughtLevel("")).toBe("");
  });
});
