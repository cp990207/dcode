// @vitest-environment node
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatService } from "../../../dcode-desktop/src/chat/ChatService";
import { FileSearchCredentialStore } from "../../../dcode-desktop/src/chat/SearchCredentialStore";
import { completeModel, streamModel, type ModelToolCall } from "../../../dcode-desktop/src/chat/ModelAdapter";
import { searchWeb } from "../../../dcode-desktop/src/chat/SearchAdapter";
import type { ChatNotification, ChatRequest } from "../../../dcode-desktop/src/chat/types";

vi.mock("../../../dcode-desktop/src/chat/ModelAdapter", () => ({
  completeModel: vi.fn(),
  streamModel: vi.fn(),
  testModelConnectivity: vi.fn(),
}));

vi.mock("../../../dcode-desktop/src/chat/SearchAdapter", () => ({
  searchWeb: vi.fn(),
  testSearchConnection: vi.fn(),
}));

const completeMock = vi.mocked(completeModel);
const streamMock = vi.mocked(streamModel);
const searchMock = vi.mocked(searchWeb);
const credentialCipher = {
  encrypt(value: string) {
    return `encrypted:${Buffer.from(value, "utf8").toString("base64")}`;
  },
  decrypt(value: string) {
    if (!value.startsWith("encrypted:")) throw new Error("invalid ciphertext");
    return Buffer.from(value.slice("encrypted:".length), "base64").toString("utf8");
  },
};

function request(overrides: Partial<ChatRequest> = {}): ChatRequest {
  return {
    requestId: "request-1",
    text: "你好",
    model: { providerId: "deepseek", modelId: "deepseek-chat" },
    web: "auto",
    timeZone: "Asia/Shanghai",
    ...overrides,
  };
}

function toolCall(query: string, id = "call_1"): ModelToolCall {
  return { id, name: "web_search", arguments: JSON.stringify({ query }) };
}

function source(id: string, url: string, title = "News", evidence?: string) {
  return {
    id,
    url,
    title,
    domain: new URL(url).hostname,
    snippet: `${title} snippet`,
    ...(evidence ? { evidence } : {}),
    retrievedAt: "2026-12-24T06:32:00.000Z",
  };
}

async function waitFor(predicate: () => boolean, timeoutMs = 3000): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) throw new Error("timeout");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe("ChatService model-driven web search", () => {
  let root: string;
  let service: ChatService;
  let events: ChatNotification[];
  let bridge: any;

  const turnEvents = (requestId: string) =>
    events.filter((event) => "requestId" in event && event.requestId === requestId);
  const hasTerminal = (requestId: string) =>
    turnEvents(requestId).some((event) => ["done", "cancelled", "error"].includes(event.type));
  const waitForTerminal = (requestId: string) => waitFor(() => hasTerminal(requestId));

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "dcode-chat-service-"));
    events = [];
    bridge = {
      getCatalog: vi.fn(async () => ({ revision: 1, models: [] })),
      resolveModel: vi.fn(async () => ({
        providerId: "deepseek",
        modelId: "deepseek-chat",
        protocol: "openai-chat-completions",
        baseUrl: "https://api.deepseek.com",
        apiKey: "secret",
        headers: {},
      })),
      getSearchCredentials: vi.fn(async () => []),
    };
    completeMock.mockReset();
    streamMock.mockReset();
    searchMock.mockReset();
    completeMock.mockResolvedValue({ text: "", toolCalls: [] });
    streamMock.mockImplementation(async function* () {
      yield "Hello";
    });
    searchMock.mockResolvedValue([source("S1", "https://example.com/news")]);
    service = new ChatService({
      rootDir: root,
      providerSettings: bridge,
      searchCredentials: new FileSearchCredentialStore({
        filePath: join(root, "search-credentials.json"),
        cipher: credentialCipher,
      }),
      emit: (event) => events.push(event),
      now: () => new Date("2026-12-24T06:32:00.000Z"),
    });
    await service.init();
  });

  afterEach(async () => {
    await service.dispose();
    await rm(root, { recursive: true, force: true });
  });

  it("streams a non-search answer with ordered terminal-safe events when the model declines the tool", async () => {
    const accepted = await service.send(request());
    await waitForTerminal(accepted.requestId);
    expect(completeMock).toHaveBeenCalledTimes(1);
    expect(completeMock.mock.calls[0]?.[2]).toMatchObject({
      toolChoice: "auto",
      tools: [expect.objectContaining({ name: "web_search" })],
    });
    expect(searchMock).not.toHaveBeenCalled();
    const list = turnEvents(accepted.requestId);
    expect(list.map((event) => event.type)).toEqual(["accepted", "delta", "done"]);
    expect(list.map((event) => "seq" in event ? event.seq : 0)).toEqual([1, 2, 3]);
    const conversation = await service.openConversation(accepted.chatId);
    expect(conversation.turns[0].attempts[0].text).toBe("Hello");
    expect(conversation.turns[0].attempts[0].status).toBe("done");
  });

  it("does not trigger search from keywords when the model chooses not to call web_search", async () => {
    await service.saveStandaloneSearchCredential("deepseek", "search-secret");
    const accepted = await service.send(request({ text: "今天有什么新闻？最新天气和价格如何？" }));
    await waitForTerminal(accepted.requestId);
    expect(completeMock).toHaveBeenCalledTimes(1);
    expect(searchMock).not.toHaveBeenCalled();
  });

  it("searches immediately with the model query for non-keyword phrasing and binds sources", async () => {
    await service.saveStandaloneSearchCredential("deepseek", "search-secret");
    completeMock.mockResolvedValue({ text: "", toolCalls: [toolCall("云城 实时动态")] });
    streamMock.mockImplementation(async function* () {
      yield "当前情况如下 [[S1]]";
    });
    const accepted = await service.send(request({ text: "帮我看看那边现在是什么情况" }));
    await waitForTerminal(accepted.requestId);

    expect(turnEvents(accepted.requestId).some((event) => event.type === "confirmSearch")).toBe(false);
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(searchMock).toHaveBeenCalledWith(expect.objectContaining({
      service: "deepseek",
      apiKey: "search-secret",
      query: "云城 实时动态",
    }));
    const searching = turnEvents(accepted.requestId).find((event) => event.type === "searching");
    expect(searching?.type === "searching" && searching.query).toBe("云城 实时动态");
    const done = turnEvents(accepted.requestId).find((event) => event.type === "done");
    expect(done?.type === "done" && done.citedIds).toEqual(["S1"]);
    expect(done?.type === "done" && done.searchCount).toBe(1);
  });

  it("never rewrites or expands a query generated by the model", async () => {
    await service.saveStandaloneSearchCredential("deepseek", "search-secret");
    completeMock.mockResolvedValue({
      text: "",
      toolCalls: [toolCall("云城美术馆 2026-12-26 延时开放 预约须知")],
    });
    await service.send(request({ text: "周六晚上要预约吗" }));
    await waitForTerminal("request-1");
    expect(searchMock.mock.calls[0]?.[0].query).toBe("云城美术馆 2026-12-26 延时开放 预约须知");
  });

  it("deduplicates context with prior turns for the planner", async () => {
    const first = await service.send(request({ text: "周六云城有什么展览" }));
    await waitForTerminal(first.requestId);
    completeMock.mockClear();
    completeMock.mockResolvedValue({ text: "", toolCalls: [toolCall("云城 预约须知")] });
    const second = await service.send(request({ chatId: first.chatId, requestId: "request-2", text: "哪家需要预约？" }));
    await waitForTerminal(second.requestId);
    const plannerMessages = completeMock.mock.calls[0]?.[1] ?? [];
    expect(plannerMessages.some((message) => message.role === "user" && message.content === "周六云城有什么展览")).toBe(true);
  });

  it("deduplicates concurrent sends with the same request ID", async () => {
    const input = request();
    const [left, right] = await Promise.all([service.send(input), service.send(input)]);
    expect(left).toEqual(right);
    await waitForTerminal(input.requestId);
    const page = await service.listConversations();
    expect(page.total).toBe(1);
    expect(streamMock).toHaveBeenCalledTimes(1);
  });

  it("never calls planner or search in off mode and answers without web_mode_required errors", async () => {
    const accepted = await service.send(request({ text: "联网查一下今天的最新消息", web: "off" }));
    await waitForTerminal(accepted.requestId);
    expect(completeMock).not.toHaveBeenCalled();
    expect(searchMock).not.toHaveBeenCalled();
    expect(turnEvents(accepted.requestId).some((event) => event.type === "error")).toBe(false);
    const finalMessages = streamMock.mock.calls[0]?.[1] ?? [];
    expect(finalMessages[0]?.content).toContain("Web search is disabled");
  });

  it("lets an explicit user no-web instruction override always mode without calling planner or search", async () => {
    await service.saveStandaloneSearchCredential("deepseek", "search-secret");
    completeMock.mockResolvedValue({ text: "", toolCalls: [toolCall("should not run")] });
    const accepted = await service.send(request({ text: "不要联网，直接改写这段话", web: "always" }));
    await waitForTerminal(accepted.requestId);
    expect(completeMock).not.toHaveBeenCalled();
    expect(searchMock).not.toHaveBeenCalled();
    expect(turnEvents(accepted.requestId).some((event) => event.type === "done")).toBe(true);
    expect(turnEvents(accepted.requestId).some((event) => event.type === "notice" && event.message.includes("不联网"))).toBe(true);
  });

  it("uses model queries in always mode and falls back to user text if needed", async () => {
    await service.saveStandaloneSearchCredential("deepseek", "search-secret");
    completeMock.mockResolvedValueOnce({ text: "", toolCalls: [toolCall("模型定制检索词")] });
    const first = await service.send(request({ requestId: "req-always-1", text: "普通问题一", web: "always" }));
    await waitForTerminal(first.requestId);
    expect(searchMock.mock.calls[0]?.[0].query).toBe("模型定制检索词");

    completeMock.mockResolvedValueOnce({ text: "no call", toolCalls: [] });
    const second = await service.send(request({ requestId: "req-always-2", text: "普通问题二", web: "always" }));
    await waitForTerminal(second.requestId);
    expect(searchMock.mock.calls[1]?.[0].query).toBe("普通问题二");
  });

  it("asks for confirmation only when confirmBeforeSearch is enabled, and honors edited queries", async () => {
    await service.saveStandaloneSearchCredential("deepseek", "search-secret");
    expect((await service.getSearchSettings()).confirmBeforeSearch).toBe(false);
    const updated = await service.updateSearchSettings({ confirmBeforeSearch: true });
    expect(updated.confirmBeforeSearch).toBe(true);

    completeMock.mockResolvedValue({ text: "", toolCalls: [toolCall("模型初始检索词")] });
    const accepted = await service.send(request({ text: "帮我核实一下" }));
    await waitFor(() => turnEvents(accepted.requestId).some((event) => event.type === "confirmSearch"));
    expect(searchMock).not.toHaveBeenCalled();
    await service.confirmSearch(accepted.requestId, "allow-once", "用户修改后的检索词");
    await waitForTerminal(accepted.requestId);
    expect(searchMock.mock.calls[0]?.[0].query).toBe("用户修改后的检索词");
  });

  it("supports cancel and model-only choices when confirmation is enabled", async () => {
    await service.saveStandaloneSearchCredential("deepseek", "search-secret");
    await service.updateSearchSettings({ confirmBeforeSearch: true });
    completeMock.mockResolvedValue({ text: "", toolCalls: [toolCall("模型检索词")] });

    const cancelled = await service.send(request({ requestId: "req-cancel-confirm", text: "查证一下" }));
    await waitFor(() => turnEvents(cancelled.requestId).some((event) => event.type === "confirmSearch"));
    await service.confirmSearch(cancelled.requestId, "cancel");
    await waitForTerminal(cancelled.requestId);
    expect(turnEvents(cancelled.requestId).some((event) => event.type === "cancelled")).toBe(true);

    const modelOnly = await service.send(request({ requestId: "req-model-only-confirm", text: "查证一下" }));
    await waitFor(() => turnEvents(modelOnly.requestId).some((event) => event.type === "confirmSearch"));
    await service.confirmSearch(modelOnly.requestId, "model-only");
    await waitForTerminal(modelOnly.requestId);
    expect(searchMock).not.toHaveBeenCalled();
    expect(turnEvents(modelOnly.requestId).some((event) => event.type === "done")).toBe(true);
  });

  it("saves standalone search credentials without exposing or persisting plaintext", async () => {
    const apiKey = "standalone-search-secret";
    const settings = await service.saveStandaloneSearchCredential("deepseek", apiKey);

    expect(settings.configured.deepseek).toBe(true);
    expect(settings.standalone.deepseek).toBe(true);
    expect(JSON.stringify(settings)).not.toContain(apiKey);
    const raw = await readFile(join(root, "search-credentials.json"), "utf8");
    expect(raw).not.toContain(apiKey);
    expect(JSON.parse(raw).credentials.deepseek.ciphertext).toContain("encrypted:");
  });

  it("keeps DeepSeek and Zhipu standalone credentials separate", async () => {
    await service.saveStandaloneSearchCredential("deepseek", "deepseek-search-secret");
    await service.saveStandaloneSearchCredential("zhipu", "zhipu-search-secret");
    await service.updateSearchSettings({ service: "zhipu" });

    const result = await service.testSearch();

    expect(result.success).toBe(true);
    expect(searchMock).toHaveBeenCalledWith(expect.objectContaining({
      service: "zhipu",
      apiKey: "zhipu-search-secret",
    }));
  });

  it("remembers authorization per credential and invalidates it when the key is replaced", async () => {
    await service.saveStandaloneSearchCredential("deepseek", "first-search-secret");
    await service.updateSearchSettings({ confirmBeforeSearch: true });
    completeMock.mockResolvedValue({ text: "", toolCalls: [toolCall("q") ] });

    const first = await service.send(request({ requestId: "req-remember-1", text: "查一下" }));
    await waitFor(() => turnEvents(first.requestId).some((event) => event.type === "confirmSearch"));
    await service.confirmSearch(first.requestId, "remember");
    await waitForTerminal(first.requestId);
    expect((await service.getSearchSettings()).authorized).toBe(true);

    const second = await service.send(request({ requestId: "req-remember-2", text: "再查一下" }));
    await waitForTerminal(second.requestId);
    expect(turnEvents(second.requestId).some((event) => event.type === "confirmSearch")).toBe(false);

    await service.saveStandaloneSearchCredential("deepseek", "second-search-secret");
    expect((await service.getSearchSettings()).authorized).toBe(false);
  });

  it("deletes a standalone credential without falling back to another vendor", async () => {
    await service.saveStandaloneSearchCredential("deepseek", "standalone-search-secret");

    const settings = await service.deleteStandaloneSearchCredential("deepseek");

    expect(settings.configured.deepseek).toBe(false);
    expect(settings.standalone.deepseek).toBe(false);
    expect(settings.authorized).toBe(false);
    expect((await service.testSearch()).success).toBe(false);
  });

  it("answers with a notice when search is needed but not configured", async () => {
    completeMock.mockResolvedValue({ text: "", toolCalls: [toolCall("实时检索")] });
    const accepted = await service.send(request({ text: "那边情况如何" }));
    await waitForTerminal(accepted.requestId);
    expect(searchMock).not.toHaveBeenCalled();
    expect(turnEvents(accepted.requestId).some((event) => event.type === "done")).toBe(true);
    expect(turnEvents(accepted.requestId).some((event) => event.type === "notice" && event.message.includes("尚未配置搜索服务"))).toBe(true);
  });

  it("degrades gracefully when a model does not support tool calls in auto mode", async () => {
    await service.saveStandaloneSearchCredential("deepseek", "search-secret");
    completeMock.mockRejectedValue(new Error("tools is not supported"));
    const accepted = await service.send(request({ text: "随便聊聊最新话题" }));
    await waitForTerminal(accepted.requestId);
    expect(searchMock).not.toHaveBeenCalled();
    expect(turnEvents(accepted.requestId).some((event) => event.type === "done")).toBe(true);
    expect(turnEvents(accepted.requestId).some((event) => event.type === "notice" && event.message.includes("未能调用网页搜索工具"))).toBe(true);
  });

  it("still searches user text in always mode when the planner call fails", async () => {
    await service.saveStandaloneSearchCredential("deepseek", "search-secret");
    completeMock.mockRejectedValue(new Error("tools unsupported"));
    const accepted = await service.send(request({ text: "必须查这个", web: "always" }));
    await waitForTerminal(accepted.requestId);
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(searchMock.mock.calls[0]?.[0].query).toBe("必须查这个");
  });

  it("merges up to two model queries with unique source IDs and passes long evidence to the answer model", async () => {
    await service.saveStandaloneSearchCredential("deepseek", "search-secret");
    completeMock.mockResolvedValue({
      text: "",
      toolCalls: [toolCall("q1", "a"), toolCall("Q1", "b"), toolCall("q2", "c"), toolCall("q3", "d")],
    });
    searchMock
      .mockResolvedValueOnce([source("S1", "https://example.com/a", "A", "Long evidence A")])
      .mockResolvedValueOnce([
        source("S1", "https://example.com/a", "A duplicate"),
        source("S2", "https://example.com/b", "B", "Long evidence B"),
      ]);
    streamMock.mockImplementation(async function* () {
      yield "结论一 [[S1]]，结论二 [[S2]]";
    });
    const accepted = await service.send(request({ text: "帮我对比两边" }));
    await waitForTerminal(accepted.requestId);

    expect(searchMock).toHaveBeenCalledTimes(2);
    expect(searchMock.mock.calls.map((call) => call[0].query)).toEqual(["q1", "q2"]);
    const conversation = await service.openConversation(accepted.chatId);
    const attempt = conversation.turns[0].attempts[0];
    expect(attempt.sources.map((item) => item.id)).toEqual(["S1", "S2"]);
    expect(attempt.sources.map((item) => item.url)).toEqual(["https://example.com/a", "https://example.com/b"]);
    expect(attempt.searchCount).toBe(2);
    expect(attempt.citedIds).toEqual(["S1", "S2"]);
    const answerSystem = streamMock.mock.calls[0]?.[1]?.[0]?.content ?? "";
    expect(answerSystem).toContain("Long evidence A");
    expect(answerSystem).toContain("Long evidence B");
    const resultsEvents = turnEvents(accepted.requestId).filter((event) => event.type === "results");
    expect(resultsEvents.at(-1)?.type === "results" && resultsEvents.at(-1)?.sources.length).toBe(2);
  });

  it("keeps successful evidence when a second query fails", async () => {
    await service.saveStandaloneSearchCredential("deepseek", "search-secret");
    completeMock.mockResolvedValue({ text: "", toolCalls: [toolCall("q1"), toolCall("q2", "c2")] });
    searchMock
      .mockResolvedValueOnce([source("S1", "https://example.com/ok", "OK")])
      .mockRejectedValueOnce(new Error("search timeout"));
    const accepted = await service.send(request({ text: "综合查证" }));
    await waitForTerminal(accepted.requestId);
    const conversation = await service.openConversation(accepted.chatId);
    expect(conversation.turns[0].attempts[0].status).toBe("done");
    expect(conversation.turns[0].attempts[0].sources).toHaveLength(1);
    expect(turnEvents(accepted.requestId).some((event) => event.type === "notice" && event.message.includes("部分检索未成功"))).toBe(true);
  });

  it("forces web retry to search even when the planner emits no tool call", async () => {
    await service.saveStandaloneSearchCredential("deepseek", "search-secret");
    const first = await service.send(request({ text: "周末展览安排" }));
    await waitForTerminal(first.requestId);
    completeMock.mockClear();
    searchMock.mockClear();
    await service.retry(first.chatId, (await service.openConversation(first.chatId)).turns[0].id, "web");
    await waitFor(() => searchMock.mock.calls.length === 1);
    await waitFor(() => events.filter((event) => event.type === "done").length >= 2);
    expect(completeMock).toHaveBeenCalledTimes(1);
    expect(searchMock.mock.calls[0]?.[0].query).toBe("周末展览安排");
  });

  it("rejects late events after deleting a running conversation", async () => {
    let release: (() => void) | undefined;
    streamMock.mockImplementation(async function* () {
      yield "partial";
      await new Promise<void>((resolve) => { release = resolve; });
      yield "late";
    });
    const accepted = await service.send(request());
    await waitFor(() => turnEvents(accepted.requestId).some((event) => event.type === "delta"));
    await service.deleteConversation(accepted.chatId);
    release?.();
    await new Promise((resolve) => setTimeout(resolve, 50));
    await expect(service.openConversation(accepted.chatId)).rejects.toThrow();
    expect(events.some((event) => "requestId" in event && event.requestId === accepted.requestId && ["done", "cancelled", "error"].includes(event.type))).toBe(false);
  });
});
