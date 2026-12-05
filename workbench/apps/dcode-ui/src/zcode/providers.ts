export interface ProviderDraft {
  templateId?: string;
  providerName?: string;
  apiKey?: string;
  baseUrl?: string;
}

export interface ProviderUpdateDraft {
  apiKey?: string;
  clearApiKey?: boolean;
  baseUrl?: string;
  protocol?: string;
}

const FALLBACK_API_TYPE = "anthropic-messages";

function apiTypeOf(template: any): string | undefined {
  const type = template?.config?.api?.type;
  return typeof type === "string" && type ? type : undefined;
}

function accessTypeOf(template: any): string {
  const type = template?.config?.access?.type;
  // Coding-plan templates must keep their dedicated access type; downgrading
  // them to "api-key" loses the plan semantics inside the core.
  return type === "zhipu-coding-plan-api-key" ? type : "api-key";
}

/**
 * 新建 Provider 的个人层配置：只写 access/visibility（以及可选 api 覆盖）。
 * group 与 builtinModelIds 由模板继承，服务端明确禁止出现在 initialConfig。
 */
export function buildNewProviderConfig(template: any, draft: ProviderDraft): Record<string, any> {
  const apiKey = draft.apiKey?.trim();
  if (!apiKey) throw new Error("API Key 不能为空");
  const managementUrl = template?.config?.access?.apiKeyManagementUrl;
  const config: Record<string, any> = {
    access: {
      type: accessTypeOf(template),
      apiKey,
      ...(typeof managementUrl === "string" && managementUrl
        ? { apiKeyManagementUrl: managementUrl }
        : {}),
    },
    visibility: "visible",
  };
  const baseUrl = draft.baseUrl?.trim();
  if (baseUrl) {
    const type = apiTypeOf(template);
    if (!type) throw new Error("该模板没有 API 类型，不能覆盖 Base URL");
    config.api = { type, baseUrl };
  }
  return config;
}

/**
 * 更新已有 Provider：以 personalConfig 为基线，只覆盖用户实际填写的字段。
 * API Key 留空表示保留原值；Base URL 留空表示保留模板/原值。
 */
export function buildProviderOverlay(
  provider: any,
  draft: ProviderUpdateDraft,
): Record<string, any> {
  const base: Record<string, any> = { ...(provider?.personalConfig ?? {}) };
  const nextKey = draft.apiKey?.trim();
  const existingAccess =
    base.access && typeof base.access === "object" ? { ...base.access } : {};
  const effectiveAccess =
    provider?.effectiveConfig?.access ?? provider?.effectiveBuiltinConfig?.access;
  if (nextKey) {
    base.access = {
      ...existingAccess,
      // Editing a Coding Plan key must not silently downgrade it to a plain
      // API-key provider; preserve whatever the template/core established.
      type: accessTypeOf({
        config: { access: existingAccess.type ? existingAccess : effectiveAccess },
      }),
      apiKey: nextKey,
    };
  } else if (draft.clearApiKey) {
    // Clearing is an explicit user action: keep the access type and its
    // management URL, but remove the stored key so the Provider becomes a
    // non-executable draft instead of silently keeping the old credential.
    const cleared = { ...existingAccess };
    delete cleared.apiKey;
    base.access = {
      ...cleared,
      type: accessTypeOf({ config: { access: cleared.type ? cleared : effectiveAccess } }),
    };
  } else if (!existingAccess.type) {
    // Saving an endpoint-only change on a template Provider must not replace
    // a Coding Plan access type with the generic api-key type.
    base.access = {
      ...existingAccess,
      type: accessTypeOf({ config: { access: effectiveAccess } }),
    };
  }
  if (!base.visibility) base.visibility = "visible";

  const baseUrl = draft.baseUrl?.trim();
  const protocol = draft.protocol?.trim();
  if (baseUrl || protocol) {
    const existingApi =
      base.api && typeof base.api === "object" ? { ...base.api } : {};
    const effectiveApi = provider?.effectiveConfig?.api ?? provider?.effectiveBuiltinConfig?.api;
    const type = protocol || existingApi.type || effectiveApi?.type || FALLBACK_API_TYPE;
    base.api = {
      ...existingApi,
      type,
      ...(baseUrl
        ? { baseUrl }
        : existingApi.baseUrl
          ? { baseUrl: existingApi.baseUrl }
          : {}),
    };
  }
  return base;
}

export function providerKeyConfigured(provider: any): boolean {
  return Boolean(
    provider?.personalConfig?.access?.apiKey || provider?.effectiveConfig?.access?.apiKey,
  );
}

export type ProviderKind = "account" | "template" | "custom" | "builtin";

/** 账户 Provider、模板 Provider、个人自定义 Provider 与纯内置 Provider 的展示分流。 */
export function providerKind(provider: any): ProviderKind {
  if (provider?.accountState) return "account";
  if (provider?.templateId) return "template";
  if (provider?.personalConfig) return "custom";
  return "builtin";
}

export function accountStatusLabel(state: any): string | undefined {
  if (!state) return undefined;
  if (state.availability === "available") return state.entitled ? "账户可用" : "账户无权限";
  if (state.availability === "pending") return "待授权";
  if (state.availability === "unavailable") return "账户不可用";
  return "账户未知";
}

/**
 * Settings only manages Providers the user added. ZCode's account Providers
 * (`account:*`, access.type=zhipu-account) and pure built-in Providers are
 * supplied by the core and have no key/model editing surface here.
 */
export function visibleProviders<T>(providers: readonly T[]): T[] {
  return providers.filter((provider) => {
    const kind = providerKind(provider);
    return kind === "template" || kind === "custom";
  });
}

export function providerModelTotal(provider: any): number {
  return Array.isArray(provider?.models) ? provider.models.length : 0;
}

export function providerTemplateLabel(template: any, locale = "zh-CN"): string {
  const names = template?.templateNameMap ?? {};
  return String(
    names[locale] ??
      names["zh-CN"] ??
      names["en-US"] ??
      template?.templateId ??
      "unknown-template",
  );
}

export function providerModelNames(provider: any, limit = 6): string[] {
  const models = Array.isArray(provider?.models) ? provider.models : [];
  return models.slice(0, limit).map((model: any) => String(model.modelId));
}

/** Searchable provider text: name, ids, template and model ids. */
export function providerSearchText(provider: any): string {
  return [
    provider?.providerName,
    provider?.providerId,
    provider?.templateId,
    ...providerModelNames(provider, 100),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/** Case-insensitive filter used by the settings page. */
export function filterProviders<T>(providers: readonly T[], query: string): readonly T[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return providers;
  return providers.filter((provider) => providerSearchText(provider).includes(needle));
}
