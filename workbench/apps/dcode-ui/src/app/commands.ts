export interface CommandItem {
  id: string;
  label: string;
  group: string;
  keywords?: string;
  hint?: string;
}

export function filterCommands(commands: CommandItem[], query: string): CommandItem[] {
  const terms = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (terms.length === 0) return commands;

  return commands.filter((command) => {
    const haystack = `${command.label} ${command.group} ${command.keywords ?? ""}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}
