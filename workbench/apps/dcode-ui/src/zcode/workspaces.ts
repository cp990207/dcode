export const WORKSPACES_STORAGE_KEY = "dcode-workspaces:v1";

export interface WorkspaceEntry {
  /** Absolute path on the Server host, normalized to forward slashes. */
  path: string;
  /** Display label; falls back to the last path segment. */
  label: string;
  /** The workspace advertised by server-info; cannot be removed. */
  builtin: boolean;
}

export interface WorkspaceRegistry {
  entries: WorkspaceEntry[];
  activePath?: string;
}

export interface ServerWorkspaceInfo {
  path: string;
  label?: string;
}

export function normalizeWorkspacePath(path: string): string {
  const trimmed = String(path ?? "").trim();
  if (!trimmed) return "";
  let normalized = trimmed.replace(/\\/g, "/").replace(/\/{2,}/g, "/");
  // Keep the root slash of POSIX paths and the slash after a drive prefix,
  // but drop the trailing slash that makes two equal paths compare unequal.
  if (normalized.length > 1 && !/^[A-Za-z]:\/$/.test(normalized)) {
    normalized = normalized.replace(/\/+$/, "");
  }
  return normalized;
}

export function workspaceKey(path: string): string {
  return normalizeWorkspacePath(path).toLowerCase();
}

export function workspaceBaseName(path: string): string {
  const normalized = normalizeWorkspacePath(path);
  const parts = normalized.split("/").filter(Boolean);
  return parts.at(-1) ?? normalized;
}

export function shortWorkspacePath(path: string, segments = 2): string {
  const normalized = normalizeWorkspacePath(path);
  const parts = normalized.split("/").filter(Boolean);
  if (parts.length <= segments) return parts.join("/");
  return `…/${parts.slice(-segments).join("/")}`;
}

function makeEntry(path: string, label: string | undefined, builtin: boolean): WorkspaceEntry | undefined {
  const normalized = normalizeWorkspacePath(path);
  if (!normalized) return undefined;
  return {
    path: normalized,
    label: String(label ?? "").trim() || workspaceBaseName(normalized),
    builtin,
  };
}

export function defaultWorkspaceEntry(info: unknown): WorkspaceEntry | undefined {
  const first = (info as { workspaces?: ServerWorkspaceInfo[] } | null)?.workspaces?.[0];
  if (!first?.path) return undefined;
  return makeEntry(first.path, first.label, true);
}

/**
 * Merge the Server-advertised workspace into a stored registry. The Server
 * workspace is authoritative for its path/label and stays first; user-added
 * entries keep their order and labels. A stored entry for the same path is
 * promoted to builtin instead of duplicated.
 */
export function mergeServerWorkspace(
  registry: WorkspaceRegistry,
  server: WorkspaceEntry | undefined,
): WorkspaceRegistry {
  if (!server) return registry;
  const serverKey = workspaceKey(server.path);
  const rest = registry.entries.filter((entry) => workspaceKey(entry.path) !== serverKey);
  const entries = [server, ...rest];
  const active = registry.activePath && entries.some(
    (entry) => workspaceKey(entry.path) === workspaceKey(registry.activePath as string),
  )
    ? registry.activePath
    : server.path;
  return { entries, activePath: active };
}

export function addWorkspace(
  registry: WorkspaceRegistry,
  input: { path: string; label?: string },
): WorkspaceRegistry {
  const entry = makeEntry(input.path, input.label, false);
  if (!entry) return registry;
  const key = workspaceKey(entry.path);
  if (registry.entries.some((item) => workspaceKey(item.path) === key)) return registry;
  return { ...registry, entries: [...registry.entries, entry] };
}

export function removeWorkspace(registry: WorkspaceRegistry, path: string): WorkspaceRegistry {
  const key = workspaceKey(path);
  const target = registry.entries.find((entry) => workspaceKey(entry.path) === key);
  if (!target || target.builtin) return registry;
  const entries = registry.entries.filter((entry) => workspaceKey(entry.path) !== key);
  const activeRemoved = registry.activePath !== undefined && workspaceKey(registry.activePath) === key;
  const activePath = activeRemoved
    ? entries.find((entry) => entry.builtin)?.path ?? entries[0]?.path
    : registry.activePath;
  return { entries, activePath };
}

export function renameWorkspace(
  registry: WorkspaceRegistry,
  path: string,
  label: string,
): WorkspaceRegistry {
  const nextLabel = String(label ?? "").trim();
  if (!nextLabel) return registry;
  const key = workspaceKey(path);
  return {
    ...registry,
    entries: registry.entries.map((entry) =>
      workspaceKey(entry.path) === key ? { ...entry, label: nextLabel } : entry,
    ),
  };
}

export function setActiveWorkspace(
  registry: WorkspaceRegistry,
  path: string,
): WorkspaceRegistry {
  const key = workspaceKey(path);
  const entry = registry.entries.find((item) => workspaceKey(item.path) === key);
  if (!entry) return registry;
  return { ...registry, activePath: entry.path };
}

export function findWorkspace(
  registry: WorkspaceRegistry,
  path: string | undefined,
): WorkspaceEntry | undefined {
  if (!path) return undefined;
  const key = workspaceKey(path);
  return registry.entries.find((entry) => workspaceKey(entry.path) === key);
}

function isWorkspaceEntry(value: unknown): value is WorkspaceEntry {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.path === "string" && normalizeWorkspacePath(record.path).length > 0;
}

/**
 * Parse a persisted registry and merge the Server workspace. Invalid JSON,
 * malformed entries, duplicate paths and stale active selections degrade to
 * a usable registry rather than throwing.
 */
export function parseWorkspaceRegistry(
  raw: string | null,
  server: WorkspaceEntry | undefined,
): WorkspaceRegistry {
  let parsed: Partial<WorkspaceRegistry> | undefined;
  try {
    parsed = raw ? (JSON.parse(raw) as Partial<WorkspaceRegistry>) : undefined;
  } catch {
    parsed = undefined;
  }
  const seen = new Set<string>();
  const entries: WorkspaceEntry[] = [];
  for (const candidate of Array.isArray(parsed?.entries) ? parsed.entries : []) {
    if (!isWorkspaceEntry(candidate)) continue;
    // The Server-advertised default is authoritative. Persisted `builtin`
    // flags can be stale after a workspace override or upgrade.
    const entry = makeEntry(candidate.path, candidate.label, false);
    if (!entry) continue;
    const key = workspaceKey(entry.path);
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push(entry);
  }
  const active =
    typeof parsed?.activePath === "string" && entries.some(
      (entry) => workspaceKey(entry.path) === workspaceKey(parsed.activePath as string),
    )
      ? entries.find(
          (entry) => workspaceKey(entry.path) === workspaceKey(parsed.activePath as string),
        )?.path
      : undefined;
  return mergeServerWorkspace({ entries, activePath: active }, server);
}

export function serializeWorkspaceRegistry(registry: WorkspaceRegistry): string {
  return JSON.stringify({
    entries: registry.entries.map((entry) => ({
      path: entry.path,
      label: entry.label,
      builtin: entry.builtin,
    })),
    ...(registry.activePath ? { activePath: registry.activePath } : {}),
  });
}

export function loadWorkspaceRegistry(
  storage: Pick<Storage, "getItem">,
  server: WorkspaceEntry | undefined,
): WorkspaceRegistry {
  let raw: string | null = null;
  try {
    raw = storage.getItem(WORKSPACES_STORAGE_KEY);
  } catch {
    raw = null;
  }
  return parseWorkspaceRegistry(raw, server);
}

export function saveWorkspaceRegistry(
  storage: Pick<Storage, "setItem">,
  registry: WorkspaceRegistry,
): void {
  try {
    storage.setItem(WORKSPACES_STORAGE_KEY, serializeWorkspaceRegistry(registry));
  } catch {
    /* Private mode/quota: the registry remains usable for this session. */
  }
}
