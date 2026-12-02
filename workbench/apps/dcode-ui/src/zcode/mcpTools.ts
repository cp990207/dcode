import type { Row } from "./rows";

const MCP_PREFIX = "mcp__";

export interface McpToolName {
  server: string;
  tool: string;
}

export interface ObservedMcpTool extends McpToolName {
  name: string;
  calls: number;
  success: number;
  failed: number;
  lastStatus: string;
  lastRowId: number;
}

/**
 * 模型可见的 MCP 工具名是 `mcp__<server>__<tool>`。
 * 只解析实际出现在 toolCall 行里的名字，不据此推测完整工具清单。
 */
export function parseMcpToolName(name: unknown): McpToolName | undefined {
  if (typeof name !== "string" || !name.startsWith(MCP_PREFIX)) return undefined;
  const rest = name.slice(MCP_PREFIX.length);
  const separator = rest.indexOf("__");
  if (separator <= 0 || separator >= rest.length - 2) return undefined;
  return { server: rest.slice(0, separator), tool: rest.slice(separator + 2) };
}

export function collectObservedMcpTools(rows: Row[]): ObservedMcpTool[] {
  const byName = new Map<string, ObservedMcpTool>();
  for (const row of rows) {
    if (row.kind !== "toolCall") continue;
    const parsed = parseMcpToolName(row.toolName);
    if (!parsed) continue;
    const name = String(row.toolName);
    const status = String(row.status ?? "unknown");
    const existing = byName.get(name) ?? {
      ...parsed,
      name,
      calls: 0,
      success: 0,
      failed: 0,
      lastStatus: status,
      lastRowId: row.rowId,
    };
    existing.calls += 1;
    if (status === "success") existing.success += 1;
    if (status === "error" || row.error) existing.failed += 1;
    if (row.rowId >= existing.lastRowId) {
      existing.lastRowId = row.rowId;
      existing.lastStatus = status;
    }
    byName.set(name, existing);
  }
  return [...byName.values()].sort(
    (a, b) => b.calls - a.calls || a.name.localeCompare(b.name),
  );
}

export function mcpToolStatusLabel(status: string): string {
  switch (status) {
    case "success":
      return "成功";
    case "error":
      return "失败";
    case "running":
    case "inputStreaming":
      return "运行中";
    case "pendingApproval":
      return "待审批";
    default:
      return status || "未知";
  }
}
