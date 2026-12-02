export type Row = Record<string, any> & {
  rowId: number;
  kind: string;
};

export interface SessionView {
  rows: Row[];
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
  const rows = (snapshot?.rows?.window ?? []) as Row[];
  return {
    rows: sortRows(rows),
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

  for (const delta of deltas ?? []) {
    if (!delta || typeof delta !== "object") continue;
    switch (delta.op) {
      case "row.appended":
      case "row.upserted": {
        if (delta.row && typeof delta.row.rowId === "number") {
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
