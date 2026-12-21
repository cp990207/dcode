import type { Row } from "./rows";
import { classifyToolStage, type ToolStage } from "./toolActivity";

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
  input: number;
  queued: number;
  approval: number;
  starting: number;
  running: number;
  resultPending: number;
  succeeded: number;
  failed: number;
  cancelled: number;
  unknown: number;
  backgroundUnknown: number;
  returned: number;
  active: number;
}

function emptySummary(total: number): ToolRunSummary {
  return {
    total,
    input: 0,
    queued: 0,
    approval: 0,
    starting: 0,
    running: 0,
    resultPending: 0,
    succeeded: 0,
    failed: 0,
    cancelled: 0,
    unknown: 0,
    backgroundUnknown: 0,
    returned: 0,
    active: 0,
  };
}

const ACTIVE_STAGES = new Set<ToolStage>([
  "input",
  "queued",
  "approval",
  "starting",
  "running",
  "resultPending",
]);

const RETURNED_STAGES = new Set<ToolStage>([
  "backgroundUnknown",
  "success",
  "error",
  "cancelled",
]);

/** Count real lifecycle stages; input streaming is not execution. */
export function summarizeToolRun(rows: Row[]): ToolRunSummary {
  const summary = emptySummary(rows.length);
  for (const row of rows) {
    // The tool row and its background work are separate lifecycle objects.
    // Counting the row through the work would count one operation twice.
    const stage = classifyToolStage(row);
    if (stage === "input") summary.input += 1;
    else if (stage === "queued") summary.queued += 1;
    else if (stage === "approval") summary.approval += 1;
    else if (stage === "starting") summary.starting += 1;
    else if (stage === "running") summary.running += 1;
    else if (stage === "resultPending") summary.resultPending += 1;
    else if (stage === "success") summary.succeeded += 1;
    else if (stage === "error") summary.failed += 1;
    else if (stage === "cancelled") summary.cancelled += 1;
    else if (stage === "backgroundUnknown") summary.backgroundUnknown += 1;
    else summary.unknown += 1;
    if (ACTIVE_STAGES.has(stage)) summary.active += 1;
    if (RETURNED_STAGES.has(stage)) summary.returned += 1;
  }
  return summary;
}
