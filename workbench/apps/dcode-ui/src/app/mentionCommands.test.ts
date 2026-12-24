import { describe, expect, it } from "vitest";
import { detectMentionTrigger, insertMention, mentionedFilePaths } from "./mentionCommands";

describe("composer file mentions", () => {
  it("detects a live @ token at a word boundary", () => {
    expect(detectMentionTrigger("请看 @src/app 文件", 11)).toEqual({
      start: 3,
      end: 11,
      query: "src/app",
    });
    expect(detectMentionTrigger("mail me@example.com", 8)).toBeNull();
  });

  it("inserts a relative path and preserves surrounding draft text", () => {
    expect(insertMention("请看 @src 文件", { start: 3, end: 7 }, "@src/app.tsx")).toEqual({
      draft: "请看 @src/app.tsx 文件",
      caret: 15,
    });
  });

  it("extracts only file-looking references for existence checks", () => {
    expect(mentionedFilePaths("查看 @src/app.tsx 和 @README.md，联系 a@b.com")).toEqual([
      "src/app.tsx",
      "README.md",
    ]);
    expect(mentionedFilePaths("@agent 请处理")).toEqual([]);
  });
});
