import type { ContextInfo } from "./context";
import type { Row } from "./rows";

export type InsightBucketKey = "input" | "cacheRead" | "cacheWrite" | "output";

export interface InsightRequest {
  id: string;
  messageId: string;
  partId: string;
  at: number;
  turn: number;
  step: number;
  input: number;
  output: number;
  reasoning: number;
  cacheRead: number;
  cacheWrite: number;
  total: number;
  summary: string;
}

export interface InsightDeltaPart {
  key: InsightBucketKey;
  value: number;
}

export interface InsightDeltaStep {
  request: InsightRequest;
  parts: InsightDeltaPart[];
  gross: number;
  net: number;
}

export interface InsightToolCount {
  name: string;
  count: number;
}

export interface InsightTodo {
  content: string;
  status: "pending" | "in_progress" | "completed";
  priority?: "high" | "medium" | "low";
}

export interface InsightEvent {
  id: string;
  at: number;
  kind: "compaction" | "model" | "subagent" | "skill" | "todo";
  label: string;
}

export type ContextPartKey =
  | "system"
  | "tools"
  | "user"
  | "inject"
  | "skill"
  | "assistant"
  | "tool";

export interface ContextPart {
  key: ContextPartKey;
  label: string;
  tokens: number;
  color: string;
}

export interface SessionInsights {
  sessionId: string;
  composition?: Record<string, any>;
  subagentSnapshot?: any;
  requests: InsightRequest[];
  toolCalls: number;
  tools: InsightToolCount[];
  commandRuns: number;
  skillLoads: number;
  skills: string[];
  todos: InsightTodo[];
  events: InsightEvent[];
  messageChars: { user: number; assistant: number; tool: number };
  messageCount: number;
  truncated: boolean;
}

export const CONTEXT_PART_META: Record<ContextPartKey, { label: string; color: string }> = {
  system: { label: "系统提示词", color: "var(--chart-context-system)" },
  tools: { label: "工具定义", color: "var(--chart-context-tools)" },
  user: { label: "用户消息", color: "var(--chart-context-user)" },
  inject: { label: "注入上下文", color: "var(--chart-context-inject)" },
  skill: { label: "技能注入", color: "var(--chart-context-skill)" },
  assistant: { label: "助手回复", color: "var(--chart-context-assistant)" },
  tool: { label: "工具结果", color: "var(--chart-context-tool)" },
};

function numberOrZero(value: unknown): number {
  return Number.isFinite(value) ? Math.max(0, Number(value)) : 0;
}

function textOf(part: any): string {
  if (typeof part?.text === "string") return part.text;
  if (typeof part?.output === "string") return part.output;
  return "";
}

function toolNameOf(part: any): string {
  return typeof part?.tool === "string" ? part.tool : "unknown";
}

function isCommandTool(name: string): boolean {
  return /^(?:bash|pwsh|powershell|shell|terminal)$/i.test(name);
}

function isSkillTool(name: string): boolean {
  return /^skill(?::|$)/i.test(name);
}

function skillNameOf(part: any): string | undefined {
  const state = part?.state;
  const input = state?.input ?? {};
  const candidate = input.skill ?? input.name ?? input.skillName;
  if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
  if (typeof input.args === "string" && input.args.trim()) return input.args.trim().slice(0, 80);
  return undefined;
}

function todoStatus(value: unknown): InsightTodo["status"] {
  if (value === "completed" || value === "in_progress" || value === "inProgress") {
    return value === "inProgress" ? "in_progress" : value;
  }
  return "pending";
}

function normalizeTodo(value: any): InsightTodo | undefined {
  if (typeof value?.content !== "string" || !value.content.trim()) return undefined;
  return {
    content: value.content.trim(),
    status: todoStatus(value.status),
    ...(value.priority === "high" || value.priority === "medium" || value.priority === "low"
      ? { priority: value.priority }
      : {}),
  };
}

function messageSummary(message: any): string {
  const pieces: string[] = [];
  for (const part of Array.isArray(message?.parts) ? message.parts : []) {
    if (part?.type === "text" && typeof part.text === "string") pieces.push(part.text);
    if (part?.type === "tool") pieces.push(toolNameOf(part));
  }
  return pieces.join(" · ").replace(/\s+/g, " ").trim().slice(0, 180);
}

/** Normalize the existing readSession snapshot into the Session Panel data model. */
export function normalizeSessionInsights(
  snapshot: any,
  composition: any,
  sessionId: string,
  messageLimit?: number,
): SessionInsights {
  const messages = Array.isArray(snapshot?.messages) ? snapshot.messages : [];
  const requests: InsightRequest[] = [];
  const tools = new Map<string, number>();
  const skills = new Set<string>();
  const events: InsightEvent[] = [];
  const messageChars = { user: 0, assistant: 0, tool: 0 };
  let turn = 0;
  let step = 0;
  let commandRuns = 0;
  let skillLoads = 0;
  let toolCalls = 0;

  for (const message of messages) {
    const role = message?.info?.role;
    const semantics = message?.info?.semantics;
    if (
      role === "user" &&
      (semantics?.kind === undefined ||
        semantics.kind === "user_prompt" ||
        semantics.kind === "slash_command")
    ) {
      turn += 1;
    }
    const parts = Array.isArray(message?.parts) ? message.parts : [];
    for (const part of parts) {
      const at = numberOrZero(message?.info?.time?.completed ?? message?.info?.time?.created);
      if (part?.type === "text" || part?.type === "reasoning") {
        messageChars[role === "user" ? "user" : "assistant"] += textOf(part).length;
      }
      if (part?.type === "tool") {
        toolCalls += 1;
        const name = toolNameOf(part);
        tools.set(name, (tools.get(name) ?? 0) + 1);
        if (isCommandTool(name)) commandRuns += 1;
        if (isSkillTool(name)) {
          skillLoads += 1;
          const skillName = skillNameOf(part);
          if (skillName) skills.add(skillName);
        }
        const state = part.state;
        messageChars.tool +=
          (typeof state?.output === "string" ? state.output.length : 0) +
          (typeof state?.error === "string" ? state.error.length : 0) +
          (typeof state?.raw === "string" ? state.raw.length : 0);
      }
      if (part?.type === "step-finish") {
        step += 1;
        const tokens = part.tokens ?? {};
        const input = numberOrZero(tokens.input);
        const output = numberOrZero(tokens.output);
        requests.push({
          id: `${String(part.messageId ?? "")}:${String(part.partId ?? step)}`,
          messageId: String(part.messageId ?? ""),
          partId: String(part.partId ?? ""),
          at,
          turn: Math.max(1, turn),
          step,
          input,
          output,
          reasoning: numberOrZero(tokens.reasoning),
          cacheRead: numberOrZero(tokens.cache?.read),
          cacheWrite: numberOrZero(tokens.cache?.write),
          total: input + output,
          summary: messageSummary(message),
        });
      }
      if (part?.type === "compaction" || part?.type === "timeline") {
        const kind =
          part.type === "compaction" || part.timelineType === "context_compaction"
            ? "compaction"
            : part.timelineType === "model_change"
              ? "model"
              : undefined;
        if (kind) {
          events.push({
            id: `${String(part.partId ?? "")}:${kind}`,
            at,
            kind,
            label: kind === "compaction" ? "上下文压缩" : "模型切换",
          });
        }
      }
    }
  }

  const persistedTodos = Array.isArray(snapshot?.todos)
    ? snapshot.todos
    : (Array.isArray(snapshot?.todoGroups) ? snapshot.todoGroups : []).flatMap((group: any) =>
        Array.isArray(group?.todos) ? group.todos : [],
      );
  const todos = persistedTodos
    .map(normalizeTodo)
    .filter((todo: InsightTodo | undefined): todo is InsightTodo => todo !== undefined);

  return {
    sessionId,
    ...(composition && typeof composition === "object" ? { composition } : {}),
    requests,
    toolCalls,
    tools: [...tools.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name)),
    commandRuns,
    skillLoads,
    skills: [...skills].sort((left, right) => left.localeCompare(right)),
    todos,
    events,
    messageChars,
    messageCount: messages.length,
    truncated: messageLimit !== undefined && messages.length >= messageLimit,
  };
}

/** Token buckets for one request; cache buckets are already included in input. */
export function requestBuckets(request: InsightRequest): InsightDeltaPart[] {
  return [
    { key: "input", value: Math.max(0, request.input - request.cacheRead - request.cacheWrite) },
    { key: "cacheRead", value: request.cacheRead },
    { key: "cacheWrite", value: request.cacheWrite },
    { key: "output", value: request.output },
  ];
}

/** Build the same baseline + 20-step delta window used by dsh-context's mini chart. */
export function insightDeltaSteps(requests: readonly InsightRequest[], limit = 20): InsightDeltaStep[] {
  if (requests.length < 2) return [];
  const start = Math.max(1, requests.length - limit);
  const steps: InsightDeltaStep[] = [];
  for (let index = start; index < requests.length; index += 1) {
    const previous = requestBuckets(requests[index - 1]);
    const current = requestBuckets(requests[index]);
    const parts = current.map((part, partIndex) => ({
      key: part.key,
      value: part.value - (previous[partIndex]?.value ?? 0),
    }));
    steps.push({
      request: requests[index],
      parts,
      gross: parts.reduce((sum, part) => sum + Math.max(0, part.value), 0),
      net: parts.reduce((sum, part) => sum + part.value, 0),
    });
  }
  return steps;
}

function categoryTokens(composition: any, ids: string[]): number {
  const categories = Array.isArray(composition?.categories) ? composition.categories : [];
  return categories
    .filter((category: any) => ids.includes(category?.id))
    .reduce((sum: number, category: any) => sum + numberOrZero(category?.tokens), 0);
}

/**
 * Map ZCode's context composition onto DSH's seven visual segments. Message
 * subcategories are estimated from persisted text size and remain approximate.
 */
export function contextCompositionParts(
  info: ContextInfo,
  composition: any,
  insights?: SessionInsights,
): ContextPart[] {
  const hasComposition = Array.isArray(composition?.categories) && composition.categories.length > 0;
  let system = 0;
  let tools = 0;
  let skill = 0;
  let messages = 0;
  if (hasComposition) {
    system = categoryTokens(composition, ["system_prompt", "meta_user_context", "reminders"]);
    tools = categoryTokens(composition, [
      "tool_prompt",
      "system_tool_schemas",
      "mcp_tool_schemas",
      "app_tool_schemas",
      "deferred_tool_schemas",
    ]);
    skill = categoryTokens(composition, ["skills"]);
    messages = categoryTokens(composition, ["messages", "compact_summary"]);
  } else {
    for (const item of info.breakdown) {
      if (item.source === "system_prompt" || item.source === "meta_user_context") system += item.chars;
      else if (
        item.source === "tool_prompt" ||
        item.source === "system_tool_schemas" ||
        item.source === "mcp_tool_schemas"
      ) {
        tools += item.chars;
      } else if (item.source === "skills") skill += item.chars;
      else messages += item.chars;
    }
  }
  const chars = insights?.messageChars ?? { user: 0, assistant: 0, tool: 0 };
  const charTotal = chars.user + chars.assistant + chars.tool;
  const user = charTotal > 0 ? (messages * chars.user) / charTotal : messages;
  const assistant = charTotal > 0 ? (messages * chars.assistant) / charTotal : 0;
  const tool = charTotal > 0 ? (messages * chars.tool) / charTotal : 0;
  const values: Record<ContextPartKey, number> = {
    system,
    tools,
    user,
    inject: 0,
    skill,
    assistant,
    tool,
  };
  const total = Object.values(values).reduce((sum, value) => sum + value, 0);
  const scale = total > 0 && info.used > 0 ? info.used / total : 1;
  return (Object.keys(CONTEXT_PART_META) as ContextPartKey[]).map((key) => ({
    key,
    ...CONTEXT_PART_META[key],
    tokens: values[key] * scale,
  }));
}

/** Prefer the live V4 plan; fall back to persisted todos for cold history. */
export function mergeInsightTodos(plan: any, persisted: InsightTodo[]): InsightTodo[] {
  const items = Array.isArray(plan?.items) ? plan.items : [];
  const normalized = items
    .map(normalizeTodo)
    .filter((todo: InsightTodo | undefined): todo is InsightTodo => todo !== undefined);
  return Array.isArray(plan?.items) ? normalized : persisted;
}

export function taskCounts(todos: readonly InsightTodo[]): {
  completed: number;
  active: number;
  pending: number;
  total: number;
} {
  const completed = todos.filter((todo) => todo.status === "completed").length;
  const active = todos.filter((todo) => todo.status === "in_progress").length;
  return { completed, active, pending: todos.length - completed - active, total: todos.length };
}

/** Map row-window events onto the nearest preceding persisted request. */
export function eventsForRequests(
  requests: readonly InsightRequest[],
  events: readonly InsightEvent[],
): Array<InsightEvent & { requestIndex: number }> {
  return events
    .map((event) => {
      let requestIndex = -1;
      for (let index = 0; index < requests.length; index += 1) {
        if (requests[index].at <= event.at) requestIndex = index;
        else break;
      }
      return { ...event, requestIndex };
    })
    .filter((event) => event.requestIndex >= 0)
    .sort((left, right) => left.requestIndex - right.requestIndex || left.at - right.at);
}

export function rowInsightEvents(rows: readonly Row[]): InsightEvent[] {
  const events: InsightEvent[] = [];
  for (const row of rows) {
    const at = numberOrZero(row.createdAt);
    if (row.kind === "timelineMarker" && row.marker?.type === "compact") {
      events.push({ id: `row:${row.rowId}:compact`, at, kind: "compaction", label: "上下文压缩" });
    } else if (row.kind === "subagent") {
      events.push({
        id: `row:${row.rowId}:subagent`,
        at: numberOrZero(row.startedAt ?? at),
        kind: "subagent",
        label: `子 Agent · ${String(row.subagentType ?? "subagent")}`,
      });
    }
  }
  return events;
}

export interface TimelineRequest {
  id: string;
  label: string;
  at: number;
  input: number;
  output: number;
  reasoning: number;
  cacheRead: number;
  cacheWrite: number;
  total: number;
  summary: string;
  requestCount: number;
}

/** Aggregate persisted requests by product turn for the full timeline view. */
export function aggregateTimelineRequests(
  requests: readonly InsightRequest[],
  granularity: "step" | "turn",
): TimelineRequest[] {
  if (granularity === "step") {
    return requests.map((request) => ({
      id: request.id,
      label: `第 ${request.step} 步`,
      at: request.at,
      input: request.input,
      output: request.output,
      reasoning: request.reasoning,
      cacheRead: request.cacheRead,
      cacheWrite: request.cacheWrite,
      total: request.total,
      summary: request.summary,
      requestCount: 1,
    }));
  }
  const byTurn = new Map<number, TimelineRequest>();
  for (const request of requests) {
    const existing = byTurn.get(request.turn);
    if (!existing) {
      byTurn.set(request.turn, {
        id: `turn:${request.turn}`,
        label: `第 ${request.turn} 轮`,
        at: request.at,
        input: request.input,
        output: request.output,
        reasoning: request.reasoning,
        cacheRead: request.cacheRead,
        cacheWrite: request.cacheWrite,
        total: request.total,
        summary: request.summary,
        requestCount: 1,
      });
      continue;
    }
    existing.at = request.at;
    existing.input = request.input;
    existing.output += request.output;
    existing.reasoning += request.reasoning;
    existing.cacheRead = request.cacheRead;
    existing.cacheWrite = request.cacheWrite;
    existing.total = request.total;
    existing.summary = request.summary || existing.summary;
    existing.requestCount += 1;
  }
  return [...byTurn.values()];
}
