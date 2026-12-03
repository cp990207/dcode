import { describe, expect, it } from "vitest";
import {
  addWorkspace,
  defaultWorkspaceEntry,
  findWorkspace,
  loadWorkspaceRegistry,
  mergeServerWorkspace,
  normalizeWorkspacePath,
  parseWorkspaceRegistry,
  removeWorkspace,
  renameWorkspace,
  saveWorkspaceRegistry,
  serializeWorkspaceRegistry,
  setActiveWorkspace,
  shortWorkspacePath,
  WORKSPACES_STORAGE_KEY,
  workspaceKey,
} from "./workspaces";

const server = defaultWorkspaceEntry({
  workspaces: [{ path: "D:\\开发工具\\dcode\\workbench\\.work\\workspace", label: "workspace" }],
});

describe("normalizeWorkspacePath", () => {
  it("normalizes windows separators, duplicate slashes and trailing slash", () => {
    expect(normalizeWorkspacePath("  D:\\foo\\\\bar\\  ")).toBe("D:/foo/bar");
    expect(normalizeWorkspacePath("D:/")).toBe("D:/");
    expect(normalizeWorkspacePath("/")).toBe("/");
  });

  it("keeps case for display but compares case-insensitively", () => {
    expect(normalizeWorkspacePath("D:/Work")).toBe("D:/Work");
    expect(workspaceKey("D:/Work/")).toBe(workspaceKey("d:\\work"));
  });

  it("shortens long paths to the last segments", () => {
    expect(shortWorkspacePath("D:/a/b/c/d")).toBe("…/c/d");
    expect(shortWorkspacePath("D:/a")).toBe("D:/a");
  });
});

describe("workspace registry", () => {
  it("puts the server workspace first and keeps user entries", () => {
    const registry = mergeServerWorkspace(
      {
        entries: [
          { path: "E:/other", label: "other", builtin: false },
          { path: "D:/开发工具/dcode/WORKBENCH/.work/workspace", label: "stale", builtin: true },
        ],
        activePath: "E:/other",
      },
      server,
    );
    expect(registry.entries.map((entry) => entry.label)).toEqual(["workspace", "other"]);
    expect(registry.entries[0]?.builtin).toBe(true);
    expect(registry.activePath).toBe("E:/other");
  });

  it("adds paths once and falls back to the last segment for a label", () => {
    const base = parseWorkspaceRegistry(null, server);
    const added = addWorkspace(base, { path: "D:/projects/demo" });
    expect(added.entries).toHaveLength(2);
    expect(findWorkspace(added, "D:/PROJECTS/DEMO")?.label).toBe("demo");
    expect(addWorkspace(added, { path: "d:/projects/demo/" })).toBe(added);
    expect(addWorkspace(added, { path: "  " })).toBe(added);
  });

  it("protects the server workspace from removal and falls back when active is removed", () => {
    const base = addWorkspace(parseWorkspaceRegistry(null, server), { path: "D:/projects/demo" });
    const active = setActiveWorkspace(base, "D:/projects/demo");
    expect(active.activePath).toBe("D:/projects/demo");
    const withoutServer = removeWorkspace(active, server?.path ?? "");
    expect(withoutServer).toBe(active);
    const withoutDemo = removeWorkspace(active, "D:/projects/demo");
    expect(withoutDemo.entries).toHaveLength(1);
    expect(withoutDemo.activePath).toBe(server?.path);
  });

  it("renames with a trimmed label and ignores blank labels", () => {
    const base = addWorkspace(parseWorkspaceRegistry(null, server), {
      path: "D:/projects/demo",
      label: "old",
    });
    const renamed = renameWorkspace(base, "d:/PROJECTS/demo", "  new  ");
    expect(findWorkspace(renamed, "D:/projects/demo")?.label).toBe("new");
    expect(renameWorkspace(renamed, "D:/projects/demo", "  ")).toBe(renamed);
  });

  it("degrades invalid JSON and malformed entries to the server workspace", () => {
    const parsed = parseWorkspaceRegistry(
      JSON.stringify({
        entries: [
          { path: "D:/ok", label: "ok" },
          { path: "" },
          null,
          { path: "D:/ok", label: "duplicate" },
        ],
        activePath: "D:/missing",
      }),
      server,
    );
    expect(parsed.entries.map((entry) => entry.path)).toEqual([server?.path, "D:/ok"]);
    expect(parsed.activePath).toBe(server?.path);
    expect(parseWorkspaceRegistry("{not json", server).entries).toHaveLength(1);
  });

  it("round-trips through storage", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    };
    const base = addWorkspace(parseWorkspaceRegistry(null, server), { path: "D:/projects/demo" });
    saveWorkspaceRegistry(storage, setActiveWorkspace(base, "D:/projects/demo"));
    expect(store.has(WORKSPACES_STORAGE_KEY)).toBe(true);
    const loaded = loadWorkspaceRegistry(storage, server);
    expect(loaded.entries).toHaveLength(2);
    expect(loaded.activePath).toBe("D:/projects/demo");
    expect(serializeWorkspaceRegistry(loaded)).toBe(store.get(WORKSPACES_STORAGE_KEY));
  });

  it("keeps working when storage throws", () => {
    const storage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
    };
    const loaded = loadWorkspaceRegistry(storage, server);
    expect(loaded.entries).toHaveLength(1);
    expect(() => saveWorkspaceRegistry(storage, loaded)).not.toThrow();
  });
});
