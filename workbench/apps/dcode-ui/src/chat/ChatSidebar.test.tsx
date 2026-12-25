// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatSidebar, type ChatSidebarProps } from "./ChatSidebar";

let container: HTMLDivElement;
let root: Root;

function props(): ChatSidebarProps {
  return {
    conversations: [],
    archivedConversations: [],
    loading: false,
    archivedLoading: false,
    runningChatIds: [],
    sidebarWidth: 240,
    onSidebarWidthChange: vi.fn(),
    onNew: vi.fn(),
    onOpen: vi.fn(),
    onSearch: vi.fn(),
    onUpdate: vi.fn(async () => undefined),
    onDelete: vi.fn(async () => undefined),
    onRestore: vi.fn(async () => undefined),
    onCollapse: vi.fn(),
    onCloseMobile: vi.fn(),
  };
}

beforeEach(() => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("ChatSidebar search alignment contract", () => {
  it("uses the shared search wrapper for active and archived conversation search", async () => {
    await act(async () => root.render(<ChatSidebar {...props()} />));

    expect(
      container.querySelectorAll(
        "label.session-search-wrap.sidebar-search.chat-sidebar-search",
      ),
    ).toHaveLength(1);

    const archiveToggle = container.querySelector<HTMLButtonElement>(
      ".chat-archive-toggle",
    );
    expect(archiveToggle).not.toBeNull();

    await act(async () => archiveToggle!.click());

    const labels = Array.from(
      container.querySelectorAll<HTMLLabelElement>(
        "label.session-search-wrap.sidebar-search.chat-sidebar-search",
      ),
    );

    expect(labels).toHaveLength(2);
    expect(
      labels.map((label) =>
        label.querySelector("input")?.getAttribute("aria-label"),
      ),
    ).toEqual(["搜索对话", "搜索已归档对话"]);
  });
});
