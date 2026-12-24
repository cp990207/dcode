import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Sidebar, type SidebarProps } from "./Sidebar";

function render(overrides: Partial<SidebarProps> = {}) {
  const props: SidebarProps = {
    workspaces: [{ path: "D:/projects/caope", label: "caope", builtin: true }],
    activeWorkspacePath: "D:/projects/caope",
    connectionStatus: "connected",
    workspaceBusy: false,
    newSessionBusy: false,
    sessions: [{ sessionId: "session-1", title: "分析项目提交记录", lastActivityAt: 1 }],
    archived: [{ sessionId: "archived-1", title: "已归档会话", updatedAt: 1 }],
    archivedLoading: false,
    showArchived: true,
    sessionQuery: "",
    activeSessionId: "session-1",
    activeRunning: false,
    renameDraft: "",
    onQueryChange: vi.fn(),
    onToggleArchived: vi.fn(),
    onOpenSession: vi.fn(),
    onNewSession: vi.fn(),
    onNewSessionInWorkspace: vi.fn(),
    onArchive: vi.fn(),
    onRestore: vi.fn(),
    onStartRename: vi.fn(),
    onRenameDraftChange: vi.fn(),
    onCommitRename: vi.fn(),
    onCancelRename: vi.fn(),
    onSwitchWorkspace: vi.fn(),
    onAddWorkspace: vi.fn(),
    listDirectory: vi.fn(),
    getSystemInfo: vi.fn(),
    onRemoveWorkspace: vi.fn(),
    onRenameWorkspace: vi.fn(),
    onCollapse: vi.fn(),
    onCloseMobile: vi.fn(),
    sidebarWidth: 240,
    onSidebarWidthChange: vi.fn(),
    notify: vi.fn(),
    ...overrides,
  };
  return renderToStaticMarkup(<Sidebar {...props} />);
}

describe("Sidebar information architecture", () => {
  it("places global search before the workspace tree and archive at the bottom", () => {
    const html = render();
    const search = html.indexOf("sidebar-search");
    const tree = html.indexOf('class="sidebar-tree"');
    const archived = html.indexOf('class="archived-block"');
    const archiveButton = html.indexOf('class="sidebar-archive"');
    expect(search).toBeGreaterThan(-1);
    expect(search).toBeLessThan(tree);
    expect(tree).toBeLessThan(archived);
    expect(archived).toBeLessThan(archiveButton);
    expect(html).not.toContain("sidebar-footer");
    expect(html).not.toContain("archive-filter");
  });

  it("exposes an accessible sidebar resize separator", () => {
    const html = render();
    expect(html).toContain('role="separator"');
    expect(html).toContain('aria-orientation="vertical"');
    expect(html).toContain('aria-valuemin="200"');
    expect(html).toContain('aria-valuemax="360"');
    expect(html).toContain('aria-valuenow="240"');
  });

  it("marks the new-session control busy without inventing a second entry", () => {
    const html = render({ newSessionBusy: true });
    expect(html).toContain('class="new-session"');
    expect(html).toContain('disabled=""');
    expect(html).toContain('aria-busy="true"');
    expect(html.match(/<span>新建会话<\/span>/g)?.length).toBe(1);
  });

  it("keeps stable session ids and both ordinary and archived lists", () => {
    const html = render();
    expect(html).toContain('data-session-id="session-1"');
    expect(html).toContain("分析项目提交记录");
    expect(html).toContain("已归档会话");
    expect(html).toContain("恢复");
  });
});
