import { afterEach, describe, expect, it, vi } from "vitest";
import { ZCodeSessionClient } from "./connection";

vi.mock("@zcode/client", () => ({
  connectViaWebSocket: vi.fn(),
}));

function setupClient(services: any) {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  });
  const client = new ZCodeSessionClient({
    workspacePath: "D:\\workspace",
    wsUrl: "ws://test",
    onView: vi.fn(),
    onStatus: vi.fn(),
  }) as any;
  client.projectRoot = "d:/workspace";
  client.services = services;
  return client;
}

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("MCP directory fallback", () => {
  it("passes enabled directory servers to Agent and prefers workspace duplicates", async () => {
    const listWorkspaceMcpServerStatuses = vi.fn(async () => ({
      statuses: { docs: { status: "connected", transport: "stdio", toolCount: 2 } },
    }));
    const loadMcpFromUserDirectory = vi.fn(async () => ({
      servers: [
        {
          name: "docs",
          scope: "user",
          enabled: true,
          config: { command: "node", args: ["user-server.js"], env: { SOURCE: "user" } },
        },
        {
          name: "docs",
          scope: "workspace",
          enabled: true,
          config: { command: "node", args: ["workspace-server.js"], env: { SOURCE: "workspace" } },
        },
        {
          name: "disabled",
          scope: "user",
          enabled: false,
          config: { command: "node", args: ["disabled.js"] },
        },
      ],
    }));
    const client = setupClient({
      mcpSyncService: { loadMcpFromUserDirectory, listWorkspaceMcpServerStatuses },
    });

    await expect(client.loadMcpServers()).resolves.toEqual([
      expect.objectContaining({ name: "docs", status: "connected", toolCount: 2 }),
    ]);
    expect(loadMcpFromUserDirectory).toHaveBeenCalledWith({ workspacePath: "d:/workspace" });
    expect(listWorkspaceMcpServerStatuses).toHaveBeenCalledWith({
      workspacePath: "d:/workspace",
      mode: "connect",
      mcpServers: [
        {
          name: "docs",
          scope: "workspace",
          command: "node",
          args: ["workspace-server.js"],
          env: [{ name: "SOURCE", value: "workspace" }],
        },
      ],
    });
  });

  it("keeps status listing compatible when directory loading is unavailable", async () => {
    const listWorkspaceMcpServerStatuses = vi.fn(async () => ({ statuses: {} }));
    const client = setupClient({ mcpSyncService: { listWorkspaceMcpServerStatuses } });

    await expect(client.loadMcpServers()).resolves.toEqual([]);
    expect(listWorkspaceMcpServerStatuses).toHaveBeenCalledWith({
      workspacePath: "d:/workspace",
      mode: "connect",
    });
  });
});
