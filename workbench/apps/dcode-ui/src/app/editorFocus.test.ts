// @vitest-environment jsdom

import { describe, expect, it, vi } from "vitest";
import { restoreEditorFocus } from "./editorFocus";

describe("restoreEditorFocus", () => {
  it("restores focus and selection before invoking an edit command", () => {
    const textarea = document.createElement("textarea");
    textarea.value = "hello world";
    document.body.append(textarea);
    const invoke = vi.fn(() => {
      expect(document.activeElement).toBe(textarea);
      expect(textarea.selectionStart).toBe(2);
      expect(textarea.selectionEnd).toBe(5);
    });

    restoreEditorFocus({ element: textarea, start: 2, end: 5 }, invoke);

    expect(invoke).toHaveBeenCalledOnce();
    textarea.remove();
  });

  it("still invokes the command when the original editor is gone", () => {
    const textarea = document.createElement("textarea");
    const invoke = vi.fn();
    restoreEditorFocus({ element: textarea, start: 0, end: 0 }, invoke);
    expect(invoke).toHaveBeenCalledOnce();
  });
});
