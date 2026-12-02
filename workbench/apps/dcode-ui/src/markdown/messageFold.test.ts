import { describe, expect, it } from "vitest";
import { messageFoldMeta } from "./messageFold";

describe("messageFoldMeta", () => {
  it("keeps short messages intact", () => {
    const text = "hello **world**\n\n- one";
    expect(messageFoldMeta(text)).toEqual({
      long: false,
      chars: text.length,
      lines: 3,
      preview: text,
      hiddenChars: 0,
    });
  });

  it("folds messages over 12,000 characters", () => {
    const text = "x".repeat(12001);
    const meta = messageFoldMeta(text);
    expect(meta.long).toBe(true);
    expect(meta.chars).toBe(12001);
    expect(meta.preview.length).toBeLessThanOrEqual(4000);
    expect(meta.hiddenChars).toBe(12001 - meta.preview.length);
  });

  it("keeps exactly 12,000 characters expanded", () => {
    expect(messageFoldMeta("x".repeat(12000)).long).toBe(false);
  });

  it("folds messages over 200 lines even when short in characters", () => {
    const text = Array.from({ length: 201 }, (_, index) => `line ${index}`).join("\n");
    const meta = messageFoldMeta(text);
    expect(meta.long).toBe(true);
    expect(meta.preview.split("\n").length).toBeLessThanOrEqual(40);
    expect(meta.preview).toContain("line 0");
    expect(meta.preview).not.toContain("line 200");
    expect(meta.hiddenChars).toBeGreaterThan(0);
  });

  it("keeps exactly 200 lines expanded", () => {
    const text = Array.from({ length: 200 }, (_, index) => `line ${index}`).join("\n");
    expect(messageFoldMeta(text).long).toBe(false);
  });

  it("prefers a line boundary when truncating long lines", () => {
    const text = `${"a".repeat(5000)}\n${"b".repeat(5000)}\n${"c".repeat(5000)}`;
    const meta = messageFoldMeta(text);
    expect(meta.long).toBe(true);
    expect(meta.preview.endsWith("a")).toBe(true);
    expect(meta.preview).not.toContain("b");
  });

  it("normalizes CRLF and handles empty text", () => {
    expect(messageFoldMeta("a\r\nb").lines).toBe(2);
    expect(messageFoldMeta("")).toEqual({
      long: false,
      chars: 0,
      lines: 0,
      preview: "",
      hiddenChars: 0,
    });
  });
});
