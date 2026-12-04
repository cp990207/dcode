/**
 * Curated Provider templates for the settings "add provider" flow. The core
 * already ships 34 templates with exact plan/API endpoints; this module only
 * selects, groups, and labels the ones users ask for most.
 */

export type ProviderPresetVendor = "Kimi" | "MiniMax" | "GLM" | "DeepSeek";
export type ProviderPresetFlavor = "plan" | "api";
export type ProviderApiProtocol =
  | "anthropic-messages"
  | "openai-chat-completions"
  | "openai-responses";

export interface ProviderPresetDefinition {
  templateId: string;
  vendor: ProviderPresetVendor;
  flavor: ProviderPresetFlavor;
  title: string;
  description: string;
}

export interface ResolvedProviderPreset extends ProviderPresetDefinition {
  template: any;
  badge: string;
  protocolLabel: string;
  baseUrl: string;
  modelCount: number;
}

export interface ProviderPresetGroup {
  vendor: ProviderPresetVendor;
  presets: ResolvedProviderPreset[];
}

export interface ProviderPresetResolution {
  groups: ProviderPresetGroup[];
  recommendedIds: Set<string>;
}

const VENDOR_ORDER: ProviderPresetVendor[] = ["Kimi", "MiniMax", "GLM", "DeepSeek"];

/** Order inside each vendor: subscription plans first, then API direct. */
export const RECOMMENDED_PROVIDER_PRESETS: readonly ProviderPresetDefinition[] = [
  {
    templateId: "kimi-code-cn",
    vendor: "Kimi",
    flavor: "plan",
    title: "Kimi Code（国内）",
    description: "Coding Plan 订阅，使用 api.kimi.com 端点",
  },
  {
    templateId: "kimi-code-intl",
    vendor: "Kimi",
    flavor: "plan",
    title: "Kimi Code（国际）",
    description: "Coding Plan 订阅，使用 api.kimi.ai 端点",
  },
  {
    templateId: "moonshot-kimi",
    vendor: "Kimi",
    flavor: "api",
    title: "Moonshot Kimi API",
    description: "按量计费 Key，Anthropic 兼容端点",
  },
  {
    templateId: "minimax-m-plan-cn",
    vendor: "MiniMax",
    flavor: "plan",
    title: "MiniMax M Plan",
    description: "M Plan 订阅，使用 api.minimax.cn 端点",
  },
  {
    templateId: "minimax",
    vendor: "MiniMax",
    flavor: "api",
    title: "MiniMax API",
    description: "按量计费 Key，Anthropic 兼容端点",
  },
  {
    templateId: "zai-api",
    vendor: "GLM",
    flavor: "plan",
    title: "Z.ai Coding Plan",
    description: "Z.ai 订阅计划，使用 Anthropic 兼容端点",
  },
  {
    templateId: "bigmodel-api",
    vendor: "GLM",
    flavor: "plan",
    title: "BigModel Coding Plan",
    description: "智谱 BigModel 订阅计划，国内端点",
  },
  {
    templateId: "zai-standard-api",
    vendor: "GLM",
    flavor: "api",
    title: "Z.ai API",
    description: "按量计费 Key，OpenAI 兼容端点",
  },
  {
    templateId: "bigmodel-standard-api",
    vendor: "GLM",
    flavor: "api",
    title: "BigModel API",
    description: "按量计费 Key，OpenAI 兼容端点",
  },
  {
    templateId: "deepseek",
    vendor: "DeepSeek",
    flavor: "api",
    title: "DeepSeek API",
    description: "按量计费 Key，Anthropic 兼容端点",
  },
];

const PROTOCOL_LABELS: Record<ProviderApiProtocol, string> = {
  "anthropic-messages": "Anthropic 协议",
  "openai-chat-completions": "OpenAI Chat",
  "openai-responses": "OpenAI Responses",
};

export function providerPresetBadge(flavor: ProviderPresetFlavor): string {
  return flavor === "plan" ? "套餐" : "API 直连";
}

export function providerProtocolLabel(type: string | undefined): string {
  return PROTOCOL_LABELS[type as ProviderApiProtocol] ?? type ?? "未知协议";
}

export function providerPresetModelCount(template: any): number {
  return Array.isArray(template?.config?.builtinModelIds)
    ? template.config.builtinModelIds.length
    : 0;
}

export function providerPresetTemplateIds(
  definitions: readonly ProviderPresetDefinition[] = RECOMMENDED_PROVIDER_PRESETS,
): Set<string> {
  return new Set(definitions.map((definition) => definition.templateId));
}

/**
 * Resolve curated cards against the templates the core actually returned.
 * Missing template ids are hidden instead of failing the settings page.
 */
export function resolveProviderPresets(
  templates: readonly any[],
  definitions: readonly ProviderPresetDefinition[] = RECOMMENDED_PROVIDER_PRESETS,
): ProviderPresetResolution {
  const byId = new Map<string, any>();
  for (const template of templates) {
    const id = String(template?.templateId ?? "");
    if (id) byId.set(id, template);
  }
  const groups = VENDOR_ORDER.map((vendor) => ({
    vendor,
    presets: definitions
      .filter((definition) => definition.vendor === vendor)
      .flatMap((definition) => {
        const template = byId.get(definition.templateId);
        if (!template) return [];
        return [
          {
            ...definition,
            template,
            badge: providerPresetBadge(definition.flavor),
            protocolLabel: providerProtocolLabel(template?.config?.api?.type),
            baseUrl: String(template?.config?.api?.baseUrl ?? ""),
            modelCount: providerPresetModelCount(template),
          } satisfies ResolvedProviderPreset,
        ];
      }),
  })).filter((group) => group.presets.length > 0);
  return { groups, recommendedIds: providerPresetTemplateIds(definitions) };
}

/** Everything not surfaced as a recommended card, for the "all templates" list. */
export function remainingProviderTemplates(
  templates: readonly any[],
  recommendedIds: ReadonlySet<string>,
): any[] {
  return templates.filter((template) => !recommendedIds.has(String(template?.templateId ?? "")));
}
