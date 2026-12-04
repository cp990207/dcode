export type SkillItem = {
  id: string;
  name: string;
  description: string;
  scope: string;
  enabled: boolean;
  pluginName?: string;
};

export type CommandItem = {
  id: string;
  name: string;
  description: string;
  source: string;
  scope: string;
  enabled: boolean;
  pluginName?: string;
};

export type CapabilitySummary = {
  total: number;
  enabled: number;
};

export type AgentItem = {
  id: string;
  name: string;
  description: string;
  scope: string;
  source: string;
  enabled: boolean;
  pluginName?: string;
};

export type WorkspaceSlashCommandItem = {
  name: string;
  description: string;
  inputHint?: string;
  source: "builtin" | "custom";
};

function sortByEnabled<T extends { enabled: boolean; name: string }>(items: T[]): T[] {
  return items.sort((a, b) => {
    if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export function normalizeSkills(result: any): SkillItem[] {
  const skills = (result?.skills ?? []).map((skill: any) => ({
    id: String(skill?.id ?? skill?.name ?? ""),
    name: String(skill?.name ?? "").trim() || "未命名技能",
    description: String(skill?.description ?? "").trim(),
    scope: String(skill?.scope ?? "unknown"),
    enabled: Boolean(skill?.enabled),
    pluginName: skill?.pluginName,
  }));
  return sortByEnabled(skills.filter((skill: SkillItem) => skill.id.length > 0));
}

export function normalizeCommands(result: any): CommandItem[] {
  const commands = (result?.commands ?? []).map((command: any) => ({
    id: String(command?.id ?? command?.name ?? ""),
    name: String(command?.name ?? "").trim().replace(/^\/+/, "") || "未命名命令",
    description: String(command?.description ?? "").trim(),
    source: String(command?.source ?? "unknown"),
    scope: String(command?.scope ?? "unknown"),
    enabled: Boolean(command?.enabled),
    pluginName: command?.pluginName,
  }));
  return sortByEnabled(commands.filter((command: CommandItem) => command.id.length > 0));
}

export function summarizeCapabilities(items: Array<{ enabled: boolean }>): CapabilitySummary {
  return {
    total: items.length,
    enabled: items.filter((item) => item.enabled).length,
  };
}

export function normalizeAgents(result: any): AgentItem[] {
  const agents = (result?.agents ?? []).map((agent: any) => ({
    id: String(agent?.id ?? agent?.name ?? ""),
    name: String(agent?.name ?? "").trim() || "未命名智能体",
    description: String(agent?.description ?? "").trim(),
    scope: String(agent?.scope ?? "unknown"),
    source: String(agent?.source ?? "unknown"),
    enabled: agent?.enabled !== false,
    pluginName: agent?.pluginName,
  }));
  return agents
    .filter((agent: AgentItem) => agent.id.length > 0)
    .sort((left: AgentItem, right: AgentItem) => {
      if (left.enabled !== right.enabled) return left.enabled ? -1 : 1;
      return left.name.localeCompare(right.name);
    });
}

/**
 * Accepts either a workspace-config snapshot config object or its payload
 * wrapper; the V4 topic carries `slashCommands` next to `configOptions`.
 */
export function normalizeWorkspaceSlashCommands(result: any): WorkspaceSlashCommandItem[] {
  const commands = (result?.config?.slashCommands ?? result?.slashCommands ?? []).map(
    (command: any) => ({
      name: String(command?.name ?? "").trim().replace(/^\/+/, ""),
      description: String(command?.description ?? "").trim(),
      ...(command?.inputHint ? { inputHint: String(command.inputHint) } : {}),
      source: command?.source === "custom" ? ("custom" as const) : ("builtin" as const),
    }),
  );
  return commands.filter((command: WorkspaceSlashCommandItem) => command.name.length > 0);
}
