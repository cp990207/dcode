import { afterEach, describe, expect, it, vi } from "vitest";
import { connectViaWebSocket } from "@zcode/client";
import { ZCodeSessionClient } from "./connection";

vi.mock("@zcode/client", () => ({
  connectViaWebSocket: vi.fn(),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function installStorage() {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  });
  return values;
}

function createClient() {
  return new ZCodeSessionClient({
    workspacePath: "D:\\workspace",
    wsUrl: "ws://test",
    onView: vi.fn(),
    onStatus: vi.fn(),
  });
}

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("session bootstrap transport epochs", () => {
  it("does not delete a stored session when an old restore fails after teardown", async () => {
    const values = installStorage();
    const client = createClient() as any;
    client.projectRoot = "d:/workspace";
    const pending = deferred<any>();
    client.agent = { subscribeConversationV4: vi.fn(() => pending.promise) };
    client.transportEpoch = 3;
    values.set("dcode-session-id:d:/workspace", "saved-session");

    const restoring = client.restoreSession(3);
    client.transportEpoch = 4;
    client.agent = { subscribeConversationV4: vi.fn() };
    pending.reject(new Error("old transport closed"));

    await expect(restoring).rejects.toMatchObject({ name: "StaleTransportError" });
    expect(values.get("dcode-session-id:d:/workspace")).toBe("saved-session");
    expect(client.agent.subscribeConversationV4).not.toHaveBeenCalled();
  });

  it("does not publish an old WebSocket service when concurrent connects finish out of order", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ workspaces: [{ path: "D:\\workspace" }] }),
      })),
    );
    const oldConnection = deferred<any>();
    const newConnection = deferred<any>();
    vi.mocked(connectViaWebSocket)
      .mockImplementationOnce(() => oldConnection.promise)
      .mockImplementationOnce(() => newConnection.promise);
    const disposable = () => ({ dispose: () => undefined });
    const newAgent = {
      helloConversationV4: vi.fn(async () => ({})),
      initializeConversationV4: vi.fn(async () => ({})),
      onDynamicConversationFrame: () => () => disposable,
      onDynamicWorkspaceConfigFrame: () => () => disposable,
      onDynamicSessionsIndexFrame: () => () => disposable,
      subscribeSessionsIndexV4: vi.fn(async () => ({ ack: { subscriptionId: "index" } })),
      subscribeWorkspaceConfigV4: vi.fn(async () => ({ ack: { subscriptionId: "config" } })),
    };
    const newServices = {
      zcodeAgentService: newAgent,
      projectService: {
        readProjects: vi.fn(async () => [{ id: "project", roots: [{ rootPath: "D:\\workspace" }] }]),
      },
      modelSelectionService: { getView: vi.fn(async () => ({ providers: [] })) },
    };
    const client = createClient() as any;

    const first = client.connect();
    await vi.waitFor(() => expect(connectViaWebSocket).toHaveBeenCalledTimes(1));
    const second = client.connect();
    await vi.waitFor(() => expect(connectViaWebSocket).toHaveBeenCalledTimes(2));
    newConnection.resolve(newServices);
    await second;
    oldConnection.resolve({ zcodeAgentService: {} });
    await first;

    expect(client.services).toBe(newServices);
    expect(client.agent).toBe(newAgent);
  });

  it("does not mark a closed client connected after server-info resolves", async () => {
    const pending = deferred<any>();
    vi.stubGlobal("fetch", vi.fn(() => pending.promise));
    const onStatus = vi.fn();
    const client = new ZCodeSessionClient({
      workspacePath: "D:\\workspace",
      onView: vi.fn(),
      onStatus,
    });

    const connecting = client.connect();
    client.close();
    pending.resolve({
      ok: true,
      json: async () => ({ workspaces: [{ path: "D:\\workspace" }] }),
    });
    await connecting;

    expect(connectViaWebSocket).not.toHaveBeenCalled();
    expect(onStatus).not.toHaveBeenCalledWith("connected");
  });

  it("does not subscribe or persist an old create after the transport changes", async () => {
    const values = installStorage();
    const client = createClient() as any;
    client.projectRoot = "d:/workspace";
    client.projectId = "project";
    const pending = deferred<any>();
    const oldAgent = {
      sendConversationCommandV4: vi.fn(() => pending.promise),
      subscribeConversationV4: vi.fn(),
    };
    client.agent = oldAgent;
    client.transportEpoch = 5;

    const creating = client.createSession(5);
    client.transportEpoch = 6;
    const newAgent = { subscribeConversationV4: vi.fn() };
    client.agent = newAgent;
    pending.resolve({ status: "accepted", result: { sessionId: "old-session" } });

    await expect(creating).rejects.toMatchObject({ name: "StaleTransportError" });
    expect(oldAgent.subscribeConversationV4).not.toHaveBeenCalled();
    expect(newAgent.subscribeConversationV4).not.toHaveBeenCalled();
    expect(values.has("dcode-session-id:d:/workspace")).toBe(false);
  });
});
