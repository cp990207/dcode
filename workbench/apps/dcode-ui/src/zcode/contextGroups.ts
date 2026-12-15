import type { ContextInfo } from "./context";

export type ContextGroupKey = "system" | "tools" | "messages" | "other";

export interface ContextGroup {
  key: ContextGroupKey;
  label: string;
  chars: number;
  tokens: number;
  share: number;
  /** Share of the provider-reported occupancy, in percent (0…100). */
  width: number;
}

/**
 * The core reports raw composition sources in characters; the popover presents
 * the DSH three-part reading (system prompt / tools / conversation). Unknown
 * sources are kept in a trailing "其他" group instead of being dropped.
 */
const GROUP_SOURCES: Record<Exclude<ContextGroupKey, "other">, readonly string[]> = {
  system: ["system_prompt", "meta_user_context", "reminders", "skills", "tool_prompt"],
  tools: [
    "system_tool_schemas",
    "mcp_tool_schemas",
    "app_tool_schemas",
    "deferred_tool_schemas",
  ],
  messages: ["messages", "compact_summary"],
};

const GROUP_LABELS: Record<ContextGroupKey, string> = {
  system: "系统提示词",
  tools: "工具定义",
  messages: "对话消息",
  other: "其他",
};

const SOURCE_GROUPS = new Map<string, ContextGroupKey>(
  (Object.entries(GROUP_SOURCES) as Array<[Exclude<ContextGroupKey, "other">, readonly string[]]>)
    .flatMap(([key, sources]) => sources.map((source) => [source, key] as const)),
);

function sourceGroup(source: string): ContextGroupKey {
  return SOURCE_GROUPS.get(source) ?? "other";
}

function numberOrZero(value: unknown): number {
  return Number.isFinite(value) ? Math.max(0, Number(value)) : 0;
}

function groupsFromValues(
  info: ContextInfo,
  entries: ReadonlyArray<{ source: string; value: number }>,
): ContextGroup[] {
  const total = entries.reduce(
    (sum, item) => sum + (Number.isFinite(item.value) && item.value > 0 ? item.value : 0),
    0,
  );
  if (total <= 0) return [];

  const values = new Map<ContextGroupKey, number>();
  for (const item of entries) {
    if (!Number.isFinite(item.value) || item.value <= 0) continue;
    const key = sourceGroup(item.source);
    values.set(key, (values.get(key) ?? 0) + item.value);
  }

  const used = Number.isFinite(info.used) && info.used > 0 ? info.used : 0;
  const percent = Number.isFinite(info.percent) ? Math.min(100, Math.max(0, info.percent)) : 0;
  const order: ContextGroupKey[] = ["system", "tools", "messages"];
  if ((values.get("other") ?? 0) > 0) order.push("other");

  return order.map((key) => {
    const value = values.get(key) ?? 0;
    const share = value / total;
    return {
      key,
      label: GROUP_LABELS[key],
      chars: value,
      tokens: Math.round(used * share),
      share,
      width: percent * share,
    };
  });
}

/**
 * Split the character breakdown into the three reading groups, then distribute
 * the provider-reported used-token total by character share. The total stays
 * exact; only the per-group token figures are heuristic (rendered with "~").
 */
export function contextGroups(info: ContextInfo): ContextGroup[] {
  return groupsFromValues(
    info,
    info.breakdown.map((item) => ({ source: item.source, value: item.chars })),
  );
}

/**
 * The Session Panel can receive the richer getContextComposition projection even
 * when the V4 snapshot has no character breakdown. Prefer the snapshot groups,
 * then fall back to composition token categories using the same three-way
 * reading as the compact DSH card.
 */
export function contextSummaryGroups(info: ContextInfo, composition?: unknown): ContextGroup[] {
  const groups = contextGroups(info);
  if (groups.length > 0) return groups;
  const categories = Array.isArray((composition as any)?.categories)
    ? (composition as { categories: any[] }).categories
    : [];
  return groupsFromValues(
    info,
    categories.map((category) => ({
      source: typeof category?.id === "string" ? category.id : "",
      value: numberOrZero(category?.tokens),
    })),
  );
}
