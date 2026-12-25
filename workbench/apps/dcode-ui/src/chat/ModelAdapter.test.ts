// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SseDecoder,
  buildCompleteRequestBody,
  buildModelHeaders,
  buildModelRequestBody,
  completeModel,
  extractAnthropicDelta,
  extractOpenAIChatText,
  extractOpenAIResponsesDelta,
  extractOpenAIResponsesText,
  extractToolCalls,
  modelEndpoint,
  streamModel,
} from "../../../dcode-desktop/src/chat/ModelAdapter";
import type { ResolvedModelConfig } from "../../../dcode-desktop/src/chat/ProviderSettingsBridge";

const config: ResolvedModelConfig = {
  providerId: "deepseek",
  modelId: "deepseek-chat",
  protocol: "openai-chat-completions",
  baseUrl: "https://api.deepseek.com/v1",
  apiKey: "secret-key",
  headers: {},
  maxOutputTokens: 128,
};

function sseResponse(body: string): Response {
  return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("model adapter", () => {
  it("decodes split SSE frames and CRLF boundaries", () => {
    const decoder = new SseDecoder();
    expect(decoder.push('data: {"text":"你')).toEqual([]);
    expect(decoder.push('好"}\r')).toEqual([]);
    expect(decoder.push('\n\r\n')).toEqual([{ data: '{"text":"你好"}' }]);
  });

  it("extracts text from all three protocols", () => {
    expect(extractOpenAIChatText({ choices: [{ delta: { content: "chat" } }] })).toBe("chat");
    expect(extractAnthropicDelta({ type: "content_block_delta", delta: { type: "text_delta", text: "anthropic" } })).toBe("anthropic");
    expect(extractOpenAIResponsesDelta({ type: "response.output_text.delta", delta: "responses" })).toBe("responses");
  });

  it("does not duplicate a completed Responses payload after streaming deltas", () => {
    expect(extractOpenAIResponsesDelta({
      type: "response.completed",
      response: { output: [{ type: "message", content: [{ type: "output_text", text: "full answer" }] }] },
    })).toBe("");
    expect(extractOpenAIResponsesText({
      type: "response.completed",
      response: { output: [{ type: "message", content: [{ type: "output_text", text: "full answer" }] }] },
    })).toBe("full answer");
  });

  it("builds protocol-specific endpoints and bodies without tools", () => {
    expect(modelEndpoint("openai-chat-completions", "https://api.deepseek.com/v1/")).toBe("https://api.deepseek.com/v1/chat/completions");
    expect(modelEndpoint("anthropic-messages", "https://api.anthropic.com/v1")).toBe("https://api.anthropic.com/v1/messages");
    const body = buildModelRequestBody("openai-chat-completions", config, [{ role: "user", content: "hello" }]);
    expect(body.stream).toBe(true);
    expect(body.tools).toBeUndefined();
    expect(buildModelHeaders("anthropic-messages", "key")["x-api-key"]).toBe("key");
  });

  it("streams OpenAI chat deltas", async () => {
    const fetchMock = vi.fn(async () => sseResponse(
      'data: {"choices":[{"delta":{"content":"Hello"}}]}\n\n' +
      'data: {"choices":[{"delta":{"content":" world"}}]}\n\n' +
      'data: [DONE]\n\n',
    ));
    vi.stubGlobal("fetch", fetchMock);
    const chunks: string[] = [];
    for await (const chunk of streamModel(config, [{ role: "user", content: "hello" }])) chunks.push(chunk);
    expect(chunks.join("")).toBe("Hello world");
    expect((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]).toMatchObject({ redirect: "error" });
  });

  it("streams Anthropic text deltas", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => sseResponse(
      'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi"}}\n\n' +
      'event: message_stop\ndata: {"type":"message_stop"}\n\n',
    )));
    const chunks: string[] = [];
    for await (const chunk of streamModel({ ...config, protocol: "anthropic-messages" }, [{ role: "user", content: "hello" }])) chunks.push(chunk);
    expect(chunks).toEqual(["Hi"]);
  });

  it("redacts provider echoes of the API key", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: { message: "bad secret-key" } }), {
      status: 401,
      headers: { "content-type": "application/json" },
    })));
    await expect(async () => {
      for await (const _chunk of streamModel(config, [{ role: "user", content: "hello" }])) void _chunk;
    }).rejects.toThrow("[redacted]");
  });

  it("propagates cancellation to the request", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(async () => {
      for await (const _chunk of streamModel(config, [{ role: "user", content: "hello" }], { signal: controller.signal })) void _chunk;
    }).rejects.toThrow("取消");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  const webTool = {
    name: "web_search",
    description: "Search the web",
    parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
  };

  it("builds non-streaming tool decision bodies for all three protocols", () => {
    const messages = [{ role: "user" as const, content: "hi" }];
    const chat = buildCompleteRequestBody("openai-chat-completions", config, messages, { tools: [webTool], maxTokens: 200 });
    expect(chat).toMatchObject({
      stream: false,
      max_tokens: 200,
      tool_choice: "auto",
      thinking: { type: "disabled" },
      tools: [{ type: "function", function: { name: "web_search" } }],
    });

    const nonDeepSeek = buildCompleteRequestBody(
      "openai-chat-completions",
      { ...config, baseUrl: "https://api.minimaxi.com/v1" },
      messages,
      { tools: [webTool] },
    );
    expect(nonDeepSeek.thinking).toBeUndefined();

    const anthropicConfig: ResolvedModelConfig = {
      ...config,
      protocol: "anthropic-messages",
      baseUrl: "https://api.deepseek.com/anthropic",
    };
    const anthropic = buildCompleteRequestBody(
      "anthropic-messages",
      anthropicConfig,
      messages,
      { tools: [webTool] },
    );
    expect(anthropic).toMatchObject({
      stream: false,
      thinking: { type: "disabled" },
      tool_choice: { type: "auto" },
      tools: [{ name: "web_search", input_schema: webTool.parameters }],
    });

    const responsesConfig: ResolvedModelConfig = {
      ...config,
      protocol: "openai-responses",
      baseUrl: "https://api.deepseek.com",
    };
    const responses = buildCompleteRequestBody(
      "openai-responses",
      responsesConfig,
      messages,
      { tools: [webTool] },
    );
    expect(responses).toMatchObject({
      stream: false,
      reasoning: { effort: "none" },
      tools: [{ type: "function", name: "web_search", parameters: webTool.parameters }],
    });
  });

  it("extracts tool calls from OpenAI Chat, Anthropic Messages and Responses payloads", () => {
    expect(extractToolCalls("openai-chat-completions", {
      choices: [{ message: { content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "web_search", arguments: '{"query":"杭州"}' } }] } }],
    })).toEqual([{ id: "c1", name: "web_search", arguments: '{"query":"杭州"}' }]);

    expect(extractToolCalls("anthropic-messages", {
      content: [
        { type: "text", text: "Checking" },
        { type: "tool_use", id: "tu1", name: "web_search", input: { query: "杭州 明天" } },
      ],
    })).toEqual([{ id: "tu1", name: "web_search", arguments: '{"query":"杭州 明天"}' }]);

    expect(extractToolCalls("openai-responses", {
      output: [{ type: "function_call", call_id: "fc1", name: "web_search", arguments: '{"query":"weather"}' }],
    })).toEqual([{ id: "fc1", name: "web_search", arguments: '{"query":"weather"}' }]);
  });

  it("completes a non-streaming tool decision request and parses tool calls", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      choices: [{
        message: {
          content: "",
          tool_calls: [{ id: "call_1", type: "function", function: { name: "web_search", arguments: '{"query":"北京 今日天气"}' } }],
        },
      }],
    }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await completeModel(config, [{ role: "user", content: "那边冷不冷" }], { tools: [webTool] });
    expect(result.toolCalls).toEqual([{ id: "call_1", name: "web_search", arguments: '{"query":"北京 今日天气"}' }]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.deepseek.com/v1/chat/completions");
    expect((init.headers as Record<string, string>).accept).toBe("application/json");
    expect(JSON.parse(init.body as string)).toMatchObject({ stream: false, tool_choice: "auto" });
  });

  it("cancels non-streaming tool decision requests before sending", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    controller.abort();
    await expect(completeModel(config, [{ role: "user", content: "hi" }], { signal: controller.signal })).rejects.toThrow("取消");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
