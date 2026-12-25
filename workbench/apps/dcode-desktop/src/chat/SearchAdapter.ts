import { isIP } from "node:net";
import type {
  ChatError,
  ChatSource,
  SearchServiceId,
  SearchTestResult,
} from "./types";

export interface SearchWebInput {
  service: SearchServiceId;
  apiKey: string;
  query: string;
  signal?: AbortSignal;
}

export interface SearchConnectionInput {
  service: SearchServiceId;
  apiKey: string;
}

export class SearchAdapterError extends Error implements ChatError {
  readonly code: string;
  readonly retryable: boolean;
  readonly phase = "search" as const;

  constructor(code: string, message: string, retryable = false) {
    super(message);
    this.name = "SearchAdapterError";
    this.code = code;
    this.retryable = retryable;
  }
}

export const SEARCH_ENDPOINTS: Readonly<Record<SearchServiceId, string>> = Object.freeze({
  deepseek: "https://api.deepseek.com/v1/tools/search",
  zhipu: "https://open.bigmodel.cn/api/paas/v4/web_search",
});

export const SEARCH_RESULT_LIMIT = 5;
export const SEARCH_TIMEOUT_MS = 12_000;
export const SEARCH_SNIPPET_LIMIT = 600;
export const SEARCH_EVIDENCE_LIMIT = 1_200;

const MAX_URL_LENGTH = 4_096;
const MAX_QUERY_LENGTH: Record<SearchServiceId, number> = {
  deepseek: 1_024,
  zhipu: 70,
};

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : undefined;
}

function isPublicIpv4(hostname: string): boolean {
  const parts = hostname.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
  if (a === 192 && b === 168) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

function isPublicIpv6(hostname: string): boolean {
  const address = hostname.toLowerCase();
  // IPv4-mapped/embedded addresses are not public IPv6 destinations.
  if (address.includes(".")) return false;
  const first = Number.parseInt(address.split(":")[0] || "0", 16);
  // Globally routable unicast is 2000::/3. Exclude documentation, benchmarking,
  // ORCHID, Teredo and other special-purpose prefixes inside that range.
  if (first < 0x2000 || first > 0x3fff || first === 0x3fff) return false;
  if (first === 0x2001) {
    const second = Number.parseInt(address.split(":")[1] || "0", 16);
    if (second === 0x0000 || second === 0x0db8 || second === 0x0002 || second === 0x0010) {
      return false;
    }
  }
  if (first === 0x2002) return false;
  return true;
}

export function isPrivateOrSpecialIp(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/gu, "").toLowerCase();
  const version = isIP(host);
  if (version === 4) return !isPublicIpv4(host);
  if (version === 6) return !isPublicIpv6(host);
  return false;
}

/** Validate and canonicalize an untrusted search result URL without fetching it. */
export function normalizeSearchUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const raw = value.trim();
  // oxlint-disable-next-line no-control-regex -- URL 控制字符必须拒绝，不能由 WHATWG URL 静默剥离。
  if (!raw || raw.length > MAX_URL_LENGTH || /[\s\u0000-\u001f\u007f]/u.test(raw)) {
    return undefined;
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return undefined;
  }
  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.username ||
    url.password
  ) {
    return undefined;
  }
  let hostname = url.hostname.toLowerCase();
  if (hostname.endsWith(".")) hostname = hostname.slice(0, -1);
  if (!hostname || hostname.includes("%")) return undefined;
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".home.arpa") ||
    hostname.endsWith(".lan")
  ) {
    return undefined;
  }
  const version = isIP(hostname.replace(/^\[|\]$/gu, ""));
  if (version !== 0) {
    if (isPrivateOrSpecialIp(hostname)) return undefined;
  } else {
    if (!hostname.includes(".")) return undefined;
    const labels = hostname.split(".");
    if (
      labels.some(
        (label) =>
          !label ||
          label.length > 63 ||
          !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/u.test(label),
      )
    ) {
      return undefined;
    }
    const suffix = labels.slice(-2).join(".");
    const topLevel = labels.at(-1);
    if (
      ["local.test", "local.invalid", "example.test", "example.invalid"].includes(suffix) ||
      topLevel === "test" ||
      topLevel === "invalid" ||
      topLevel === "example"
    ) {
      return undefined;
    }
    url.hostname = hostname;
  }
  url.hash = "";
  return url.href;
}

function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/giu, (entity, code: string) => {
    if (code === "amp") return "&";
    if (code === "lt") return "<";
    if (code === "gt") return ">";
    if (code === "quot") return '"';
    if (code === "apos") return "'";
    if (code === "nbsp") return " ";
    const numeric = code.toLowerCase().startsWith("#x")
      ? Number.parseInt(code.slice(2), 16)
      : Number.parseInt(code.slice(1), 10);
    if (!Number.isFinite(numeric) || numeric < 0 || numeric > 0x10ffff) return "";
    try {
      return String.fromCodePoint(numeric);
    } catch {
      return "";
    }
  });
}

export function stripSearchHtml(value: unknown): string {
  if (typeof value !== "string") return "";
  const withoutActiveContent = value
    .replace(/<(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1\s*>/giu, " ")
    .replace(/<br\s*\/?\s*>/giu, " ")
    .replace(/<[^>]*>/gu, " ");
  const decoded = decodeHtmlEntities(withoutActiveContent).replace(/<[^>]*>/gu, " ");
  return decoded.replace(/\s+/gu, " ").trim();
}

function capText(value: string, limit: number): string {
  const characters = Array.from(value);
  if (characters.length <= limit) return value;
  return `${characters.slice(0, Math.max(0, limit - 1)).join("").trimEnd()}…`;
}

function normalizedPublishedAt(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const publishedAt = value.trim();
  if (!publishedAt || publishedAt.length > 64) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/u.test(publishedAt)) {
    const [year, month, day] = publishedAt.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
      ? publishedAt
      : undefined;
  }
  return Number.isFinite(Date.parse(publishedAt)) ? publishedAt : undefined;
}

function resultArray(payload: unknown, service: SearchServiceId): unknown[] {
  if (Array.isArray(payload)) return payload;
  const root = asRecord(payload);
  const data = asRecord(root?.data);
  const candidates =
    service === "deepseek"
      ? [root?.results, data?.results, root?.data]
      : [root?.search_result, data?.search_result, root?.data];
  for (const candidate of candidates) {
    if (Array.isArray(candidate) && candidate.length > 0) return candidate;
  }
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate;
  }
  return [];
}

export function normalizeSearchResults(
  service: SearchServiceId,
  payload: unknown,
  retrievedAt = new Date().toISOString(),
): ChatSource[] {
  const sources: ChatSource[] = [];
  const seen = new Set<string>();
  for (const item of resultArray(payload, service)) {
    const result = asRecord(item);
    if (!result) continue;
    const url = normalizeSearchUrl(result.url ?? result.link);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const domain = new URL(url).hostname.replace(/^\[|\]$/gu, "");
    const title = capText(
      stripSearchHtml(result.title ?? result.name) || domain,
      200,
    );
    const rawSnippet =
      service === "deepseek"
        ? result.snippet ?? result.summary ?? result.description ?? result.content
        : result.content ?? result.snippet ?? result.summary ?? result.description;
    const snippet = capText(stripSearchHtml(rawSnippet), SEARCH_SNIPPET_LIMIT);
    const summary = service === "deepseek" ? stripSearchHtml(result.summary) : "";
    const evidence = summary ? capText(summary, SEARCH_EVIDENCE_LIMIT) : "";
    const publishedAt = normalizedPublishedAt(
      result.published_at ?? result.publish_date ?? result.publishedAt ?? result.date,
    );
    sources.push({
      id: `S${sources.length + 1}`,
      url,
      title,
      domain,
      snippet,
      ...(evidence ? { evidence } : {}),
      ...(publishedAt ? { publishedAt } : {}),
      retrievedAt,
    });
    if (sources.length >= SEARCH_RESULT_LIMIT) break;
  }
  return sources;
}

function minimalQuery(query: string, service: SearchServiceId): string {
  if (typeof query !== "string" || !query.trim()) {
    throw new SearchAdapterError("search-invalid-request", "检索词不能为空。");
  }
  const characters = Array.from(query.trim());
  return characters.slice(0, MAX_QUERY_LENGTH[service]).join("");
}

function requestBody(service: SearchServiceId, query: string): Record<string, unknown> {
  if (service === "deepseek") {
    return { query, count: SEARCH_RESULT_LIMIT, need_content: false };
  }
  if (service === "zhipu") {
    return {
      search_query: query,
      search_engine: "search_std",
      search_intent: false,
      count: SEARCH_RESULT_LIMIT,
      content_size: "medium",
    };
  }
  throw new SearchAdapterError("search-invalid-request", "不支持的搜索服务。");
}

function redact(value: string, apiKey: string): string {
  return apiKey ? value.split(apiKey).join("[redacted]") : value;
}

function responseError(payload: unknown, apiKey: string): SearchAdapterError {
  const root = asRecord(payload);
  const error = asRecord(root?.error) ?? (root?.error ? root : undefined);
  const rawCode = error?.code;
  const numericCode = typeof rawCode === "string" ? Number(rawCode) : rawCode;
  const status = typeof error?.status === "number" ? error.status : undefined;
  const rawMessage = error?.message;
  const message =
    typeof rawMessage === "string"
      ? redact(rawMessage.trim().slice(0, 300), apiKey)
      : "";
  if (status === 401 || numericCode === 401 || status === 403 || numericCode === 403) {
    return new SearchAdapterError(
      status === 403 || numericCode === 403 ? "search-forbidden" : "search-unauthorized",
      message || "搜索服务鉴权失败，请检查 API Key。",
    );
  }
  if (status === 402 || numericCode === 402) {
    return new SearchAdapterError("search-payment-required", message || "搜索服务余额或配额不足。");
  }
  if (status === 429 || numericCode === 429 || numericCode === 1701) {
    return new SearchAdapterError("search-rate-limited", message || "搜索请求过于频繁，请稍后重试。", true);
  }
  if (numericCode === 1703) {
    return new SearchAdapterError("search-no-results", message || "没有找到能确认这条信息的来源。");
  }
  return new SearchAdapterError("search-provider-error", message || "搜索服务返回错误。", true);
}

function httpError(status: number, message = ""): SearchAdapterError {
  switch (status) {
    case 401:
      return new SearchAdapterError("search-unauthorized", message || "搜索服务鉴权失败，请检查 API Key。");
    case 402:
      return new SearchAdapterError("search-payment-required", message || "搜索服务余额或配额不足。");
    case 403:
      return new SearchAdapterError("search-forbidden", message || "搜索服务无权访问，请检查 API Key 权限。");
    case 429:
      return new SearchAdapterError("search-rate-limited", message || "搜索请求过于频繁，请稍后重试。", true);
    case 408:
    case 504:
      return new SearchAdapterError("search-timeout", message || "搜索服务请求超时。", true);
    default:
      if (status >= 500) {
        return new SearchAdapterError("search-provider-error", message || "搜索服务暂时不可用。", true);
      }
      if (status >= 400 && status < 500) {
        return new SearchAdapterError("search-request-error", message || "搜索服务拒绝了请求。");
      }
      return new SearchAdapterError("search-http-error", message || `搜索服务返回 HTTP ${status}。`);
  }
}

async function readResponseError(response: Response, apiKey: string): Promise<string> {
  try {
    const body = await response.text();
    const payload = JSON.parse(body.slice(0, 8_192)) as unknown;
    const error = responseError(payload, apiKey);
    return error.message;
  } catch {
    return "";
  }
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw new SearchAdapterError("search-aborted", "搜索已取消。");
}

function errorName(error: unknown): unknown {
  return asRecord(error)?.name;
}

export async function searchWeb({
  service,
  apiKey,
  query,
  signal,
}: SearchWebInput): Promise<ChatSource[]> {
  if (service !== "deepseek" && service !== "zhipu") {
    throw new SearchAdapterError("search-invalid-request", "不支持的搜索服务。");
  }
  if (typeof apiKey !== "string" || !apiKey.trim() || /[\r\n]/.test(apiKey)) {
    throw new SearchAdapterError("search-invalid-config", "搜索 API Key 无效。");
  }
  const secret = apiKey.trim();
  const minimal = minimalQuery(query, service);
  const controller = new AbortController();
  let timedOut = false;
  const onAbort = (): void => controller.abort(signal?.reason);
  if (signal?.aborted) onAbort();
  else signal?.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException("Search request timed out", "TimeoutError"));
  }, SEARCH_TIMEOUT_MS);
  try {
    throwIfAborted(controller.signal);
    const response = await fetch(SEARCH_ENDPOINTS[service], {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody(service, minimal)),
      redirect: "error",
      signal: controller.signal,
    });
    throwIfAborted(controller.signal);
    if (!response.ok) {
      const message = await readResponseError(response, secret);
      throw httpError(response.status, message);
    }
    let payload: unknown;
    try {
      payload = (await response.json()) as unknown;
    } catch {
      throw new SearchAdapterError("search-invalid-response", "搜索服务返回了无效响应。");
    }
    throwIfAborted(controller.signal);
    if (asRecord(payload)?.error) throw responseError(payload, secret);
    const retrievedAt = new Date().toISOString();
    const sources = normalizeSearchResults(service, payload, retrievedAt);
    if (sources.length === 0) {
      throw new SearchAdapterError("search-no-results", "没有找到能确认这条信息的来源。");
    }
    return sources;
  } catch (error) {
    if (signal?.aborted) {
      const reason = signal.reason;
      if (reason instanceof DOMException && reason.name === "TimeoutError") {
        throw new SearchAdapterError("search-timeout", "搜索服务请求超时（12 秒）。", true);
      }
      throw new SearchAdapterError("search-aborted", "搜索已取消。");
    }
    if (timedOut || controller.signal.aborted || errorName(error) === "TimeoutError") {
      throw new SearchAdapterError("search-timeout", "搜索服务请求超时（12 秒）。", true);
    }
    if (errorName(error) === "AbortError") {
      throw new SearchAdapterError("search-aborted", "搜索已取消。");
    }
    if (error instanceof SearchAdapterError) throw error;
    throw new SearchAdapterError("search-network-error", "无法连接搜索服务，请检查网络。", true);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
    controller.abort();
  }
}

export async function testSearchConnection({
  service,
  apiKey,
}: SearchConnectionInput): Promise<SearchTestResult> {
  const startedAt = Date.now();
  try {
    const sources = await searchWeb({
      service,
      apiKey,
      query: "dcode connection test",
    });
    return {
      success: true,
      message: `连接成功，返回 ${sources.length} 条结果。`,
      resultCount: sources.length,
      latencyMs: Date.now() - startedAt,
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : "搜索连接测试失败。",
      latencyMs: Date.now() - startedAt,
    };
  }
}
