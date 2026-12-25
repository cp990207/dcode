import type { ModelToolCall, ModelToolDefinition } from "./ModelAdapter";
import type { WebMode } from "./types";

export const WEB_SEARCH_TOOL_NAME = "web_search";
export const MAX_SEARCH_QUERIES_PER_TURN = 2;
export const MAX_SEARCH_QUERY_CHARS = 300;

// Safety opt-out only: this guard can suppress searches, never trigger them.
const EXPLICIT_NO_WEB =
  /(?:不要|别|无需|不需要|禁止)\s*(?:联网|上网|搜索|查网页)|(?:不联网|不上网|不搜索)|(?:do\s+not|don'?t)\s+(?:search|use\s+the\s+web|go\s+online)/iu;

export function hasExplicitNoWebInstruction(text: string): boolean {
  return EXPLICIT_NO_WEB.test(text);
}

export const WEB_SEARCH_TOOL: ModelToolDefinition = {
  name: WEB_SEARCH_TOOL_NAME,
  description:
    "Search the public web for current or external information. Returns verified source IDs, titles, URLs, publication dates, and summaries.",
  parameters: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description:
          "A concise standalone web search query in the most effective language, resolving pronouns and relative dates from the conversation.",
      },
    },
    required: ["query"],
    additionalProperties: false,
  },
};

export function buildWebToolPlannerPrompt(input: {
  mode: Exclude<WebMode, "off">;
  now?: Date;
  timeZone?: string;
}): string {
  const timeZone = input.timeZone ?? "Asia/Shanghai";
  const now = input.now ?? new Date();
  const clock = new Intl.DateTimeFormat("zh-CN", {
    timeZone,
    dateStyle: "full",
    timeStyle: "long",
  }).format(now);
  return [
    "You decide whether the web_search tool is needed for the next assistant reply.",
    `Current local time: ${clock} (${timeZone}).`,
    "Call web_search when answering well requires fresh, external, or verifiable facts (news, weather, prices, exchange rates, scores, release versions, schedules, opening hours, exhibitions, current status), when the user asks to search or verify online, or when specific facts are uncertain and web evidence would materially improve accuracy.",
    "Do NOT call web_search for greetings, casual chat, general knowledge you already know, translation, rewriting, polishing, summarizing or formatting supplied or prior context, or creative writing. Words like 'today' or 'news' inside a translation request are not a reason to search.",
    "Use conversation history to resolve pronouns and follow-ups. Write one concise standalone `query` per search and express relative dates (today, tomorrow, this Saturday) as concrete dates computed from the current local date.",
    "Do not infer the user's city or location from IP or device data. If essential information such as city is missing and cannot be found in the conversation, do not call web_search; the assistant will ask a short clarifying question.",
    "Never call web_search when the user explicitly says not to search, not to go online, or not to use the web. This user instruction overrides every mode.",
    input.mode === "always"
      ? "Mode is ALWAYS: call web_search for every question you can act on, unless the user explicitly forbids web access."
      : "Mode is AUTO: call web_search only when it genuinely helps answer; otherwise return a normal response without calling any tool.",
  ].join("\n\n");
}

export function extractSearchQueries(input: {
  calls: readonly ModelToolCall[];
  mode: Exclude<WebMode, "off">;
  fallbackText: string;
  limit?: number;
}): string[] {
  const limit = Math.max(1, Math.min(4, input.limit ?? MAX_SEARCH_QUERIES_PER_TURN));
  const queries: string[] = [];
  const seen = new Set<string>();
  for (const call of input.calls) {
    if (call.name !== WEB_SEARCH_TOOL_NAME) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(call.arguments) as unknown;
    } catch {
      continue;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) continue;
    const raw = (parsed as { query?: unknown }).query;
    if (typeof raw !== "string") continue;
    const compact = raw.replace(/\s+/gu, " ").trim();
    if (!compact) continue;
    const query = Array.from(compact).slice(0, MAX_SEARCH_QUERY_CHARS).join("");
    const key = query.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    queries.push(query);
    if (queries.length >= limit) break;
  }
  if (queries.length === 0 && input.mode === "always") {
    const fallback = input.fallbackText.replace(/\s+/gu, " ").trim();
    if (fallback) return [Array.from(fallback).slice(0, MAX_SEARCH_QUERY_CHARS).join("")];
  }
  return queries;
}
