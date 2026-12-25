export function installMockChatClient() {
  const listeners = new Set();
  const conversations = [];
  const pending = new Map();
  const timers = new Map();
  const stats = { searchCalls: 0, modelCalls: 0, cancelled: 0, sent: 0, searchKeyUpdates: 0 };
  let sequence = 0;
  let authorized = false;
  let settings = {
    service: "deepseek",
    credentialProviderId: "deepseek",
    defaultWebMode: "auto",
    confirmBeforeSearch: false,
    authorized: false,
    credentials: [
      { providerId: "deepseek", providerName: "DeepSeek", service: "deepseek" },
      { providerId: "zhipu", providerName: "智谱", service: "zhipu" },
    ],
    configured: { deepseek: true, zhipu: true },
    standalone: { deepseek: false, zhipu: false },
  };

  window.__CHAT_MOCK_STATS__ = stats;

  const id = (prefix) => `${prefix}_${crypto.randomUUID()}`;
  const clone = (value) => structuredClone(value);
  const emit = (event) => {
    for (const listener of [...listeners]) listener(event);
  };
  const later = (requestId, callback, delay = 20) => {
    const timer = setTimeout(() => {
      timers.delete(requestId);
      callback();
    }, delay);
    timers.set(requestId, timer);
  };
  const clearTimer = (requestId) => {
    const timer = timers.get(requestId);
    if (timer) clearTimeout(timer);
    timers.delete(requestId);
  };
  const summary = (conversation) => ({
    id: conversation.id,
    title: conversation.title,
    preview: conversation.turns.at(-1)?.attempts.at(-1)?.text || conversation.turns.at(-1)?.userText || "",
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    pinned: conversation.pinned,
    archived: conversation.archived,
    webMode: conversation.webMode,
    messageCount: conversation.turns.length * 2,
  });
  const sourceFor = (text) => text.includes("预约")
    ? {
        id: "S1",
        url: "https://example.com/reservation",
        title: "云城美术馆参观预约须知",
        domain: "example.com",
        snippet: "周末夜展需提前预约，入场时出示预约码。",
        publishedAt: "2026-12-22",
        retrievedAt: new Date().toISOString(),
      }
    : {
        id: "S1",
        url: "https://example.com/exhibition",
        title: "云城周末夜展公告",
        domain: "example.com",
        snippet: "云城美术馆周六开放至 21:30，21:00 停止入场。",
        publishedAt: "2026-12-22",
        retrievedAt: new Date().toISOString(),
      };

  const stream = (requestId, chatId, turnId, text, sources = []) => {
    stats.modelCalls += 1;
    const attempt = conversations.find((item) => item.id === chatId).turns.find((item) => item.id === turnId).attempts.find((item) => item.requestId === requestId);
    attempt.status = "streaming";
    attempt.sources = sources;
    const chunks = text.match(/.{1,18}/gs) || [text];
    let index = 0;
    const step = () => {
      if (!pending.has(requestId) && !conversations.some((chat) => chat.id === chatId)) return;
      const delta = chunks[index++];
      attempt.text += delta;
      emit({ type: "delta", chatId, turnId, requestId, seq: ++sequence, text: delta });
      if (index < chunks.length) {
        later(requestId, step, 25);
        return;
      }
      attempt.status = "done";
      attempt.citedIds = sources.map((source) => source.id);
      attempt.searchedAt = sources[0]?.retrievedAt;
      attempt.searchCount = sources.length ? 1 : 0;
      emit({ type: "done", chatId, turnId, requestId, seq: ++sequence, citedIds: attempt.citedIds, searchedAt: attempt.searchedAt, searchCount: attempt.searchCount });
      pending.delete(requestId);
    };
    later(requestId, step, 20);
  };

  // Mock model tool decision: real ChatService has no keyword rules and asks the model
  // for web_search tool calls; this fixture only emulates those model outputs for UI tests.
  const modelQueryFor = (text) => {
    if (text.includes("预约")) return "云城美术馆 参观预约须知 2026-12-26";
    if (text.includes("展览")) return "云城 2026-12-26 夜展 延时开放";
    if (text.includes("活动")) return "云城 今日活动安排 核实";
    return `${text} 最新`;
  };

  const runSearch = (requestId, chatId, turnId, text, query) => {
    stats.searchCalls += 1;
    emit({ type: "searching", chatId, turnId, requestId, seq: ++sequence, query, attempt: 1 });
    later(requestId, () => {
      const sources = [sourceFor(text)];
      emit({ type: "results", chatId, turnId, requestId, seq: ++sequence, sources });
      const answer = text.includes("预约")
        ? "云城美术馆需要提前预约，入场时请出示预约码。[[S1]]"
        : "周六（12 月 26 日）云城美术馆开放至 21:30，21:00 停止入场。[[S1]]";
      stream(requestId, chatId, turnId, answer, sources);
    }, 30);
  };

  const start = (request) => {
    stats.sent += 1;
    let conversation = request.chatId ? conversations.find((item) => item.id === request.chatId) : undefined;
    if (!conversation) {
      const now = new Date().toISOString();
      conversation = {
        id: id("chat"),
        title: [...request.text].slice(0, 24).join(""),
        createdAt: now,
        updatedAt: now,
        pinned: false,
        archived: false,
        webMode: request.web,
        model: request.model,
        turns: [],
      };
      conversations.push(conversation);
    }
    const now = new Date().toISOString();
    const turnId = crypto.randomUUID();
    const attempt = {
      requestId: request.requestId,
      status: "accepted",
      text: "",
      createdAt: now,
      model: request.model,
      webMode: request.web,
      sources: [],
      citedIds: [],
      searchCount: 0,
    };
    conversation.turns.push({ id: turnId, userText: request.text, createdAt: now, activeAttemptId: request.requestId, attempts: [attempt] });
    conversation.updatedAt = now;
    pending.set(request.requestId, { request, chatId: conversation.id, turnId });
    emit({ type: "accepted", chatId: conversation.id, turnId, requestId: request.requestId, seq: ++sequence });

    const noSearch = request.web === "off" || /不要联网|翻译|改写|润色|缩成|总结|归纳/iu.test(request.text);
    const modelCallsWebTool = !noSearch && (request.web === "always" || /最新|新闻|展览|活动|预约|价格|版本|比较|对比|核实/iu.test(request.text));
    if (modelCallsWebTool && settings.confirmBeforeSearch && !authorized) {
      emit({
        type: "confirmSearch",
        chatId: conversation.id,
        turnId,
        requestId: request.requestId,
        seq: ++sequence,
        service: "deepseek",
        query: modelQueryFor(request.text),
        costNotice: "可能产生额外费用：DeepSeek Search 按成功检索计费。",
      });
      return;
    }
    if (modelCallsWebTool) {
      runSearch(request.requestId, conversation.id, turnId, request.text, modelQueryFor(request.text));
      return;
    }
    const answer = /长回答/iu.test(request.text)
      ? "这是一段用于验证停止行为的长回答。".repeat(80)
      : /微信|缩成/iu.test(request.text)
        ? "周六晚去云城美术馆看夜展，21:00 前入场即可。"
        : /翻译/iu.test(request.text)
          ? "Translation: What news is there today?"
          : "收到，我们继续聊。";
    stream(request.requestId, conversation.id, turnId, answer);
  };

  const client = {
    async listModels() {
      return {
        revision: 1,
        models: [
          { providerId: "deepseek", providerName: "DeepSeek", modelId: "deepseek-chat", protocol: "openai-chat-completions" },
          { providerId: "zhipu", providerName: "智谱", modelId: "glm-4", protocol: "openai-chat-completions" },
        ],
      };
    },
    async listConversations(input = {}) {
      const query = (input.query || "").toLowerCase();
      const archived = input.archived === true;
      const items = conversations
        .filter((item) => item.archived === archived)
        .filter((item) => !query || JSON.stringify(item).toLowerCase().includes(query))
        .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt))
        .map(summary);
      const offset = input.offset || 0;
      const limit = input.limit ?? items.length;
      return { items: items.slice(offset, offset + limit), total: items.length };
    },
    async openConversation(chatId) {
      const conversation = conversations.find((item) => item.id === chatId);
      if (!conversation) throw new Error("Conversation not found");
      return clone(conversation);
    },
    async send(request) {
      start(request);
      const active = pending.get(request.requestId);
      return { chatId: active.chatId, turnId: active.turnId, requestId: request.requestId };
    },
    async confirmSearch(requestId, decision, query) {
      const active = pending.get(requestId);
      if (!active) throw new Error("No pending search");
      if (decision === "cancel") {
        stats.cancelled += 1;
        clearTimer(requestId);
        pending.delete(requestId);
        emit({ type: "cancelled", chatId: active.chatId, turnId: active.turnId, requestId, seq: ++sequence });
        return;
      }
      if (decision === "remember") authorized = true;
      if (decision === "model-only") {
        stream(requestId, active.chatId, active.turnId, "本轮仅用模型回答，不发送搜索请求。");
        return;
      }
      runSearch(requestId, active.chatId, active.turnId, active.request.text, query || active.request.text);
    },
    async cancel(requestId) {
      const active = pending.get(requestId);
      if (!active) return;
      stats.cancelled += 1;
      clearTimer(requestId);
      pending.delete(requestId);
      emit({ type: "cancelled", chatId: active.chatId, turnId: active.turnId, requestId, seq: ++sequence });
    },
    async retry(chatId, turnId, mode) {
      const conversation = conversations.find((item) => item.id === chatId);
      const turn = conversation?.turns.find((item) => item.id === turnId);
      if (!turn) throw new Error("Turn not found");
      const requestId = id("request");
      const now = new Date().toISOString();
      const attempt = {
        requestId,
        status: "accepted",
        text: "",
        createdAt: now,
        model: turn.attempts.at(-1).model,
        webMode: mode === "model-only" ? "off" : "auto",
        sources: [],
        citedIds: [],
        searchCount: 0,
      };
      turn.attempts.push(attempt);
      turn.activeAttemptId = requestId;
      pending.set(requestId, { request: { text: turn.userText, model: attempt.model, web: attempt.webMode }, chatId, turnId });
      emit({ type: "accepted", chatId, turnId, requestId, seq: ++sequence });
      stream(requestId, chatId, turnId, mode === "model-only" ? "仅用模型重新回答。" : "重新回答：云城美术馆周六开放至 21:30。[[S1]]", mode === "model-only" ? [] : [sourceFor(turn.userText)]);
      return { chatId, turnId, requestId };
    },
    async updateConversation(chatId, patch) {
      const conversation = conversations.find((item) => item.id === chatId);
      Object.assign(conversation, patch);
      conversation.updatedAt = new Date().toISOString();
      return summary(conversation);
    },
    async deleteConversation(chatId) {
      const index = conversations.findIndex((item) => item.id === chatId);
      if (index >= 0) conversations.splice(index, 1);
      emit({ type: "conversationDeleted", chatId });
    },
    async getSearchSettings() {
      return { ...clone(settings), authorized };
    },
    async updateSearchSettings(update) {
      Object.assign(settings, update);
      settings.authorized = authorized;
      return clone(settings);
    },
    async saveStandaloneSearchCredential(service, apiKey) {
      if (typeof apiKey !== "string" || !apiKey.trim()) throw new Error("搜索 API Key 格式无效");
      stats.searchKeyUpdates += 1;
      settings.configured[service] = true;
      settings.standalone[service] = true;
      return clone(settings);
    },
    async deleteStandaloneSearchCredential(service) {
      settings.configured[service] = false;
      settings.standalone[service] = false;
      if (settings.service === service) authorized = false;
      return { ...clone(settings), authorized };
    },
    async testSearch() {
      return { success: true, message: "Mock 搜索连接成功。", resultCount: 1, latencyMs: 5 };
    },
    async testModel() {
      return { success: true };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };

  let visualChatId = null;
  if (new URLSearchParams(location.search).get("chatVisual") === "thread") {
    const now = "2026-12-24T06:32:00.000Z";
    const sources = [{ ...sourceFor("展览"), retrievedAt: now }];
    const visualConversation = {
      id: id("chat"),
      title: "云城周末夜展",
      createdAt: now,
      updatedAt: now,
      pinned: false,
      archived: false,
      webMode: "auto",
      model: { providerId: "deepseek", modelId: "deepseek-chat" },
      turns: [{
        id: crypto.randomUUID(),
        userText: "这周六，云城有哪些展览开到晚上？",
        createdAt: now,
        activeAttemptId: "visual-request",
        attempts: [{
          requestId: "visual-request",
          status: "done",
          text: "周六（12 月 26 日）云城美术馆开放至 21:30，21:00 停止入场。[[S1]]",
          createdAt: now,
          completedAt: now,
          model: { providerId: "deepseek", modelId: "deepseek-chat" },
          webMode: "auto",
          sources,
          citedIds: ["S1"],
          searchedAt: now,
          searchCount: 1,
        }],
      }],
    };
    visualChatId = visualConversation.id;
    conversations.push(visualConversation);
  }

  window.__DCODE_CHAT_CLIENT__ = client;
  localStorage.setItem("dcode-mode-state:v1", JSON.stringify({
    activeMode: "chat",
    modes: {
      code: { sidebarCollapsed: false, sessionQuery: "" },
      chat: { sidebarCollapsed: false, sessionQuery: "", activeChatId: visualChatId, readingPositions: {} },
      work: { sidebarCollapsed: false, sessionQuery: "" },
    },
    drafts: {},
    collapsed: false,
    tab: "chat",
  }));
}
