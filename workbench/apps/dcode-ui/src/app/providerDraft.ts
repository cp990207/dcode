import {
  DEFAULT_THINKING_LEVELS,
  THINKING_PRESETS,
  defaultThinkingPreset,
  parseThinkingLevels,
  type CustomModelDraft,
  type ThinkingPresetId,
} from "../zcode/customProvider";

function compactMap(value: string): string {
  return value.replace(/\s+/gu, "").replace(/'/gu, '"');
}

/** Exact preset match, so a hand-edited map stays in the custom editor. */
export function detectThinkingPreset(map: string): ThinkingPresetId | undefined {
  const target = compactMap(map);
  if (!target) return undefined;
  return THINKING_PRESETS.find(
    (preset) => preset.id !== "custom" && compactMap(preset.map) === target,
  )?.id;
}

export function modelEffectiveConfig(model: any): Record<string, any> {
  return model?.effectiveConfig ?? model?.personalExactConfig ?? {};
}

export function modelToDraft(model: any, protocol: string): CustomModelDraft {
  const config = modelEffectiveConfig(model);
  const reasoning = config?.optionSpecs?.reasoningLevel;
  const values: string[] = Array.isArray(reasoning?.values)
    ? reasoning.values.map((value: unknown) => String(value))
    : [];
  const thinking = values.length > 0 && values.some((value) => value !== "disabled");
  const map = typeof reasoning?.map === "string" ? reasoning.map : "";
  const preset = detectThinkingPreset(map);
  return {
    id: String(model?.modelId ?? ""),
    thinking,
    thinkingLevels:
      thinking && values.length > 0 ? values.join(", ") : DEFAULT_THINKING_LEVELS,
    thinkingPreset:
      preset ?? (map ? "custom" : defaultThinkingPreset(protocol)),
    thinkingMap: map,
    contextWindow:
      config?.properties?.contextWindow !== undefined
        ? String(config.properties.contextWindow)
        : "",
    maxOutputTokens:
      config?.optionSpecs?.maxOutputTokens?.max !== undefined
        ? String(config.optionSpecs.maxOutputTokens.max)
        : "",
  };
}

export function modelThinkingSummary(model: any, protocol: string): string {
  const draft = modelToDraft(model, protocol);
  if (!draft.thinking) return "不支持思考";
  const levels = parseThinkingLevels(draft.thinkingLevels).filter(
    (level) => level !== "disabled" && level !== "off",
  );
  return levels.length > 0 ? levels.join(" · ") : "思考等级未设置";
}

/** One-line summary for a folded model row while it is being drafted. */
export function modelDraftSummary(draft: CustomModelDraft): string {
  const parts: string[] = [];
  if (draft.thinking) {
    const levels = parseThinkingLevels(draft.thinkingLevels);
    parts.push(levels.length > 0 ? `思考 ${levels.join(" · ")}` : "思考等级未设置");
  } else {
    parts.push("不发送思考参数");
  }
  const context = String(draft.contextWindow ?? "").trim();
  if (context) parts.push(`上下文 ${context}`);
  const output = String(draft.maxOutputTokens ?? "").trim();
  if (output) parts.push(`输出 ${output}`);
  return parts.join(" · ");
}

export function modelContextSummary(model: any): string | undefined {
  const value = modelEffectiveConfig(model)?.properties?.contextWindow;
  if (!value) return undefined;
  if (value >= 1_000_000) return `${Math.round(value / 100_000) / 10}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`;
  return String(value);
}

/** Re-key levels when switching to the on/off preset; keep custom lists intact. */
export function levelsForPreset(
  current: string,
  preset: ThinkingPresetId | string,
): string {
  if (preset === "toggle") return "disabled, enabled";
  if (parseThinkingLevels(current).every((value) => value === "disabled" || value === "enabled")) {
    return DEFAULT_THINKING_LEVELS;
  }
  return current;
}
