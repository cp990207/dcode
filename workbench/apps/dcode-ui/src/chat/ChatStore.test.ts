// @vitest-environment node
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ChatStore } from "../../../dcode-desktop/src/chat/ChatStore";
import type { ChatAttempt } from "../../../dcode-desktop/src/chat/types";

const model = { providerId: "deepseek", modelId: "deepseek-chat" };
const now = "2026-12-24T06:32:00.000Z";

describe("ChatStore", () => {
  let root: string;
  let store: ChatStore;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "dcode-chat-store-"));
    store = new ChatStore(root);
    await store.init();
  });

  afterEach(async () => {
    await store.close();
    await rm(root, { recursive: true, force: true });
  });

  it("creates history only after an accepted message and supports local search", async () => {
    const text = "这是一个用于验证对话历史与本地搜索的较长问题";
    const created = await store.createAccepted({ requestId: "r1", text, model, web: "auto", now });
    expect(created.conversation.title).toBe([...text].slice(0, 24).join(""));
    expect(created.conversation.turns).toHaveLength(1);
    const page = await store.list({ query: "本地搜索" });
    expect(page.total).toBe(1);
    expect(page.items[0].id).toBe(created.conversation.id);
    expect((await store.list({ query: "不存在" })).total).toBe(0);
  });

  it("appends turns and retry attempts without duplicating the user message", async () => {
    const created = await store.createAccepted({ requestId: "r1", text: "first", model, web: "auto", now });
    const appended = await store.appendAccepted(created.conversation.id, {
      requestId: "r2",
      text: "second",
      model,
      web: "off",
      now: "2026-12-24T06:33:00.000Z",
    });
    expect(appended.conversation.turns).toHaveLength(2);
    const attempt = await store.appendAttempt(created.conversation.id, appended.turnId, {
      requestId: "r3",
      model,
      web: "auto",
      now: "2026-12-24T06:34:00.000Z",
    });
    expect(attempt.status).toBe("accepted");
    const conversation = await store.get(created.conversation.id);
    expect(conversation.turns[1].userText).toBe("second");
    expect(conversation.turns[1].attempts.map((item) => item.requestId)).toEqual(["r2", "r3"]);
  });

  it("keeps the first terminal state immutable", async () => {
    const created = await store.createAccepted({ requestId: "r1", text: "first", model, web: "auto", now });
    await store.setTerminal(created.conversation.id, created.turnId, "r1", {
      status: "done",
      text: "answer",
      completedAt: "2026-12-24T06:33:00.000Z",
    });
    await store.saveAttempt(created.conversation.id, created.turnId, {
      requestId: "r1",
      status: "streaming",
      text: "late",
      createdAt: now,
      model,
      webMode: "auto",
      sources: [],
      citedIds: [],
      searchCount: 0,
    } satisfies ChatAttempt);
    const conversation = await store.get(created.conversation.id);
    expect(conversation.turns[0].attempts[0].status).toBe("done");
    expect(conversation.turns[0].attempts[0].text).toBe("answer");
  });

  it("marks unfinished attempts interrupted after restart and never auto-resends", async () => {
    const created = await store.createAccepted({ requestId: "r1", text: "first", model, web: "auto", now });
    await store.saveAttempt(created.conversation.id, created.turnId, {
      requestId: "r1",
      status: "streaming",
      text: "partial",
      createdAt: now,
      model,
      webMode: "auto",
      sources: [],
      citedIds: [],
      searchCount: 0,
    });
    await store.close();
    store = new ChatStore(root);
    await store.init();
    const conversation = await store.get(created.conversation.id);
    expect(conversation.turns[0].attempts[0].status).toBe("interrupted");
    expect(conversation.turns[0].attempts[0].text).toBe("partial");
    expect(conversation.turns[0].attempts[0].completedAt).toBeTruthy();
  });

  it("deletes history and rejects late writes", async () => {
    const created = await store.createAccepted({ requestId: "r1", text: "first", model, web: "auto", now });
    await store.deleteConversation(created.conversation.id);
    await expect(store.get(created.conversation.id)).rejects.toThrow();
    await expect(store.saveAttempt(created.conversation.id, created.turnId, {
      requestId: "r1",
      status: "streaming",
      text: "late",
      createdAt: now,
      model,
      webMode: "auto",
      sources: [],
      citedIds: [],
      searchCount: 0,
    })).rejects.toThrow();
    expect(await readdir(join(root, "conversations"))).toEqual([]);
  });
});
