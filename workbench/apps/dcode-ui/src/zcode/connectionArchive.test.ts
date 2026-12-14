import { describe, expect, it, vi } from "vitest";
import { ZCodeSessionClient } from "./connection";
import { emptyView } from "./rows";

function createClient(onArchiveMembershipChanged = vi.fn()) {
  const onView = vi.fn();
  const client = new ZCodeSessionClient({
    workspacePath: "D:\\workspace",
    onView,
    onStatus: vi.fn(),
    onArchiveMembershipChanged,
  }) as any;
  client.projectRoot = "d:/workspace";
  client.view = {
    ...emptyView(),
    sessions: [
      { sessionId: "a", title: "A" },
      { sessionId: "b", title: "B" },
    ],
  };
  return { client, onView, onArchiveMembershipChanged };
}

describe("archive membership transport", () => {
  it("requires the project and agent transport to be ready", () => {
    const { client } = createClient();
    expect(client.isWorkspaceReady()).toBe(false);

    client.agent = {};
    expect(client.isWorkspaceReady()).toBe(true);

    client.closed = true;
    expect(client.isWorkspaceReady()).toBe(false);
  });

  it("removes an archived session from the client cache before later snapshots", async () => {
    const { client, onView } = createClient();
    client.services = {
      zcodeTaskService: {
        archiveTask: vi.fn(async () => ({ taskId: "a", title: "A", updatedAt: 10 })),
      },
    };

    await expect(client.archiveSession("a")).resolves.toEqual({
      sessionId: "a",
      title: "A",
      updatedAt: 10,
    });
    expect(client.view.sessions).toEqual([{ sessionId: "b", title: "B" }]);
    expect(onView).toHaveBeenCalledWith(client.view);
  });

  it("restores a session into the client cache without duplicating it", async () => {
    const { client, onView } = createClient();
    client.services = {
      zcodeTaskService: {
        unarchiveTask: vi.fn(async () => ({ taskId: "a", title: "A2", updatedAt: 20 })),
      },
    };

    await client.unarchiveSession("a");
    await client.unarchiveSession("a");

    expect(client.view.sessions).toEqual([
      { sessionId: "a", title: "A2", lastActivityAt: 20 },
      { sessionId: "b", title: "B" },
    ]);
    expect(onView).toHaveBeenCalledTimes(2);
  });

  it("refreshes only archive membership events from the current transport", () => {
    const { client, onArchiveMembershipChanged } = createClient();
    let listener: ((event: any) => void) | undefined;
    const dispose = vi.fn();
    client.agent = {};
    client.transportEpoch = 3;
    client.services = {
      zcodeTaskService: {
        onDynamicWorkspaceEvent: vi.fn(() => (next: (event: any) => void) => {
          listener = next;
          return { dispose };
        }),
      },
    };

    client.subscribeArchiveMembership(3);
    expect(client.services.zcodeTaskService.onDynamicWorkspaceEvent).toHaveBeenCalledWith({
      workspacePath: "d:/workspace",
    });

    listener?.({ type: "workspace_task_list_changed", reason: "task_status_changed" });
    expect(onArchiveMembershipChanged).not.toHaveBeenCalled();
    listener?.({ type: "workspace_task_list_changed", reason: "task_archived" });
    listener?.({ type: "workspace_task_list_changed", reason: "task_unarchived" });
    listener?.({ type: "workspace_task_list_changed", reason: "task_deleted" });
    expect(onArchiveMembershipChanged).toHaveBeenCalledTimes(3);

    client.transportEpoch = 4;
    listener?.({ type: "workspace_task_list_changed", reason: "task_archived" });
    expect(onArchiveMembershipChanged).toHaveBeenCalledTimes(3);

    client.teardownTransport();
    expect(dispose).toHaveBeenCalledTimes(1);
  });
});
