/**
 * Composer slash palette: pure trigger detection, catalog merge, filtering,
 * and text insertion. No React / DOM so the keyboard shell stays thin and the
 * behavior is unit-testable.
 */

export type ComposerCommandKind = "command" | "skill" | "agent";

export interface ComposerCommandItem {
  id: string;
  kind: ComposerCommandKind;
  /** Name without the trigger prefix. */
  name: string;
  /** Text inserted into the composer, including the trigger prefix. */
  insert: string;
  description: string;
  source?: string;
  hint?: string;
  order: number;
}

export interface ComposerCommandGroup {
  id: ComposerCommandKind;
  title: string;
  items: ComposerCommandItem[];
}

export interface SlashTrigger {
  /** Index of the `/` character. */
  start: number;
  /** Exclusive end of the current token (before trailing whitespace). */
  end: number;
  query: string;
}

export interface BuiltinSlashCommandLike {
  name?: string;
  description?: string;
  inputHint?: string;
  source?: string;
}

export interface UserCommandLike {
  name?: string;
  description?: string;
  source?: string;
  enabled?: boolean;
  pluginName?: string;
}

export interface SkillLike {
  name?: string;
  description?: string;
  scope?: string;
  enabled?: boolean;
  pluginName?: string;
}

export interface AgentLike {
  name?: string;
  description?: string;
  scope?: string;
  source?: string;
  enabled?: boolean;
}

export interface ComposerCommandInput {
  builtin?: readonly BuiltinSlashCommandLike[];
  commands?: readonly UserCommandLike[];
  skills?: readonly SkillLike[];
  agents?: readonly AgentLike[];
}

export interface ComposerCommandSources {
  builtin: BuiltinSlashCommandLike[];
  commands: UserCommandLike[];
  skills: SkillLike[];
  agents: AgentLike[];
}

const GROUP_TITLES: Record<ComposerCommandKind, string> = {
  command: "命令",
  skill: "技能",
  agent: "子智能体",
};

const WORD_CHAR = /[\p{L}\p{N}_]/u;
const WHITESPACE = /\s/u;

function normalizeCommandName(raw: string | undefined): string {
  return String(raw ?? "")
    .trim()
    .replace(/^\/+/, "");
}

function compactText(raw: string | undefined): string {
  return String(raw ?? "").replace(/\s+/g, " ").trim();
}

/**
 * A `/` only opens the palette at the start of the draft, after whitespace,
 * or after punctuation. URL separators stay dead: the second slash of `//`
 * and the slash in `scheme:/`.
 */
function boundaryOk(draft: string, index: number): boolean {
  if (index === 0) return true;
  const prev = draft.charAt(index - 1);
  if (WHITESPACE.test(prev)) return true;
  if (WORD_CHAR.test(prev)) return false;
  if (prev === "/") return false;
  if (prev === ":" && index >= 2 && !WHITESPACE.test(draft.charAt(index - 2))) return false;
  return true;
}

/**
 * Find the live slash token at the caret. Scans left to the nearest
 * whitespace; slashes that fail the word-boundary rule are treated as
 * ordinary characters and the scan continues (covers `foo/bar` and URLs).
 */
export function detectSlashTrigger(draft: string, caret: number): SlashTrigger | null {
  const text = String(draft ?? "");
  const cursor = Math.max(0, Math.min(Number.isFinite(caret) ? caret : text.length, text.length));
  for (let index = cursor - 1; index >= 0; index -= 1) {
    const char = text.charAt(index);
    if (WHITESPACE.test(char)) return null;
    if (char !== "/") continue;
    if (!boundaryOk(text, index)) continue;
    let end = cursor;
    while (end < text.length && !WHITESPACE.test(text.charAt(end))) end += 1;
    return {
      start: index,
      end,
      query: text.slice(index + 1, cursor),
    };
  }
  return null;
}

/**
 * Replace the live slash token with the chosen insertion. Preserves text
 * before/after the token and keeps exactly one separating space.
 */
export function insertComposerCommand(
  draft: string,
  trigger: Pick<SlashTrigger, "start" | "end">,
  insert: string,
): { draft: string; caret: number } {
  const text = String(draft ?? "");
  const start = Math.max(0, Math.min(trigger.start, text.length));
  const end = Math.max(start, Math.min(trigger.end, text.length));
  const hasTrailingSpace = end < text.length && WHITESPACE.test(text.charAt(end));
  const replacement = hasTrailingSpace ? insert : `${insert} `;
  return {
    draft: `${text.slice(0, start)}${replacement}${text.slice(end)}`,
    caret: start + insert.length + 1,
  };
}

function makeItem(
  kind: ComposerCommandKind,
  rawName: string | undefined,
  description: string | undefined,
  order: number,
  extra: { source?: string; hint?: string } = {},
): ComposerCommandItem | undefined {
  const name = kind === "command" ? normalizeCommandName(rawName) : String(rawName ?? "").trim();
  if (!name) return undefined;
  const prefix = kind === "command" ? "/" : kind === "skill" ? "$" : "@";
  return {
    id: `${kind}:${name}`,
    kind,
    name,
    insert: `${prefix}${name}`,
    description: compactText(description),
    ...(extra.source ? { source: extra.source } : {}),
    ...(extra.hint ? { hint: extra.hint } : {}),
    order,
  };
}

/**
 * Merge the four catalog sources into the three palette groups.
 * Commands are deduped by name (builtin wins, user/plugin rows fill missing
 * descriptions). Disabled rows are hidden.
 */
export function buildComposerCommandGroups(input: ComposerCommandInput): ComposerCommandGroup[] {
  const commands = new Map<string, ComposerCommandItem>();
  let order = 0;

  for (const builtin of input.builtin ?? []) {
    const item = makeItem("command", builtin.name, builtin.description, order++, {
      source: builtin.source ?? "builtin",
      hint: builtin.inputHint,
    });
    if (!item) continue;
    commands.set(item.name.toLowerCase(), item);
  }

  for (const command of input.commands ?? []) {
    if (command.enabled === false) continue;
    const item = makeItem("command", command.name, command.description, order++, {
      source: command.pluginName ? `plugin:${command.pluginName}` : command.source,
    });
    if (!item) continue;
    const key = item.name.toLowerCase();
    const existing = commands.get(key);
    if (existing) {
      if (!existing.description && item.description) existing.description = item.description;
      if (!existing.source && item.source) existing.source = item.source;
      continue;
    }
    commands.set(key, item);
  }

  const skills: ComposerCommandItem[] = [];
  for (const skill of input.skills ?? []) {
    if (skill.enabled === false) continue;
    const item = makeItem("skill", skill.name, skill.description, order++, {
      source: skill.pluginName ? `plugin:${skill.pluginName}` : skill.scope,
    });
    if (item) skills.push(item);
  }

  const agents: ComposerCommandItem[] = [];
  for (const agent of input.agents ?? []) {
    if (agent.enabled === false) continue;
    const item = makeItem("agent", agent.name, agent.description, order++, {
      source: agent.source ?? agent.scope,
    });
    if (item) agents.push(item);
  }

  return [
    { id: "command", title: GROUP_TITLES.command, items: [...commands.values()] },
    { id: "skill", title: GROUP_TITLES.skill, items: skills },
    { id: "agent", title: GROUP_TITLES.agent, items: agents },
  ];
}

function scoreItem(item: ComposerCommandItem, query: string, terms: string[]): number {
  const name = item.name.toLowerCase();
  const insert = item.insert.toLowerCase();
  const description = item.description.toLowerCase();
  const haystack = `${name} ${insert} ${description} ${(item.source ?? "").toLowerCase()}`;
  if (!terms.every((term) => haystack.includes(term))) return Number.POSITIVE_INFINITY;
  if (!query) return 0;
  if (name === query || insert === query) return 0;
  if (name.startsWith(query)) return 1;
  if (insert.startsWith(query)) return 2;
  if (name.includes(query)) return 3;
  if (description.includes(query)) return 4;
  return 5;
}

export function filterComposerCommandGroups(
  groups: readonly ComposerCommandGroup[],
  query: string,
): ComposerCommandGroup[] {
  const needle = compactText(query).toLowerCase();
  const terms = needle.split(" ").filter(Boolean);
  return groups
    .map((group) => ({
      ...group,
      items: group.items
        .map((item) => ({ item, score: scoreItem(item, needle, terms) }))
        .filter((entry) => Number.isFinite(entry.score))
        .sort((left, right) => left.score - right.score || left.item.order - right.item.order)
        .map((entry) => entry.item),
    }))
    .filter((group) => group.items.length > 0);
}

/** Flatten groups in display order for keyboard navigation. */
export function flattenComposerCommands(
  groups: readonly ComposerCommandGroup[],
): ComposerCommandItem[] {
  return groups.flatMap((group) => group.items);
}

/** Best default highlight for the current query, clamped to the flat list. */
export function defaultComposerSelection(
  groups: readonly ComposerCommandGroup[],
  query: string,
): number {
  const items = flattenComposerCommands(groups);
  if (items.length === 0) return 0;
  const needle = compactText(query).toLowerCase();
  if (!needle) return 0;
  const index = items.findIndex((item) => {
    const name = item.name.toLowerCase();
    return name === needle || name.startsWith(needle) || item.insert.toLowerCase().startsWith(needle);
  });
  return index >= 0 ? index : 0;
}

export function isComposingKeyboardEvent(event: {
  isComposing?: boolean;
  keyCode?: number;
}): boolean {
  return Boolean(event.isComposing) || event.keyCode === 229;
}

export function shouldSubmitOnEnter(
  event: { key: string; shiftKey?: boolean; isComposing?: boolean; keyCode?: number },
  paletteOpen = false,
): boolean {
  if (event.key !== "Enter" || event.shiftKey) return false;
  if (paletteOpen) return false;
  return !isComposingKeyboardEvent(event);
}
