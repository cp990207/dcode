export type ProviderProtocol =
  | "openai-chat-completions"
  | "openai-responses"
  | "anthropic-messages";

export interface CustomProtocolOption {
  id: ProviderProtocol;
  label: string;
  short: string;
  baseUrlPlaceholder: string;
}

export const CUSTOM_PROTOCOLS: readonly CustomProtocolOption[] = [
  {
    id: "openai-chat-completions",
    label: "OpenAI Chat Completions",
    short: "OpenAI Chat",
    baseUrlPlaceholder: "https://api.example.com/v1",
  },
  {
    id: "openai-responses",
    label: "OpenAI Responses",
    short: "OpenAI Responses",
    baseUrlPlaceholder: "https://api.openai.com/v1",
  },
  {
    id: "anthropic-messages",
    label: "Anthropic Messages",
    short: "Anthropic",
    baseUrlPlaceholder: "https://api.anthropic.com/v1",
  },
] as const;

export type ThinkingPresetId =
  | "openai-effort"
  | "openai-reasoning-effort"
  | "anthropic-effort"
  | "anthropic-adaptive"
  | "toggle"
  | "custom";

export interface ThinkingPreset {
  id: ThinkingPresetId;
  label: string;
  map: string;
}

export const THINKING_PRESETS: readonly ThinkingPreset[] = [
  {
    id: "openai-effort",
    label: "OpenAI reasoning.effort",
    map: '{\n  "reasoning": {\n    "effort": reasoningLevel\n  }\n}',
  },
  {
    id: "openai-reasoning-effort",
    label: "OpenAI reasoning_effort",
    map: '{\n  "reasoning_effort": reasoningLevel\n}',
  },
  {
    id: "anthropic-effort",
    label: "Anthropic thinking + output effort",
    map:
      '{\n  "thinking": {\n    "type": "enabled"\n  },\n  "output_config": {\n    "effort": reasoningLevel\n  }\n}',
  },
  {
    id: "anthropic-adaptive",
    label: "Anthropic adaptive thinking",
    map:
      '{\n  "thinking": {\n    "type": "adaptive"\n  },\n  "output_config": {\n    "effort": reasoningLevel\n  }\n}',
  },
  {
    id: "toggle",
    label: "仅开关（thinking on/off）",
    map:
      'reasoningLevel == "disabled"\n  ? { "thinking": { "type": "disabled" } }\n  : { "thinking": { "type": "enabled" } }',
  },
  {
    id: "custom",
    label: "自定义 JSON",
    map: "",
  },
] as const;

export const DEFAULT_THINKING_LEVELS = "low, medium, high";
export const TOGGLE_THINKING_LEVELS = "disabled, enabled";

export function protocolOption(protocol: string): CustomProtocolOption {
  return CUSTOM_PROTOCOLS.find((item) => item.id === protocol) ?? CUSTOM_PROTOCOLS[0];
}

/** Protocol-specific first guess; users can switch presets or edit the JSON. */
export function defaultThinkingPreset(protocol: string): ThinkingPresetId {
  if (protocol === "openai-responses") return "openai-effort";
  if (protocol === "anthropic-messages") return "anthropic-effort";
  return "openai-reasoning-effort";
}

export function thinkingPresetMap(
  preset: ThinkingPresetId | string,
  customMap?: string,
): string {
  if (preset === "custom") return (customMap ?? "").trim();
  return THINKING_PRESETS.find((item) => item.id === preset)?.map ?? "";
}

/** Comma/space separated levels; order and first occurrence win. */
export function parseThinkingLevels(text: string): string[] {
  const seen = new Set<string>();
  const levels: string[] = [];
  for (const part of String(text ?? "").split(/[,，\s]+/u)) {
    const value = part.trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    levels.push(value);
  }
  return levels;
}

export interface CustomModelDraft {
  id: string;
  thinking: boolean;
  thinkingLevels: string;
  thinkingPreset: ThinkingPresetId | string;
  thinkingMap: string;
  contextWindow?: string;
  maxOutputTokens?: string;
}

export interface CustomProviderDraft {
  name: string;
  protocol: ProviderProtocol | string;
  baseUrl: string;
  apiKey: string;
  models: readonly CustomModelDraft[];
}

export function emptyModelDraft(): CustomModelDraft {
  return {
    id: "",
    thinking: false,
    thinkingLevels: DEFAULT_THINKING_LEVELS,
    thinkingPreset: "openai-reasoning-effort",
    thinkingMap: "",
  };
}

function parsePositiveInteger(value: string | undefined, label: string): number | undefined {
  const text = String(value ?? "").trim();
  if (!text) return undefined;
  const parsed = Number(text);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${label}必须是正整数`);
  }
  return parsed;
}

function assertHttpUrl(value: string): string {
  const trimmed = value.trim();
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("Base URL 不是合法 URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Base URL 只支持 HTTP(S)");
  }
  return trimmed;
}

function assertThinkingMap(map: string): string {
  const text = map.trim();
  if (!text) throw new Error("思考参数映射不能为空");
  // Option maps are JSON-like CEL with bare variables such as
  // `{"effort": reasoningLevel}`, so JSON.parse is not applicable. Only catch
  // unbalanced braces/parens here; the core compiles the map on save.
  const stripped = text
    .replace(/"(?:\\.|[^"\\])*"/gu, '""')
    .replace(/'(?:\\.|[^'\\])*'/gu, "''");
  let braces = 0;
  let parens = 0;
  for (const char of stripped) {
    if (char === "{") braces += 1;
    else if (char === "}") braces -= 1;
    else if (char === "(") parens += 1;
    else if (char === ")") parens -= 1;
    if (braces < 0 || parens < 0) throw new Error("思考参数映射括号不匹配");
  }
  if (braces !== 0 || parens !== 0) throw new Error("思考参数映射括号不匹配");
  return text;
}

/**
 * Provider-level personal config. Deliberately omits `group`,
 * `builtinModelIds`, `personalModelIds` and `modelOrder`: models must be
 * added through `addPersonalModel` so the core can attach a model rule.
 */
export function buildCustomProviderConfig(draft: CustomProviderDraft): Record<string, any> {
  const protocol = protocolOption(draft.protocol);
  const baseUrl = assertHttpUrl(draft.baseUrl);
  const apiKey = draft.apiKey.trim();
  return {
    visibility: "visible",
    access: {
      type: "api-key",
      ...(apiKey ? { apiKey } : {}),
    },
    api: {
      type: protocol.id,
      baseUrl,
    },
  };
}

/** Sparse model config for `addPersonalModel(..., useRecommendedConfig=true)`. */
export function buildModelConfig(
  draft: CustomModelDraft,
  protocol: string,
): Record<string, any> {
  const modelId = draft.id.trim();
  if (!modelId) throw new Error("模型 ID 不能为空");

  const optionSpecs: Record<string, any> = {};
  if (draft.thinking) {
    const levels = parseThinkingLevels(draft.thinkingLevels);
    if (levels.length === 0) throw new Error("思考等级不能为空");
    const preset =
      draft.thinkingPreset === "custom"
        ? "custom"
        : (draft.thinkingPreset || defaultThinkingPreset(protocol));
    const map = assertThinkingMap(thinkingPresetMap(preset, draft.thinkingMap));
    optionSpecs.reasoningLevel = { values: levels, map };
  } else {
    optionSpecs.reasoningLevel = { values: ["disabled"], map: "{}" };
  }

  const maxOutputTokens = parsePositiveInteger(draft.maxOutputTokens, "最大输出 tokens");
  if (maxOutputTokens !== undefined) optionSpecs.maxOutputTokens = { max: maxOutputTokens };

  const contextWindow = parsePositiveInteger(draft.contextWindow, "上下文窗口");
  return {
    ...(contextWindow !== undefined ? { properties: { contextWindow } } : {}),
    optionSpecs,
  };
}

/** Returns a human-readable error, or undefined when the draft is savable. */
export function validateCustomProvider(draft: CustomProviderDraft): string | undefined {
  try {
    if (!CUSTOM_PROTOCOLS.some((item) => item.id === draft.protocol)) {
      throw new Error("请选择 API 协议");
    }
    assertHttpUrl(draft.baseUrl);
    if (draft.models.length === 0) throw new Error("至少添加一个模型");
    const ids = new Set<string>();
    for (const model of draft.models) {
      const id = model.id.trim();
      if (!id) throw new Error("模型 ID 不能为空");
      if (ids.has(id)) throw new Error(`模型 ID 重复：${id}`);
      ids.add(id);
      buildModelConfig(model, draft.protocol);
    }
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
