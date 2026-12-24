import type { WorkspaceFileEntry } from "@zcode/shared";

export function normalizeWorkspaceFiles(entries: readonly WorkspaceFileEntry[], limit = 20): WorkspaceFileEntry[] {
  const seen = new Set<string>();
  const result: WorkspaceFileEntry[] = [];
  for (const entry of entries) {
    const path = String(entry?.path ?? "").trim();
    const relativePath = String(entry?.relativePath ?? "").trim();
    if (!path || !relativePath || seen.has(path)) continue;
    seen.add(path);
    result.push({
      name: String(entry.name ?? relativePath.split(/[\\/]/).at(-1) ?? relativePath),
      path,
      relativePath,
      type: entry.type === "directory" ? "directory" : "file",
    });
    if (result.length >= limit) break;
  }
  return result;
}

export function workspaceFilesMissing(
  entries: ReadonlyArray<{ path: string; exists: boolean }>,
  requestedPaths: readonly string[],
): string[] {
  const byPath = new Map(entries.map((entry) => [entry.path.replace(/\\/g, "/").toLowerCase(), entry.exists]));
  return requestedPaths.filter((path) => byPath.get(path.replace(/\\/g, "/").toLowerCase()) === false);
}
