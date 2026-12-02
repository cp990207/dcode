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
