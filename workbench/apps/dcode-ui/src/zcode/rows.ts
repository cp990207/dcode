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
  plan: unknown;
  pendingInteractions: any[];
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
    pendingInteractions: [],
  };
}

function sortRows(rows: Row[]): Row[] {
  return [...rows].sort((a, b) => a.rowId - b.rowId);
}

export function applySnapshot(snapshot: any): SessionView {
  const rows = (snapshot?.rows?.window ?? []) as Row[];
  return {
    rows: sortRows(rows),
    meta: snapshot?.meta ?? {},
    usage: snapshot?.usage ?? {},
    control: snapshot?.control ?? {},
    config: snapshot?.config ?? {},
    availability: snapshot?.availability ?? {},
    plan: snapshot?.plan ?? null,
    pendingInteractions: snapshot?.pendingInteractions ?? [],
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
    pendingInteractions: patch.pendingInteractions
      ? patch.pendingInteractions
      : view.pendingInteractions,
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
