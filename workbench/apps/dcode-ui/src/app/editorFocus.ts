export interface EditorFocusTarget {
  element: HTMLElement;
  start?: number;
  end?: number;
}

/** Restore the pre-palette editor before native edit IPC targets the page. */
export function restoreEditorFocus(target: EditorFocusTarget | undefined, invoke: () => void): void {
  if (target?.element.isConnected) {
    target.element.focus();
    if (target.element instanceof HTMLInputElement || target.element instanceof HTMLTextAreaElement) {
      if (target.start !== undefined && target.end !== undefined) {
        target.element.setSelectionRange(target.start, target.end);
      }
    }
  }
  invoke();
}
