export type Row = Record<string, any> & {
  rowId: number;
  kind: string;
};

export interface RowsWindowInfo {
  /** 快照报告的全序行数；不等同于轮次或步骤数。 */
  totalCount: number;
  /** 全序第一行 rowId；window 首行等于它时表示已到顶。 */
  firstRowId: number | null;
}

export interface SessionView {
  rows: Row[];
  rowsWindow: RowsWindowInfo;
  meta: Record<string, any>;
  usage: Record<string, any>;
  control: Record<string, any>;
  config: Record<string, any>;
  availability: Record<string, any>;
  plan: any;
  subagents: any;
  pendingInteractions: any[];
  sessions: any[];
  providers: any[];
  sessionId: string;
  /** 快照 CAS 水位；回滚预览/命令必须携带。 */
  revision: number;
  logEpoch: string;
}

export function emptyView(): SessionView {
  return {
    rows: [],
    rowsWindow: { totalCount: 0, firstRowId: null },
    meta: {},
    usage: {},
    control: {},
    config: {},
    availability: {},
    plan: null,
    subagents: null,
    pendingInteractions: [],
    sessions: [],
    providers: [],
    sessionId: "",
    revision: 0,
    logEpoch: "",
  };
}

function sortRows(rows: Row[]): Row[] {
  return [...rows].sort((a, b) => a.rowId - b.rowId);
}

export function applySnapshot(
  snapshot: any,
  context?: { sessions?: any[]; sessionId?: string; providers?: any[] },
): SessionView {
  const rows = sortRows((snapshot?.rows?.window ?? []) as Row[]);
  const totalCount = Number.isFinite(snapshot?.rows?.totalCount)
    ? Math.max(rows.length, Number(snapshot.rows.totalCount))
    : rows.length;
  const firstRowId = Number.isFinite(snapshot?.rows?.firstRowId)
    ? Number(snapshot.rows.firstRowId)
    : rows[0]?.rowId ?? null;
  return {
    rows,
    rowsWindow: { totalCount, firstRowId },
    meta: snapshot?.meta ?? {},
    usage: snapshot?.usage ?? {},
    control: snapshot?.control ?? {},
    config: snapshot?.config ?? {},
    availability: snapshot?.availability ?? {},
    plan: snapshot?.plan ?? null,
    subagents: snapshot?.subagents ?? null,
    pendingInteractions: snapshot?.pendingInteractions ?? [],
    sessions: context?.sessions ?? [],
    providers: context?.providers ?? [],
    sessionId: context?.sessionId ?? "",
    revision: typeof snapshot?.revision === "number" ? snapshot.revision : 0,
    logEpoch: typeof snapshot?.logEpoch === "string" ? snapshot.logEpoch : "",
  };
}

function mergeState(view: SessionView, patch: any): SessionView {
  if (!patch || typeof patch !== "object") return view;
  return {
    ...view,
    meta: patch.meta ? { ...view.meta, ...patch.meta } : view.meta,
    usage: patch.usage ? { ...view.usage, ...patch.usage } : view.usage,
    control: patch.control ? { ...view.control, ...patch.control } : view.control,
    config: patch.config ? { ...view.config, ...patch.config } : view.config,
    availability: patch.availability
      ? { ...view.availability, ...patch.availability }
      : view.availability,
    plan: patch.plan !== undefined ? patch.plan : view.plan,
    subagents: patch.subagents !== undefined ? patch.subagents : view.subagents,
    pendingInteractions: patch.pendingInteractions
      ? patch.pendingInteractions
      : view.pendingInteractions,
    revision: typeof patch.revision === "number" ? patch.revision : view.revision,
    logEpoch: typeof patch.logEpoch === "string" ? patch.logEpoch : view.logEpoch,
  };
}

export function applyDeltas(view: SessionView, deltas: any[]): SessionView {
  const byId = new Map<number, Row>(view.rows.map((row) => [row.rowId, row]));
  let next = view;
  let addedRows = 0;

  for (const delta of deltas ?? []) {
    if (!delta || typeof delta !== "object") continue;
    switch (delta.op) {
      case "row.appended":
      case "row.upserted": {
        if (delta.row && typeof delta.row.rowId === "number") {
          if (!byId.has(delta.row.rowId)) addedRows += 1;
          byId.set(delta.row.rowId, delta.row as Row);
        }
        break;
      }
      case "row.delta": {
        const existing = byId.get(delta.rowId);
        if (!existing) break;
        const path = String(delta.path ?? "");
        if (path === "text") {
          byId.set(delta.rowId, { ...existing, text: `${existing.text ?? ""}${delta.append ?? ""}` });
        } else if (path === "inputText") {
          byId.set(delta.rowId, {
            ...existing,
            inputText: `${existing.inputText ?? ""}${delta.append ?? ""}`,
          });
        }
        break;
      }
      case "state.updated": {
        next = mergeState(next, delta.patch);
        break;
      }
      default:
        break;
    }
  }

  return {
    ...next,
    rows: sortRows([...byId.values()]),
    rowsWindow: {
      ...next.rowsWindow,
      totalCount: next.rowsWindow.totalCount + addedRows,
    },
  };
}

export function upsertRows(view: SessionView, rows: Row[]): SessionView {
  const byId = new Map<number, Row>(view.rows.map((row) => [row.rowId, row]));
  for (const row of rows) byId.set(row.rowId, row);
  return { ...view, rows: sortRows([...byId.values()]) };
}

export function applySessionsDelta(sessions: any[], deltas: any[]): any[] {
  const byId = new Map<string, any>(sessions.map((session) => [session.sessionId, session]));
  for (const delta of deltas ?? []) {
    if (delta?.op === "session.upserted" && delta.session?.sessionId) {
      byId.set(delta.session.sessionId, delta.session);
    } else if (delta?.op === "session.removed" && delta.sessionId) {
      byId.delete(delta.sessionId);
    }
  }
  return [...byId.values()];
}
