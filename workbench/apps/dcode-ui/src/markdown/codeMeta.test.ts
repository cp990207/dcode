import { describe, expect, it } from "vitest";
import { codeBlockMeta, normalizeLanguage } from "./codeMeta";

describe("code block metadata", () => {
  it("normalizes common language aliases", () => {
    expect(normalizeLanguage("typescript")).toBe("ts");
    expect(normalizeLanguage("JavaScript")).toBe("js");
    expect(normalizeLanguage("sh")).toBe("bash");
    expect(normalizeLanguage("PY")).toBe("python");
    expect(normalizeLanguage("")).toBe("text");
    expect(normalizeLanguage(undefined)).toBe("text");
    expect(normalizeLanguage("some-unknown-language-name")).toBe("some-unknown-lan");
  });

  it("counts lines and characters", () => {
    const meta = codeBlockMeta("a\nb\nc", "ts");
    expect(meta.lines).toBe(3);
    expect(meta.chars).toBe(5);
    expect(meta.long).toBe(false);
    expect(meta.preview).toBe("a\nb\nc");
    expect(meta.hiddenLines).toBe(0);
  });

  it("collapses code longer than 40 lines", () => {
    const text = Array.from({ length: 41 }, (_, index) => `line ${index}`).join("\n");
    const meta = codeBlockMeta(text, "ts");
    expect(meta.long).toBe(true);
    expect(meta.lines).toBe(41);
    expect(meta.preview.split("\n")).toHaveLength(12);
    expect(meta.preview).not.toContain("line 40");
    expect(meta.hiddenLines).toBe(29);
  });

  it("keeps 40 lines expanded", () => {
    const text = Array.from({ length: 40 }, (_, index) => `line ${index}`).join("\n");
    expect(codeBlockMeta(text).long).toBe(false);
  });

  it("collapses very long single-line code and caps the preview", () => {
    const text = "x".repeat(8001);
    const meta = codeBlockMeta(text);
    expect(meta.long).toBe(true);
    expect(meta.lines).toBe(1);
    expect(meta.preview.length).toBe(2000);
    expect(meta.hiddenLines).toBe(0);
  });

  it("normalizes CRLF and handles empty code", () => {
    expect(codeBlockMeta("a\r\nb").lines).toBe(2);
    expect(codeBlockMeta("")).toMatchObject({ lines: 0, chars: 0, long: false, preview: "" });
  });
});
