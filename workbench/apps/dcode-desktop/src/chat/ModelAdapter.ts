/* oxlint-disable max-lines -- Streaming and non-streaming model protocol adapters share transport and error mapping. */
import type { ResolvedModelConfig } from "./ProviderSettingsBridge";
import type { ChatError, ModelProtocol } from "./types";

export interface ModelMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ModelStreamOptions {
  signal?: AbortSignal;
}

export interface ModelToolCall {
  id: string;
  name: string;
  arguments: string;
}

export interface ModelToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ModelCompleteOptions {
  signal?: AbortSignal;
  tools?: readonly ModelToolDefinition[];
  toolChoice?: "auto" | "none";
  maxTokens?: number;
  disableThinking?: boolean;
}

export interface ModelCompleteResult {
  text: string;
  toolCalls: ModelToolCall[];
}

export interface ModelTestResult {
  success: boolean;
  message?: string;
}

export class ModelAdapterError extends Error implements ChatError {
  readonly code: string;
  readonly retryable: boolean;
  readonly phase = "model" as const;

  constructor(code: string, message: string, retryable = false) {
    super(message);
    this.name = "ModelAdapterError";
    this.code = code;
    this.retryable = retryable;
  }
}

export interface SseEvent {
  event?: string;
  data: string;
}

/** Incremental SSE decoder that preserves split UTF-8/JSON and CRLF boundaries. */
export class SseDecoder {
  private buffer = "";
  private dataLines: string[] = [];
  private eventName = "";
  private atStart = true;

  push(chunk: string): SseEvent[] {
    if (this.atStart && chunk.length > 0) {
      this.atStart = false;
      if (chunk.charCodeAt(0) === 0xfeff) chunk = chunk.slice(1);
    }
    this.buffer += chunk;
    const events: SseEvent[] = [];
    while (true) {
      const match = /[\r\n]/.exec(this.buffer);
      if (!match) break;
      const index = match.index;
      const character = this.buffer[index];
      if (character === "\r" && index === this.buffer.length - 1) break;
      const width = character === "\r" && this.buffer[index + 1] === "\n" ? 2 : 1;
      const line = this.buffer.slice(0, index);
      this.buffer = this.buffer.slice(index + width);
      const event = this.processLine(line);
      if (event) events.push(event);
    }
    return events;
  }

  flush(): SseEvent[] {
    const events: SseEvent[] = [];
    if (this.buffer) {
      const line = this.buffer;
      this.buffer = "";
      const event = this.processLine(line);
      if (event) events.push(event);
    }
    const event = this.dispatch();
    if (event) events.push(event);
    return events;
  }

  private processLine(line: string): SseEvent | undefined {
    if (line === "") return this.dispatch();
    if (line.startsWith(":")) return undefined;
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "data") this.dataLines.push(value);
    else if (field === "event") this.eventName = value;
    return undefined;
  }

  private dispatch(): SseEvent | undefined {
    if (this.dataLines.length === 0) {
      this.eventName = "";
      return undefined;
    }
    const event: SseEvent = {
      data: this.dataLines.join("\n"),
      ...(this.eventName ? { event: this.eventName } : {}),
    };
    this.dataLines = [];
    this.eventName = "";
    return event;
  }
}

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : undefined;
}

function textContent(value: unknown): string {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  let text = "";
  for (const item of value) {
    const part = asRecord(item);
    if (!part || (part.type !== undefined && part.type !== "text" && part.type !== "output_text")) {
      continue;
    }
    if (typeof part.text === "string") text += part.text;
  }
  return text;
}

export function extractOpenAIChatDelta(payload: unknown): string {
  const root = asRecord(payload);
  const choice = Array.isArray(root?.choices) ? asRecord(root.choices[0]) : undefined;
  return textContent(asRecord(choice?.delta)?.content);
}

export function extractOpenAIChatText(payload: unknown): string {
  const root = asRecord(payload);
  const choice = Array.isArray(root?.choices) ? asRecord(root.choices[0]) : undefined;
  return textContent(asRecord(choice?.message)?.content) || extractOpenAIChatDelta(payload);
}

export function extractAnthropicDelta(payload: unknown): string {
  const root = asRecord(payload);
  const delta = asRecord(root?.delta);
  return root?.type === "content_block_delta" && delta?.type === "text_delta"
    ? typeof delta.text === "string"
      ? delta.text
      : ""
    : "";
}

export function extractAnthropicText(payload: unknown): string {
  const root = asRecord(payload);
  if (root?.type !== "message" && root?.type !== "content_block") return "";
  return textContent(root.content);
}

export function extractOpenAIResponsesDelta(payload: unknown): string {
  const root = asRecord(payload);
  return root?.type === "response.output_text.delta" && typeof root.delta === "string"
    ? root.delta
    : "";
}

export function extractOpenAIResponsesText(payload: unknown): string {
  const root = asRecord(payload);
  const response = root?.type === "response.completed" ? asRecord(root.response) : root;
  if (!Array.isArray(response?.output)) return "";
  let text = "";
  for (const item of response.output) {
    const output = asRecord(item);
    if (output?.type === "message") text += textContent(output.content);
    else if (output?.type === "output_text" && typeof output.text === "string") {
      text += output.text;
    }
  }
  return text;
}

function extractDelta(protocol: ModelProtocol, payload: unknown): string {
  switch (protocol) {
    case "openai-chat-completions":
      return extractOpenAIChatDelta(payload);
    case "anthropic-messages":
      return extractAnthropicDelta(payload);
    case "openai-responses":
      return extractOpenAIResponsesDelta(payload);
  }
}

function extractFullText(protocol: ModelProtocol, payload: unknown): string {
  switch (protocol) {
    case "openai-chat-completions":
      return extractOpenAIChatText(payload);
    case "anthropic-messages":
      return extractAnthropicText(payload);
    case "openai-responses":
      return extractOpenAIResponsesText(payload);
  }
}

function providerError(payload: unknown): JsonRecord | undefined {
  const root = asRecord(payload);
  const direct = asRecord(root?.error);
  if (direct) return direct;
  if (root?.type === "error") return root;
  const response = asRecord(root?.response);
  return asRecord(response?.error);
}

function redact(value: string, secret: string): string {
  return secret ? value.split(secret).join("[redacted]") : value;
}

function providerErrorMessage(payload: unknown, apiKey: string): string {
  const error = providerError(payload);
  const raw = error?.message ?? payload;
  const message = typeof raw === "string" ? raw : "模型服务返回错误";
  return redact(message.trim().slice(0, 300) || "模型服务返回错误", apiKey);
}

function providerStreamError(payload: unknown, apiKey: string): ModelAdapterError {
  const error = providerError(payload);
  const type = typeof error?.type === "string" ? error.type : "";
  const status = typeof error?.status === "number" ? error.status : undefined;
  if (
    type === "authentication_error" ||
    type === "permission_error" ||
    status === 401 ||
    status === 403
  ) {
    return new ModelAdapterError("model-unauthorized", providerErrorMessage(payload, apiKey));
  }
  if (type === "rate_limit_error" || status === 429) {
    return new ModelAdapterError("model-rate-limited", providerErrorMessage(payload, apiKey), true);
  }
  if (type === "invalid_request_error" || status === 400 || status === 422) {
    return new ModelAdapterError("model-invalid-request", providerErrorMessage(payload, apiKey));
  }
  return new ModelAdapterError("model-stream-error", providerErrorMessage(payload, apiKey), true);
}

function httpError(status: number, message: string): ModelAdapterError {
  switch (status) {
    case 401:
      return new ModelAdapterError(
        "model-unauthorized",
        message || "模型服务鉴权失败，请检查 API Key。",
      );
    case 402:
      return new ModelAdapterError(
        "model-payment-required",
        message || "模型服务余额或配额不足。",
      );
    case 403:
      return new ModelAdapterError(
        "model-forbidden",
        message || "模型服务拒绝访问，请检查 API Key 权限。",
      );
    case 404:
      return new ModelAdapterError(
        "model-not-found",
        message || "模型服务或模型不存在。",
      );
    case 408:
    case 504:
      return new ModelAdapterError(
        "model-timeout",
        message || "模型服务请求超时。",
        true,
      );
    case 429:
      return new ModelAdapterError(
        "model-rate-limited",
        message || "模型请求过于频繁，请稍后重试。",
        true,
      );
    default:
      if (status >= 500) {
        return new ModelAdapterError("model-provider-error", message || "模型服务暂时不可用。", true);
      }
      if (status >= 400 && status < 500) {
        return new ModelAdapterError("model-invalid-request", message || "模型服务拒绝了请求。");
      }
      return new ModelAdapterError("model-http-error", message || `模型服务返回 HTTP ${status}。`);
  }
}

export function modelEndpoint(protocol: ModelProtocol, baseUrl: string): string {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new ModelAdapterError("model-invalid-config", "模型 Base URL 无效。");
  }
  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.username ||
    url.password
  ) {
    throw new ModelAdapterError("model-invalid-config", "模型 Base URL 必须是 HTTP(S) 且不能包含凭据。");
  }
  url.hash = "";
  let pathname = url.pathname.replace(/\/+$/u, "");
  switch (protocol) {
    case "openai-chat-completions":
      if (!pathname.endsWith("/chat/completions")) pathname += "/chat/completions";
      break;
    case "openai-responses":
      if (!pathname.endsWith("/responses")) pathname += "/responses";
      break;
    case "anthropic-messages":
      if (!pathname.endsWith("/messages")) {
        pathname += pathname.endsWith("/v1") ? "/messages" : "/v1/messages";
      }
      break;
    default:
      throw new ModelAdapterError("model-unsupported-protocol", "不支持的模型协议。");
  }
  url.pathname = pathname;
  return url.href;
}

export function buildModelHeaders(
  protocol: ModelProtocol,
  apiKey: string,
  customHeaders: Record<string, string> = {},
): Record<string, string> {
  if (!apiKey || /[\r\n]/.test(apiKey)) {
    throw new ModelAdapterError("model-invalid-config", "模型 API Key 无效。");
  }
  const headers = new Headers({ Accept: "text/event-stream" });
  if (protocol === "anthropic-messages") {
    headers.set("x-api-key", apiKey);
    headers.set("anthropic-version", "2023-06-01");
  }
  headers.set("authorization", `Bearer ${apiKey}`);
  try {
    for (const [name, value] of Object.entries(customHeaders)) {
      if (typeof value !== "string" || /[\r\n]/.test(value)) throw new Error("invalid header");
      headers.set(name, value);
    }
  } catch {
    throw new ModelAdapterError("model-invalid-config", "模型请求头配置无效。");
  }
  if (protocol === "anthropic-messages" && !headers.has("x-api-key")) {
    headers.set("x-api-key", apiKey);
  }
  if (!headers.has("authorization")) headers.set("authorization", `Bearer ${apiKey}`);
  const result: Record<string, string> = {};
  headers.forEach((value, name) => {
    result[name] = value;
  });
  return result;
}

export function buildModelRequestBody(
  protocol: ModelProtocol,
  config: Pick<ResolvedModelConfig, "modelId" | "maxOutputTokens">,
  messages: readonly ModelMessage[],
): Record<string, unknown> {
  const maxOutputTokens = config.maxOutputTokens;
  if (
    maxOutputTokens !== undefined &&
    (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens <= 0)
  ) {
    throw new ModelAdapterError("model-invalid-config", "模型输出上限无效。");
  }
  switch (protocol) {
    case "openai-chat-completions":
      return {
        model: config.modelId,
        messages: messages.map(({ role, content }) => ({ role, content })),
        stream: true,
        ...(maxOutputTokens ? { max_tokens: maxOutputTokens } : {}),
      };
    case "openai-responses":
      return {
        model: config.modelId,
        input: messages.map(({ role, content }) => ({ role, content })),
        stream: true,
        store: false,
        ...(maxOutputTokens ? { max_output_tokens: maxOutputTokens } : {}),
      };
    case "anthropic-messages": {
      const system = messages
        .filter((message) => message.role === "system")
        .map((message) => message.content)
        .join("\n\n");
      return {
        model: config.modelId,
        messages: messages
          .filter((message) => message.role !== "system")
          .map(({ role, content }) => ({ role, content })),
        stream: true,
        max_tokens: maxOutputTokens ?? 1024,
        ...(system ? { system } : {}),
      };
    }
    default:
      throw new ModelAdapterError("model-unsupported-protocol", "不支持的模型协议。");
  }
}

function isDeepSeekOfficialEndpoint(baseUrl: string): boolean {
  try {
    return new URL(baseUrl).hostname.toLowerCase() === "api.deepseek.com";
  } catch {
    return false;
  }
}

export function buildCompleteRequestBody(
  protocol: ModelProtocol,
  config: Pick<ResolvedModelConfig, "modelId" | "maxOutputTokens" | "baseUrl">,
  messages: readonly ModelMessage[],
  options: ModelCompleteOptions = {},
): Record<string, unknown> {
  const tools = options.tools ?? [];
  const body: Record<string, unknown> = {
    ...buildModelRequestBody(
      protocol,
      { ...config, maxOutputTokens: options.maxTokens ?? 512 },
      messages,
    ),
    stream: false,
  };
  if (tools.length > 0) {
    if (protocol === "openai-chat-completions") {
      body.tools = tools.map((tool) => ({
        type: "function",
        function: { name: tool.name, description: tool.description, parameters: tool.parameters },
      }));
      body.tool_choice = options.toolChoice ?? "auto";
    } else if (protocol === "openai-responses") {
      body.tools = tools.map((tool) => ({
        type: "function",
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      }));
      body.tool_choice = options.toolChoice ?? "auto";
    } else {
      body.tools = tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        input_schema: tool.parameters,
      }));
      body.tool_choice = { type: options.toolChoice === "none" ? "none" : "auto" };
    }
    if (options.disableThinking !== false && isDeepSeekOfficialEndpoint(config.baseUrl)) {
      if (protocol === "openai-responses") body.reasoning = { effort: "none" };
      else body.thinking = { type: "disabled" };
    }
  }
  return body;
}

function toolArgumentsText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value !== null && typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "{}";
    }
  }
  return "{}";
}

export function extractToolCalls(protocol: ModelProtocol, payload: unknown): ModelToolCall[] {
  const root = asRecord(payload);
  if (!root) return [];
  if (protocol === "openai-chat-completions") {
    const choices = Array.isArray(root.choices) ? root.choices : [];
    const first = asRecord(choices[0]);
    const message = asRecord(first?.message) ?? asRecord(first?.delta);
    if (!Array.isArray(message?.tool_calls)) return [];
    const calls: ModelToolCall[] = [];
    for (const [index, item] of message.tool_calls.entries()) {
      const record = asRecord(item);
      const fn = asRecord(record?.function);
      if (!fn || typeof fn.name !== "string" || !fn.name) continue;
      calls.push({
        id: typeof record?.id === "string" && record.id ? record.id : `call_${index + 1}`,
        name: fn.name,
        arguments: toolArgumentsText(fn.arguments),
      });
    }
    return calls;
  }
  if (protocol === "anthropic-messages") {
    if (!Array.isArray(root.content)) return [];
    const calls: ModelToolCall[] = [];
    for (const [index, item] of root.content.entries()) {
      const block = asRecord(item);
      if (block?.type !== "tool_use" || typeof block.name !== "string" || !block.name) continue;
      calls.push({
        id: typeof block.id === "string" && block.id ? block.id : `toolu_${index + 1}`,
        name: block.name,
        arguments: toolArgumentsText(block.input),
      });
    }
    return calls;
  }
  if (!Array.isArray(root.output)) return [];
  const calls: ModelToolCall[] = [];
  for (const [index, item] of root.output.entries()) {
    const output = asRecord(item);
    if (output?.type !== "function_call" || typeof output.name !== "string" || !output.name) continue;
    const id =
      typeof output.call_id === "string" && output.call_id
        ? output.call_id
        : typeof output.id === "string" && output.id
          ? output.id
          : `fc_${index + 1}`;
    calls.push({ id, name: output.name, arguments: toolArgumentsText(output.arguments) });
  }
  return calls;
}

function validateMessages(messages: readonly ModelMessage[]): void {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new ModelAdapterError("model-invalid-request", "模型消息不能为空。");
  }
  for (const message of messages) {
    if (
      !message ||
      (message.role !== "system" && message.role !== "user" && message.role !== "assistant") ||
      typeof message.content !== "string"
    ) {
      throw new ModelAdapterError("model-invalid-request", "模型消息格式无效。");
    }
  }
}

function parsePayload(data: string): unknown {
  const trimmed = data.trim();
  if (!trimmed || trimmed === "[DONE]") return undefined;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    throw new ModelAdapterError("model-stream-error", "模型服务返回了无效的流式数据。");
  }
}

function eventTexts(
  events: readonly SseEvent[],
  protocol: ModelProtocol,
  apiKey: string,
): string[] {
  const texts: string[] = [];
  for (const event of events) {
    const payload = parsePayload(event.data);
    if (payload === undefined) continue;
    if (providerError(payload)) throw providerStreamError(payload, apiKey);
    const text = extractDelta(protocol, payload);
    if (text) texts.push(text);
  }
  return texts;
}

async function readErrorText(response: Response): Promise<string> {
  try {
    const text = await response.text();
    return text.slice(0, 8_192);
  } catch {
    return "";
  }
}

function responseErrorMessage(body: string, apiKey: string): string {
  if (!body) return "";
  try {
    return providerErrorMessage(JSON.parse(body) as unknown, apiKey);
  } catch {
    return "";
  }
}

function isAbortError(error: unknown): boolean {
  const name = asRecord(error)?.name;
  return name === "AbortError" || name === "TimeoutError";
}

function isTimeoutError(error: unknown): boolean {
  return asRecord(error)?.name === "TimeoutError";
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    throw new ModelAdapterError("model-aborted", "模型请求已取消。");
  }
}

export async function* streamModel(
  config: ResolvedModelConfig,
  messages: readonly ModelMessage[],
  options: ModelStreamOptions = {},
): AsyncIterable<string> {
  if (!config || typeof config.modelId !== "string" || !config.modelId) {
    throw new ModelAdapterError("model-invalid-config", "模型 ID 缺失。");
  }
  validateMessages(messages);
  const apiKey = typeof config.apiKey === "string" ? config.apiKey.trim() : "";
  const endpoint = modelEndpoint(config.protocol, config.baseUrl);
  const headers = buildModelHeaders(config.protocol, apiKey, config.headers);
  headers["content-type"] = "application/json";
  const body = JSON.stringify(buildModelRequestBody(config.protocol, config, messages));
  const externalSignal = options.signal;
  const controller = new AbortController();
  const onAbort = (): void => controller.abort(externalSignal?.reason);
  if (externalSignal?.aborted) onAbort();
  else externalSignal?.addEventListener("abort", onAbort, { once: true });
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    throwIfAborted(controller.signal);
    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body,
      redirect: "error",
      signal: controller.signal,
    });
    throwIfAborted(controller.signal);
    if (!response.ok) {
      const errorBody = await readErrorText(response);
      throw httpError(response.status, responseErrorMessage(errorBody, apiKey));
    }
    const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
    if (!contentType.includes("text/event-stream")) {
      const responseBody = await response.text();
      throwIfAborted(controller.signal);
      let payload: unknown;
      try {
        payload = JSON.parse(responseBody) as unknown;
      } catch {
        throw new ModelAdapterError("model-stream-error", "模型服务返回了无效响应。");
      }
      if (providerError(payload)) throw providerStreamError(payload, apiKey);
      const text = extractFullText(config.protocol, payload);
      if (text) yield text;
      return;
    }
    if (!response.body) {
      throw new ModelAdapterError("model-empty-response", "模型服务未返回响应流。");
    }
    reader = response.body.getReader();
    const decoder = new TextDecoder();
    const sse = new SseDecoder();
    while (true) {
      throwIfAborted(controller.signal);
      const { done, value } = await reader.read();
      throwIfAborted(controller.signal);
      if (done) break;
      const events = sse.push(decoder.decode(value, { stream: true }));
      for (const text of eventTexts(events, config.protocol, apiKey)) {
        if (text) yield text;
      }
    }
    const tail = decoder.decode();
    const events = [...sse.push(tail), ...sse.flush()];
    for (const text of eventTexts(events, config.protocol, apiKey)) {
      if (text) yield text;
    }
  } catch (error) {
    if (externalSignal?.aborted) {
      if (
        externalSignal.reason instanceof DOMException &&
        externalSignal.reason.name === "TimeoutError"
      ) {
        throw new ModelAdapterError("model-timeout", "模型请求超时。", true);
      }
      throw new ModelAdapterError("model-aborted", "模型请求已取消。");
    }
    if (controller.signal.aborted || isAbortError(error)) {
      if (isTimeoutError(error)) {
        throw new ModelAdapterError("model-timeout", "模型请求超时。", true);
      }
      throw new ModelAdapterError("model-aborted", "模型请求已取消。");
    }
    if (error instanceof ModelAdapterError) throw error;
    throw new ModelAdapterError("model-network-error", "无法连接模型服务，请检查网络。", true);
  } finally {
    externalSignal?.removeEventListener("abort", onAbort);
    try {
      await reader?.cancel();
    } catch {
      // The stream may already be closed by the provider.
    }
    try {
      reader?.releaseLock();
    } catch {
      // The reader may already be released.
    }
    controller.abort();
  }
}

export async function completeModel(
  config: ResolvedModelConfig,
  messages: readonly ModelMessage[],
  options: ModelCompleteOptions = {},
): Promise<ModelCompleteResult> {
  if (!config || typeof config.modelId !== "string" || !config.modelId) {
    throw new ModelAdapterError("model-invalid-config", "模型 ID 缺失。");
  }
  validateMessages(messages);
  const apiKey = typeof config.apiKey === "string" ? config.apiKey.trim() : "";
  const endpoint = modelEndpoint(config.protocol, config.baseUrl);
  const headers = buildModelHeaders(config.protocol, apiKey, config.headers);
  headers.accept = "application/json";
  headers["content-type"] = "application/json";
  const body = JSON.stringify(buildCompleteRequestBody(config.protocol, config, messages, options));
  const externalSignal = options.signal;
  const controller = new AbortController();
  const onAbort = (): void => controller.abort(externalSignal?.reason);
  if (externalSignal?.aborted) onAbort();
  else externalSignal?.addEventListener("abort", onAbort, { once: true });
  try {
    throwIfAborted(controller.signal);
    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body,
      redirect: "error",
      signal: controller.signal,
    });
    throwIfAborted(controller.signal);
    if (!response.ok) {
      const errorBody = await readErrorText(response);
      throw httpError(response.status, responseErrorMessage(errorBody, apiKey));
    }
    let payload: unknown;
    try {
      payload = (await response.json()) as unknown;
    } catch {
      throw new ModelAdapterError("model-invalid-response", "模型服务返回了无效 JSON 响应。");
    }
    if (providerError(payload)) throw providerStreamError(payload, apiKey);
    return {
      text: extractFullText(config.protocol, payload),
      toolCalls: extractToolCalls(config.protocol, payload),
    };
  } catch (error) {
    if (externalSignal?.aborted) {
      if (
        externalSignal.reason instanceof DOMException &&
        externalSignal.reason.name === "TimeoutError"
      ) {
        throw new ModelAdapterError("model-timeout", "模型决策请求超时。", true);
      }
      throw new ModelAdapterError("model-aborted", "模型请求已取消。");
    }
    if (controller.signal.aborted || isAbortError(error)) {
      if (isTimeoutError(error)) {
        throw new ModelAdapterError("model-timeout", "模型决策请求超时。", true);
      }
      throw new ModelAdapterError("model-aborted", "模型请求已取消。");
    }
    if (error instanceof ModelAdapterError) throw error;
    throw new ModelAdapterError("model-network-error", "无法连接模型服务，请检查网络。", true);
  } finally {
    externalSignal?.removeEventListener("abort", onAbort);
    controller.abort();
  }
}

export async function testModelConnectivity(
  config: ResolvedModelConfig,
): Promise<ModelTestResult> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException("Model connectivity test timed out", "TimeoutError"));
  }, 30_000);
  try {
    let receivedText = false;
    const testConfig: ResolvedModelConfig = {
      ...config,
      maxOutputTokens: Math.min(config.maxOutputTokens ?? 16, 16),
    };
    for await (const text of streamModel(testConfig, [{ role: "user", content: "Reply with OK." }], {
      signal: controller.signal,
    })) {
      if (text.trim()) {
        receivedText = true;
        break;
      }
    }
    return receivedText
      ? { success: true }
      : { success: false, message: "模型未返回文本，请检查模型配置。" };
  } catch (error) {
    if (timedOut) return { success: false, message: "连接测试超时（30 秒）。" };
    return {
      success: false,
      message: error instanceof Error ? error.message : "模型连接测试失败。",
    };
  } finally {
    clearTimeout(timer);
  }
}
