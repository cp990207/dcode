export type McpServerItem = {
  name: string;
  label: string;
  status: string;
  transport: string;
  toolCount: number;
  updatedAt?: string;
  error?: string;
  failureKind?: string;
  protocolEra?: string;
};

export type McpSummary = {
  total: number;
  connected: number;
  failed: number;
  tools: number;
};

const STATUS_RANK: Record<string, number> = {
  connected: 0,
  connecting: 1,
  pending: 2,
  failed: 3,
  disconnected: 4,
};

export function friendlyMcpName(name: string): string {
  const withoutPrefix = name.replace(/^plugin:/, "");
  const parts = withoutPrefix.split(":").filter(Boolean);
  return parts.at(-1) ?? name;
}

export function normalizeMcpStatuses(result: any): McpServerItem[] {
  const statuses = result?.statuses ?? {};
  return Object.entries(statuses)
    .map(([name, value]: [string, any]) => ({
      name,
      label: friendlyMcpName(name),
      status: String(value?.status ?? "unknown"),
      transport: String(value?.transport ?? "unknown"),
      toolCount: Number(value?.toolCount ?? 0),
      updatedAt: value?.updatedAt,
      error: value?.error,
      failureKind: value?.failureKind,
      protocolEra: value?.protocolEra,
    }))
    .sort((a, b) => {
      const rank = (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9);
      return rank !== 0 ? rank : a.label.localeCompare(b.label);
    });
}

export function summarizeMcp(items: McpServerItem[]): McpSummary {
  return {
    total: items.length,
    connected: items.filter((item) => item.status === "connected").length,
    failed: items.filter((item) => item.status === "failed").length,
    tools: items.reduce((total, item) => total + item.toolCount, 0),
  };
}
