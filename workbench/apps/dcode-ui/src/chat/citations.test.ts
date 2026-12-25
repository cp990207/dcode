import { describe, expect, it } from "vitest";
import {
  citationNumbers,
  extractCitedIds,
  formatAnswerForCopy,
  normalizeSources,
  normalizeUrlForDedupe,
  splitPartialCitation,
  stripHtml,
  validatePublicHttpUrl,
} from "../../../dcode-desktop/src/chat/citations";

describe("chat source validation", () => {
  it("accepts public HTTP(S) URLs and rejects unsafe destinations", () => {
    expect(validatePublicHttpUrl("https://example.com/a?x=1")?.hostname).toBe("example.com");
    for (const value of [
      "javascript:alert(1)",
      "file:///C:/secret",
      "https://user:pass@example.com/",
      "http://localhost/",
      "http://127.0.0.1/",
      "http://192.168.1.10/",
      "http://169.254.169.254/",
      "http://[::1]/",
      "https://service.internal/",
    ]) {
      expect(validatePublicHttpUrl(value), value).toBeNull();
    }
  });

  it("deduplicates URLs without dropping content-affecting query parameters", () => {
    expect(normalizeUrlForDedupe("https://example.com/a/?b=2&a=1#part")).toBe(
      normalizeUrlForDedupe("https://EXAMPLE.com/a?a=1&b=2"),
    );
    expect(normalizeUrlForDedupe("https://example.com/a?id=1")).not.toBe(
      normalizeUrlForDedupe("https://example.com/a?id=2"),
    );
  });

  it("strips executable markup and normalizes source IDs", () => {
    const sources = normalizeSources([
      { url: "https://example.com/a", title: "<b>A</b>", snippet: "<script>alert(1)</script>Hello &amp; bye" },
      { url: "https://example.com/a#other", title: "duplicate", snippet: "duplicate" },
      { url: "https://example.com/b", title: "B", snippet: "Second" },
    ], "2026-12-24T06:32:00.000Z");
    expect(sources.map((source) => source.id)).toEqual(["S1", "S2"]);
    expect(sources[0].title).toBe("A");
    expect(sources[0].snippet).toBe("Hello & bye");
    expect(stripHtml("<style>x</style>ok")).toBe("ok");
  });
});

describe("chat citations", () => {
  const sources = normalizeSources([
    { url: "https://example.com/a", title: "A", snippet: "a" },
    { url: "https://example.com/b", title: "B", snippet: "b" },
  ], "2026-12-24T06:32:00.000Z");

  it("numbers only valid cited IDs in first-appearance order", () => {
    const markdown = "Answer [[S2]] and [[S1]] and [[S2]] and [[S9]].";
    expect(extractCitedIds(markdown, new Set(["S1", "S2"]))).toEqual(["S2", "S1"]);
    expect([...citationNumbers(markdown, sources).entries()]).toEqual([["S2", 1], ["S1", 2]]);
  });

  it("expands citations and appends matching titles and URLs when copying", () => {
    const copy = formatAnswerForCopy("Answer [[S2]].", sources);
    expect(copy).toContain("Answer [1].");
    expect(copy).toContain("[1] B — https://example.com/b");
    expect(copy).not.toContain("[[S2]]");
  });

  it("buffers a partial streaming marker", () => {
    expect(splitPartialCitation("Answer [[S")).toEqual({ ready: "Answer ", pending: "[[S" });
    expect(splitPartialCitation("Answer [[S2]]")).toEqual({ ready: "Answer [[S2]]", pending: "" });
  });
});
