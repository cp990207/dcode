// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SEARCH_ENDPOINTS,
  normalizeSearchResults,
  normalizeSearchUrl,
  searchWeb,
  stripSearchHtml,
} from "../../../dcode-desktop/src/chat/SearchAdapter";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("search adapter", () => {
  it("normalizes DeepSeek results and caps them at five", () => {
    const results = Array.from({ length: 8 }, (_, index) => ({
      title: `Result ${index}`,
      url: `https://example.com/${index}`,
      snippet: `<b>Snippet ${index}</b>`,
      date: "2026-12-24T00:00:00Z",
    }));
    const sources = normalizeSearchResults("deepseek", { results }, "2026-12-24T06:32:00.000Z");
    expect(sources).toHaveLength(5);
    expect(sources[0]).toMatchObject({
      id: "S1",
      title: "Result 0",
      snippet: "Snippet 0",
      publishedAt: "2026-12-24T00:00:00Z",
      retrievedAt: "2026-12-24T06:32:00.000Z",
    });
  });

  it("keeps display snippets short while exposing DeepSeek summary as model evidence", () => {
    const sources = normalizeSearchResults("deepseek", {
      results: [
        {
          title: "Release",
          url: "https://example.com/release",
          snippet: "Short card summary",
          summary: "<p>Longer model-readable evidence with dates and caveats.</p>",
        },
      ],
    });
    expect(sources[0].snippet).toBe("Short card summary");
    expect(sources[0].evidence).toBe("Longer model-readable evidence with dates and caveats.");
  });

  it("maps Zhipu fields and deduplicates repeated URLs", () => {
    const sources = normalizeSearchResults("zhipu", {
      search_result: [
        { title: "A", link: "https://example.com/a", content: "first", publish_date: "2026-12-24" },
        { title: "duplicate", link: "https://example.com/a#other", content: "second" },
        { title: "B", link: "https://example.com/b", content: "second" },
      ],
    });
    expect(sources.map((source) => source.id)).toEqual(["S1", "S2"]);
    expect(sources[0].publishedAt).toBe("2026-12-24");
  });

  it("rejects unsafe URLs and strips active markup", () => {
    expect(normalizeSearchUrl("https://example.com/a?x=1")).toBe("https://example.com/a?x=1");
    for (const value of ["http://localhost/", "http://127.0.0.1/", "http://192.168.1.1/", "file:///tmp/a", "https://u:p@example.com/"]) {
      expect(normalizeSearchUrl(value), value).toBeUndefined();
    }
    expect(stripSearchHtml("<script>alert(1)</script><b>ok</b>")).toBe("ok");
  });

  it("sends a minimal fixed-endpoint DeepSeek request without the original question", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ results: [
      { title: "A", url: "https://example.com/a", snippet: "a" },
    ] }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const sources = await searchWeb({ service: "deepseek", apiKey: "secret", query: "latest news" });
    expect(sources).toHaveLength(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(SEARCH_ENDPOINTS.deepseek);
    expect(init).toMatchObject({ redirect: "error", method: "POST" });
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer secret");
    expect(JSON.parse(init.body as string)).toEqual({ query: "latest news", count: 5, need_content: false });
  });

  it("truncates Zhipu queries to 70 characters and uses its fixed request shape", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ search_result: [
      { title: "A", link: "https://example.com/a", content: "a" },
    ] }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    await searchWeb({ service: "zhipu", apiKey: "secret", query: "查".repeat(100) });
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect([...body.search_query]).toHaveLength(70);
    expect(body).toMatchObject({ search_engine: "search_std", search_intent: false, count: 5, content_size: "medium" });
  });

  it("maps 401 and 429 without leaking the key", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: { message: "bad secret" } }), { status: 401 })));
    await expect(searchWeb({ service: "deepseek", apiKey: "secret", query: "q" })).rejects.toMatchObject({ code: "search-unauthorized" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 429 })));
    await expect(searchWeb({ service: "deepseek", apiKey: "secret", query: "q" })).rejects.toMatchObject({ code: "search-rate-limited", retryable: true });
  });

  it("does not issue a request when already aborted", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    controller.abort();
    await expect(searchWeb({ service: "deepseek", apiKey: "secret", query: "q", signal: controller.signal })).rejects.toMatchObject({ code: "search-aborted" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
