import type { Row } from "./rows";

export interface TurnGroup {
  header: Row;
  body: Row[];
}

export interface SplitTurns {
  leading: Row[];
  turns: TurnGroup[];
}

export function splitTurns(rows: Row[]): SplitTurns {
  const leading: Row[] = [];
  const turns: TurnGroup[] = [];
  let current: TurnGroup | undefined;

  for (const row of rows) {
    if (row.kind === "turnHeader") {
      current = { header: row, body: [] };
      turns.push(current);
    } else if (current) {
      current.body.push(row);
    } else {
      leading.push(row);
    }
  }

  return { leading, turns };
}

export type TurnBodyItem =
  | { type: "row"; row: Row }
  | { type: "tools"; rows: Row[] };

export function groupTurnBody(rows: Row[]): TurnBodyItem[] {
  const items: TurnBodyItem[] = [];
  let tools: Row[] = [];

  const flush = () => {
    if (tools.length > 0) {
      items.push({ type: "tools", rows: tools });
      tools = [];
    }
  };

  for (const row of rows) {
    if (row.kind === "toolCall") {
      tools.push(row);
    } else {
      flush();
      items.push({ type: "row", row });
    }
  }
  flush();

  return items;
}

export interface ToolRunSummary {
  total: number;
  running: number;
  failed: number;
}

export function summarizeToolRun(rows: Row[]): ToolRunSummary {
  let running = 0;
  let failed = 0;
  for (const row of rows) {
    if (row.status === "running" || row.status === "inputStreaming") running += 1;
    else if (row.status === "error" || row.status === "failed") failed += 1;
  }
  return { total: rows.length, running, failed };
}
