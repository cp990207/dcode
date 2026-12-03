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
  system: ["system_prompt", "meta_user_context", "skills", "tool_prompt"],
  tools: ["system_tool_schemas", "mcp_tool_schemas"],
  messages: ["messages"],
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

/**
 * Split the character breakdown into the three reading groups, then distribute
 * the provider-reported used-token total by character share. The total stays
 * exact; only the per-group token figures are heuristic (rendered with "~").
 */
export function contextGroups(info: ContextInfo): ContextGroup[] {
  const totalChars = info.breakdown.reduce(
    (sum, item) => sum + (Number.isFinite(item.chars) && item.chars > 0 ? item.chars : 0),
    0,
  );
  if (totalChars <= 0) return [];

  const chars = new Map<ContextGroupKey, number>();
  for (const item of info.breakdown) {
    if (!Number.isFinite(item.chars) || item.chars <= 0) continue;
    const key = sourceGroup(item.source);
    chars.set(key, (chars.get(key) ?? 0) + item.chars);
  }

  const used = Number.isFinite(info.used) && info.used > 0 ? info.used : 0;
  const percent = Number.isFinite(info.percent) ? Math.min(100, Math.max(0, info.percent)) : 0;
  const order: ContextGroupKey[] = ["system", "tools", "messages"];
  if ((chars.get("other") ?? 0) > 0) order.push("other");

  return order.map((key) => {
    const groupChars = chars.get(key) ?? 0;
    const share = groupChars / totalChars;
    return {
      key,
      label: GROUP_LABELS[key],
      chars: groupChars,
      tokens: Math.round(used * share),
      share,
      width: percent * share,
    };
  });
}
