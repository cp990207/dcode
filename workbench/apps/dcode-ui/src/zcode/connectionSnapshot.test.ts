import { afterEach, describe, expect, it, vi } from "vitest";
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

function setupClient() {
  installStorage();
  const client = new ZCodeSessionClient({
    workspacePath: "D:\\workspace",
    wsUrl: "ws://test",
    onView: vi.fn(),
    onStatus: vi.fn(),
  }) as any;
  client.projectRoot = "d:/workspace";
  client.projectId = "project";
  client.transportEpoch = 1;
  return client;
}

function snapshotFrame(sessionId: string, subscriptionId: string, snapshot: any) {
  return {
    topic: `conversation/${sessionId}`,
    subscriptionId,
    frame: { payload: { kind: "snapshot", snapshot } },
  };
}

function emptySnapshot(mode: string, logEpoch: string) {
  return {
    revision: 0,
    logEpoch,
    config: { mode },
    rows: { window: [] },
  };
}

function installAgent(client: any, subscribe: ReturnType<typeof vi.fn>) {
  const send = vi.fn(async (params: any) => {
    if (params.envelope.type === "createSession") {
      return {
        status: "accepted",
        result: { sessionId: params.envelope.payload.sessionId },
      };
    }
    return { status: "accepted" };
  });
  client.agent = {
    sendConversationCommandV4: send,
    subscribeConversationV4: subscribe,
    unsubscribeConversationV4: vi.fn(async () => ({})),
  };
  return send;
}

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("conversation snapshot readiness", () => {
  it("waits for the first snapshot after subscribe ACK before resolving createSession", async () => {
    const client = setupClient();
    const ack = deferred<any>();
    const subscribe = vi.fn((_params: any) => ack.promise);
    installAgent(client, subscribe);

    let settled = false;
    const creating = client.createSession(1).then(() => {
      settled = true;
    });
    await vi.waitFor(() => expect(subscribe).toHaveBeenCalledTimes(1));
    const sessionId = subscribe.mock.calls[0][0].sessionId;

    ack.resolve({ ack: { subscriptionId: "sub-new" } });
    await vi.waitFor(() => expect(client.subscriptionId).toBe("sub-new"));
    expect(settled).toBe(false);

    client.onFrame(snapshotFrame(sessionId, "sub-new", emptySnapshot("yolo", "epoch-new")));
    await creating;

    expect(client.view.sessionId).toBe(sessionId);
    expect(client.view.logEpoch).toBe("epoch-new");
    expect(client.view.config.mode).toBe("yolo");
  });

  it("stages a pre-ACK snapshot and ignores frames from an older subscription", async () => {
    const client = setupClient();
    const ack = deferred<any>();
    const subscribe = vi.fn((_params: any) => ack.promise);
    installAgent(client, subscribe);

    const creating = client.createSession(1);
    await vi.waitFor(() => expect(subscribe).toHaveBeenCalledTimes(1));
    const sessionId = subscribe.mock.calls[0][0].sessionId;

    client.onFrame(snapshotFrame(sessionId, "sub-old", emptySnapshot("build", "epoch-old")));
    client.onFrame(snapshotFrame(sessionId, "sub-new", emptySnapshot("yolo", "epoch-new")));
    expect(client.view.logEpoch).toBe("");

    ack.resolve({ ack: { subscriptionId: "sub-new" } });
    await creating;
    expect(client.view.logEpoch).toBe("epoch-new");

    client.onFrame(snapshotFrame(sessionId, "sub-old", emptySnapshot("build", "epoch-stale")));
    expect(client.view.logEpoch).toBe("epoch-new");
    expect(client.view.config.mode).toBe("yolo");
  });

  it("waits for snapshot and skips the mode command when the inherited mode already matches", async () => {
    const client = setupClient();
    const ack = deferred<any>();
    const subscribe = vi.fn((_params: any) => ack.promise);
    const send = installAgent(client, subscribe);

    const creating = client.createSession(1);
    await vi.waitFor(() => expect(subscribe).toHaveBeenCalledTimes(1));
    const sessionId = subscribe.mock.calls[0][0].sessionId;
    ack.resolve({ ack: { subscriptionId: "sub-new" } });
    await vi.waitFor(() => expect(client.subscriptionId).toBe("sub-new"));

    let switched = false;
    const switching = client.switchCollaborationMode("yolo").then(() => {
      switched = true;
    });
    await Promise.resolve();
    expect(switched).toBe(false);
    expect(send).toHaveBeenCalledTimes(1);

    client.onFrame(snapshotFrame(sessionId, "sub-new", emptySnapshot("yolo", "epoch-new")));
    await Promise.all([creating, switching]);

    expect(switched).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("sends the mode CAS command after snapshot when the inherited mode differs", async () => {
    const client = setupClient();
    const ack = deferred<any>();
    const subscribe = vi.fn((_params: any) => ack.promise);
    const send = installAgent(client, subscribe);

    const creating = client.createSession(1);
    await vi.waitFor(() => expect(subscribe).toHaveBeenCalledTimes(1));
    const sessionId = subscribe.mock.calls[0][0].sessionId;
    ack.resolve({ ack: { subscriptionId: "sub-new" } });
    await vi.waitFor(() => expect(client.subscriptionId).toBe("sub-new"));

    const switching = client.switchCollaborationMode("yolo");
    client.onFrame(snapshotFrame(sessionId, "sub-new", emptySnapshot("build", "epoch-new")));
    await Promise.all([creating, switching]);

    const modeCall = send.mock.calls.find(
      ([params]) => params.envelope.type === "switchCollaborationMode",
    );
    expect(modeCall?.[0].envelope).toMatchObject({
      type: "switchCollaborationMode",
      sessionId,
      baseRevision: 0,
      baseLogEpoch: "epoch-new",
      payload: { mode: "yolo" },
    });
  });

  it("sends the full V4 interaction answer shape", async () => {
    const client = setupClient();
    client.sessionId = "session";
    const send = installAgent(client, vi.fn());
    const answer = { action: "accept" as const, content: { answer: "approve" } };

    await client.resolveInteraction("plan-interaction", answer);

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        envelope: expect.objectContaining({
          type: "resolveInteraction",
          sessionId: "session",
          payload: { interactionId: "plan-interaction", answer },
        }),
      }),
    );
  });

  it("does not mark a restored session ready until its snapshot arrives", async () => {
    const client = setupClient();
    const values = installStorage();
    const ack = deferred<any>();
    const subscribe = vi.fn((_params: any) => ack.promise);
    installAgent(client, subscribe);
    values.set("dcode-session-id:d:/workspace", "saved-session");

    let settled = false;
    const restoring = client.restoreSession(1).then((result: boolean) => {
      settled = result;
      return result;
    });
    await vi.waitFor(() => expect(subscribe).toHaveBeenCalledTimes(1));
    ack.resolve({ ack: { subscriptionId: "sub-saved" } });
    await vi.waitFor(() => expect(client.subscriptionId).toBe("sub-saved"));
    expect(settled).toBe(false);

    client.onFrame(
      snapshotFrame("saved-session", "sub-saved", emptySnapshot("guarded", "epoch-saved")),
    );
    await expect(restoring).resolves.toBe(true);
    expect(client.view.logEpoch).toBe("epoch-saved");
  });
});
