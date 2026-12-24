import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "../components/Icon";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ContextMenu, type ContextMenuItem } from "../components/ContextMenu";
import { OverlayPortal } from "../components/OverlayPortal";
import { copyText } from "../lib/clipboard";
import { formatFullTimestamp, formatSessionTime } from "../lib/format";
import { DirectoryPicker } from "./DirectoryPicker";
import type { DirectoryListing } from "../zcode/directories";
import { directoryName, normalizePath } from "../zcode/paths";
import type { ConnectionStatus } from "../zcode/connection";
import { connectionStatusView } from "../zcode/connectionStatus";
import { useDelayedFlag } from "./useDelayedFlag";
import { DEFAULT_SIDEBAR_WIDTH, MAX_SIDEBAR_WIDTH, MIN_SIDEBAR_WIDTH } from "./layout";
import type { ArchivedSession } from "../zcode/sessions";
import { sessionStatus } from "../zcode/sessionStatus";
import {
  workspaceKey,
  type WorkspaceEntry,
} from "../zcode/workspaces";

export interface SidebarProps {
  workspaces: WorkspaceEntry[];
  activeWorkspacePath?: string;
  connectionStatus: ConnectionStatus;
  workspaceBusy: boolean;
  newSessionBusy: boolean;
  sessions: any[];
  archived: ArchivedSession[];
  archivedLoading: boolean;
  showArchived: boolean;
  sessionQuery: string;
  activeSessionId: string;
  activeRunning: boolean;
  renamingId?: string;
  renameDraft: string;
  onQueryChange: (value: string) => void;
  onToggleArchived: () => void;
  onOpenSession: (sessionId: string) => void;
  onNewSession: () => void;
  onNewSessionInWorkspace: (path: string) => void;
  onArchive: (session: any) => void;
  onRestore: (sessionId: string) => void;
  onStartRename: (session: any) => void;
  onRenameDraftChange: (value: string) => void;
  onCommitRename: (sessionId: string) => void;
  onCancelRename: () => void;
  onSwitchWorkspace: (path: string) => void;
  onAddWorkspace: (path: string, label?: string) => Promise<void>;
  listDirectory: (path: string, includeHidden?: boolean) => Promise<DirectoryListing>;
  getSystemInfo: () => Promise<{ homedir: string; platform: string }>;
  onRemoveWorkspace: (path: string) => void;
  onRenameWorkspace: (path: string, label: string) => void;
  onCollapse: () => void;
  onCloseMobile: () => void;
  sidebarWidth: number;
  onSidebarWidthChange: (width: number) => void;
  notify: (message: string, tone?: "success" | "error") => void;
}

export function Sidebar({
  workspaces,
  activeWorkspacePath,
  connectionStatus,
  workspaceBusy,
  newSessionBusy,
  sessions,
  archived,
  archivedLoading,
  showArchived,
  sessionQuery,
  activeSessionId,
  activeRunning,
  renamingId,
  renameDraft,
  onQueryChange,
  onToggleArchived,
  onOpenSession,
  onNewSession,
  onNewSessionInWorkspace,
  onArchive,
  onRestore,
  onStartRename,
  onRenameDraftChange,
  onCommitRename,
  onCancelRename,
  onSwitchWorkspace,
  onAddWorkspace,
  listDirectory,
  getSystemInfo,
  onRemoveWorkspace,
  onRenameWorkspace,
  onCollapse,
  onCloseMobile,
  sidebarWidth,
  onSidebarWidthChange,
  notify,
}: SidebarProps) {
  const [expandedPath, setExpandedPath] = useState<string | undefined>(activeWorkspacePath);
  const [menuPath, setMenuPath] = useState<string>();
  const [renamePath, setRenamePath] = useState<string>();
  const [renameLabel, setRenameLabel] = useState("");
  const [removePath, setRemovePath] = useState<string>();
  const [addOpen, setAddOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<
    | { x: number; y: number; kind: "session"; session: any }
    | { x: number; y: number; kind: "workspace"; entry: WorkspaceEntry }
  >();
  const activeWorkspace = workspaces.find(
    (entry) => workspaceKey(entry.path) === workspaceKey(activeWorkspacePath ?? ""),
  );
  const initialConnectingVisible = useDelayedFlag(connectionStatus === "connecting", 1200);
  const connectionView = connectionStatusView(connectionStatus, { initialConnectingVisible });

  useEffect(() => {
    setExpandedPath(activeWorkspacePath);
  }, [activeWorkspacePath]);

  const expanded =
    expandedPath !== undefined &&
    activeWorkspacePath !== undefined &&
    workspaceKey(expandedPath) === workspaceKey(activeWorkspacePath);

  const handleWorkspace = (entry: WorkspaceEntry) => {
    const isActive = workspaceKey(entry.path) === workspaceKey(activeWorkspacePath ?? "");
    if (isActive) {
      setExpandedPath(expanded ? undefined : entry.path);
      return;
    }
    setExpandedPath(entry.path);
    onSwitchWorkspace(entry.path);
  };

  const startWorkspaceRename = (entry: WorkspaceEntry) => {
    setMenuPath(undefined);
    setRenamePath(entry.path);
    setRenameLabel(entry.label);
  };

  const commitWorkspaceRename = (path: string) => {
    const label = renameLabel.trim();
    setRenamePath(undefined);
    if (label) onRenameWorkspace(path, label);
  };

  const removeEntry = workspaces.find(
    (entry) => workspaceKey(entry.path) === workspaceKey(removePath ?? ""),
  );

  const copyWorkspacePath = (path: string) => {
    void copyText(path).then((copied) =>
      copied ? notify("工作区路径已复制") : notify("复制失败", "error"),
    );
  };

  const contextItems: ContextMenuItem[] =
    contextMenu?.kind === "session"
      ? [
          {
            id: "open",
            label: "打开会话",
            icon: "workspace",
            onSelect: () => onOpenSession(contextMenu.session.sessionId),
          },
          {
            id: "rename",
            label: "重命名",
            icon: "edit",
            onSelect: () => onStartRename(contextMenu.session),
          },
          {
            id: "archive",
            label: "归档会话",
            icon: "archive",
            danger: true,
            onSelect: () => onArchive(contextMenu.session),
          },
          {
            id: "copy",
            label: "复制标题",
            icon: "copy",
            onSelect: () => {
              void copyText(String(contextMenu.session.title ?? "")).then((copied) =>
                copied ? notify("会话标题已复制") : notify("复制失败", "error"),
              );
            },
          },
        ]
      : contextMenu?.kind === "workspace"
        ? [
            {
              id: "copy-path",
              label: "复制路径",
              icon: "copy",
              onSelect: () => copyWorkspacePath(contextMenu.entry.path),
            },
            {
              id: "rename",
              label: "重命名工作区",
              icon: "edit",
              onSelect: () => startWorkspaceRename(contextMenu.entry),
            },
            ...(!contextMenu.entry.builtin
              ? [
                  {
                    id: "remove",
                    label: "移除工作区",
                    icon: "trash" as const,
                    danger: true,
                    onSelect: () => setRemovePath(contextMenu.entry.path),
                  },
                ]
              : []),
          ]
        : [];

  return (
    <aside id="code-sidebar" className="sidebar" aria-label="会话导航">
      <SidebarResizer width={sidebarWidth} onWidthChange={onSidebarWidthChange} />
      <div className="brand">
        <span className="brand-name">dcode</span>
        <button className="icon-button" aria-label="收起侧边栏" onClick={onCollapse}>
          <Icon name="panel-left" />
        </button>
      </div>

      <button
        className="new-session"
        type="button"
        disabled={newSessionBusy}
        aria-busy={newSessionBusy}
        onClick={() => {
          onNewSession();
          onCloseMobile();
        }}
      >
        <Icon name="plus" />
        <span>新建会话</span>
        <kbd>Ctrl N</kbd>
      </button>

      <label className="session-search-wrap sidebar-search">
        <Icon name="search" size={15} />
        <input
          className="session-search"
          value={sessionQuery}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="搜索会话"
          aria-label="搜索会话"
          autoComplete="off"
        />
      </label>

      <div className="sidebar-tree" role="tree" aria-label="工作区与会话">
        <div className="section-title">
          <span>工作区</span>
          <button
            type="button"
            className="section-action icon-only"
            aria-label="添加工作区"
            onClick={() => setAddOpen(true)}
          >
            <Icon name="plus" />
          </button>
        </div>

        {workspaces.length === 0 ? (
          <div className="session-empty">正在读取工作区…</div>
        ) : (
          <ul className="workspace-list">
            {workspaces.map((entry) => {
              const isActive = workspaceKey(entry.path) === workspaceKey(activeWorkspacePath ?? "");
              const isOpen = isActive && expanded;
              const isRenaming = workspaceKey(renamePath ?? "") === workspaceKey(entry.path);
              return (
                <li key={entry.path} className="workspace-item" role="treeitem" aria-expanded={isOpen}>
                  <div
                    className={`workspace-row${isActive ? " active" : ""}${workspaceKey(menuPath ?? "") === workspaceKey(entry.path) ? " menu-open" : ""}`}
                    title={entry.path}
                  >
                    {isRenaming ? (
                      <input
                        className="workspace-rename"
                        autoFocus
                        value={renameLabel}
                        aria-label="工作区名称"
                        onChange={(event) => setRenameLabel(event.target.value)}
                        onBlur={() => commitWorkspaceRename(entry.path)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            commitWorkspaceRename(entry.path);
                          } else if (event.key === "Escape") {
                            setRenamePath(undefined);
                          }
                        }}
                      />
                    ) : (
                      <>
                        <button
                          type="button"
                          className="workspace-main"
                          aria-label={`${entry.label}${isOpen ? "，已展开" : "，已折叠"}`}
                          onClick={() => handleWorkspace(entry)}
                          onContextMenu={(event) => {
                            event.preventDefault();
                            setContextMenu({ x: event.clientX, y: event.clientY, kind: "workspace", entry });
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
                              event.preventDefault();
                              const rect = event.currentTarget.getBoundingClientRect();
                              setContextMenu({ x: rect.left + 20, y: rect.top + 18, kind: "workspace", entry });
                            }
                          }}
                        >
                          <Icon
                            name={isOpen ? "folder-open" : "folder"}
                            className={isActive ? "workspace-folder active" : "workspace-folder"}
                          />
                          <span className="workspace-label">{entry.label}</span>
                          {entry.builtin ? <span className="workspace-tag">默认</span> : null}
                          <Icon
                            name="chevron-down"
                            className={`workspace-chevron${isOpen ? " open" : ""}`}
                          />
                        </button>
                        <span className="workspace-actions">
                          <button
                            type="button"
                            aria-label={`在 ${entry.label} 新建会话`}
                            onClick={(event) => {
                              event.stopPropagation();
                              onNewSessionInWorkspace(entry.path);
                            }}
                          >
                            <Icon name="plus" size={14} />
                          </button>
                          <button
                            type="button"
                            aria-label={`${entry.label} 工作区操作`}
                            aria-expanded={workspaceKey(menuPath ?? "") === workspaceKey(entry.path)}
                            onClick={(event) => {
                              event.stopPropagation();
                              setMenuPath(
                                workspaceKey(menuPath ?? "") === workspaceKey(entry.path)
                                  ? undefined
                                  : entry.path,
                              );
                            }}
                          >
                            <Icon name="more" size={14} />
                          </button>
                        </span>
                      </>
                    )}
                  </div>

                  {workspaceKey(menuPath ?? "") === workspaceKey(entry.path) ? (
                    <div className="workspace-menu" role="menu">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => copyWorkspacePath(entry.path)}
                      >
                        <Icon name="copy" size={14} /> 复制路径
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => startWorkspaceRename(entry)}
                      >
                        <Icon name="edit" size={14} /> 重命名
                      </button>
                      {!entry.builtin ? (
                        <button
                          type="button"
                          role="menuitem"
                          className="danger"
                          onClick={() => {
                            setMenuPath(undefined);
                            setRemovePath(entry.path);
                          }}
                        >
                          <Icon name="trash" size={14} /> 移除工作区
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {isOpen ? (
                    <div className="workspace-sessions">
                      {connectionView && !connectionView.connected ? (
                        <div className="workspace-connecting">{connectionView.label}</div>
                      ) : null}

                      <ul className="session-list">
                        {sessions.length === 0 ? (
                          <li className="session-empty">
                            {sessionQuery ? (
                              "没有匹配的会话"
                            ) : connectionStatus === "connected" ? (
                              <button type="button" className="empty-action" onClick={onNewSession}>
                                还没有会话，新建一个
                              </button>
                            ) : (
                              "暂无会话"
                            )}
                          </li>
                        ) : (
                          sessions.map((session) => {
                            const active = session.sessionId === activeSessionId;
                            const status = sessionStatus(session, active && activeRunning);
                            return (
                              <li
                                key={session.sessionId}
                                className={`session${active ? " active" : ""}`}
                                data-session-id={session.sessionId}
                                role="treeitem"
                                aria-selected={active}
                                tabIndex={0}
                                onClick={() => {
                                  onOpenSession(session.sessionId);
                                  onCloseMobile();
                                }}
                                onContextMenu={(event) => {
                                  event.preventDefault();
                                  setContextMenu({ x: event.clientX, y: event.clientY, kind: "session", session });
                                }}
                                onKeyDown={(event: KeyboardEvent<HTMLLIElement>) => {
                                  if (event.target !== event.currentTarget) return;
                                  if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
                                    event.preventDefault();
                                    const rect = event.currentTarget.getBoundingClientRect();
                                    setContextMenu({ x: rect.left + 24, y: rect.top + 20, kind: "session", session });
                                    return;
                                  }
                                  if (event.key === "Enter" || event.key === " ") {
                                    event.preventDefault();
                                    onOpenSession(session.sessionId);
                                  } else if (event.key === "F2") {
                                    event.preventDefault();
                                    onStartRename(session);
                                  }
                                }}
                              >
                                {renamingId === session.sessionId ? (
                                  <input
                                    className="session-rename"
                                    autoFocus
                                    value={renameDraft}
                                    aria-label="会话标题"
                                    onChange={(event) => onRenameDraftChange(event.target.value)}
                                    onClick={(event) => event.stopPropagation()}
                                    onBlur={() => onCommitRename(session.sessionId)}
                                    onKeyDown={(event) => {
                                      if (event.key === "Enter") {
                                        event.preventDefault();
                                        onCommitRename(session.sessionId);
                                      } else if (event.key === "Escape") {
                                        onCancelRename();
                                      }
                                    }}
                                  />
                                ) : (
                                  <div className="session-row">
                                    <span
                                      className={`session-dot ${status.tone}`}
                                      title={status.label}
                                      aria-label={status.label}
                                    />
                                    <span className="session-title" title={session.title || "新会话"}>
                                      {session.title || "新会话"}
                                    </span>
                                    <span className="session-time" title={formatFullTimestamp(session.lastActivityAt)}>
                                      {formatSessionTime(session.lastActivityAt)}
                                    </span>
                                    <span className="session-actions">
                                      <button
                                        type="button"
                                        aria-label={`重命名 ${session.title || "新会话"}`}
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          onStartRename(session);
                                        }}
                                      >
                                        <Icon name="edit" size={14} />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label={`归档 ${session.title || "新会话"}`}
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          onArchive(session);
                                        }}
                                      >
                                        <Icon name="archive" size={14} />
                                      </button>
                                    </span>
                                  </div>
                                )}
                              </li>
                            );
                          })
                        )}
                      </ul>

                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {showArchived ? (
        <div className="archived-block" id="sidebar-archived-list">
          <div className="archived-head">
            <span>已归档</span>
            <span>{archivedLoading ? "加载中…" : archived.length}</span>
          </div>
          <ul className="session-list archived">
            {archived.map((item) => (
              <li key={item.sessionId} className="session archived">
                <div className="session-row">
                  <Icon name="archive" size={16} className="archived-icon" />
                  <span className="session-title" title={item.title}>{item.title}</span>
                  <span className="session-time" title={formatFullTimestamp(item.updatedAt)}>
                    {formatSessionTime(item.updatedAt)}
                  </span>
                  <button
                    type="button"
                    className="restore-button"
                    onClick={() => onRestore(item.sessionId)}
                  >
                    恢复
                  </button>
                </div>
              </li>
            ))}
            {!archivedLoading && archived.length === 0 ? (
              <li className="session-empty">没有归档会话</li>
            ) : null}
          </ul>
        </div>
      ) : null}

      <div className="sidebar-archive">
        <button
          type="button"
          className="sidebar-archive-button"
          aria-expanded={showArchived}
          aria-controls="sidebar-archived-list"
          onClick={onToggleArchived}
        >
          <Icon name="archive" size={15} />
          <span>已归档</span>
          <span className="sidebar-archive-count">{archived.length}</span>
          <Icon name="chevron-down" size={14} className="archive-chevron" />
        </button>
      </div>

      {addOpen ? (
        <AddWorkspaceDialog
          busy={workspaceBusy}
          currentWorkspace={activeWorkspacePath}
          recentWorkspaces={workspaces.map((entry) => entry.path)}
          listDirectory={listDirectory}
          getSystemInfo={getSystemInfo}
          onClose={() => setAddOpen(false)}
          onSubmit={onAddWorkspace}
        />
      ) : null}

      {contextMenu ? (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={contextItems}
          onClose={() => setContextMenu(undefined)}
        />
      ) : null}

      {removeEntry ? (
        <ConfirmDialog
          title="移除工作区？"
          description={`“${removeEntry.label}” 会从侧栏移除，但不会删除该目录或其中的会话数据；之后可以重新添加。`}
          confirmLabel="移除"
          danger
          onCancel={() => setRemovePath(undefined)}
          onConfirm={() => {
            onRemoveWorkspace(removeEntry.path);
            setRemovePath(undefined);
          }}
        />
      ) : null}
    </aside>
  );
}

function SidebarResizer({ width, onWidthChange }: { width: number; onWidthChange: (width: number) => void }) {
  const separatorRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startWidth: number } | undefined>(undefined);

  const applyWidth = (next: number) => {
    const clamped = Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, Math.round(next)));
    const app = separatorRef.current?.closest<HTMLElement>(".app");
    app?.style.setProperty("--sidebar-width", `${clamped}px`);
    separatorRef.current?.setAttribute("aria-valuenow", String(clamped));
    return clamped;
  };

  const finish = (pointerId: number) => {
    if (dragRef.current?.pointerId !== pointerId) return;
    const next = Number(separatorRef.current?.getAttribute("aria-valuenow") ?? width);
    dragRef.current = undefined;
    separatorRef.current?.closest(".app")?.classList.remove("sidebar-resizing");
    if (separatorRef.current?.hasPointerCapture(pointerId)) {
      separatorRef.current.releasePointerCapture(pointerId);
    }
    onWidthChange(Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, next)));
  };

  return (
    <div
      ref={separatorRef}
      className="sidebar-resizer"
      role="separator"
      aria-label="调整侧边栏宽度"
      aria-orientation="vertical"
      aria-controls="code-sidebar"
      aria-valuemin={MIN_SIDEBAR_WIDTH}
      aria-valuemax={MAX_SIDEBAR_WIDTH}
      aria-valuenow={width}
      tabIndex={0}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: width };
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.closest(".app")?.classList.add("sidebar-resizing");
      }}
      onPointerMove={(event) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        event.preventDefault();
        applyWidth(drag.startWidth + event.clientX - drag.startX);
      }}
      onPointerUp={(event) => finish(event.pointerId)}
      onPointerCancel={(event) => finish(event.pointerId)}
      onLostPointerCapture={(event) => finish(event.pointerId)}
      onDoubleClick={() => {
        applyWidth(DEFAULT_SIDEBAR_WIDTH);
        onWidthChange(DEFAULT_SIDEBAR_WIDTH);
      }}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 32 : 8;
        let next: number | undefined;
        if (event.key === "ArrowLeft") next = width - step;
        else if (event.key === "ArrowRight") next = width + step;
        else if (event.key === "Home") next = MIN_SIDEBAR_WIDTH;
        else if (event.key === "End") next = MAX_SIDEBAR_WIDTH;
        if (next === undefined) return;
        event.preventDefault();
        onWidthChange(Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, next)));
      }}
    />
  );
}

function AddWorkspaceDialog({
  busy,
  currentWorkspace,
  recentWorkspaces,
  listDirectory,
  getSystemInfo,
  onClose,
  onSubmit,
}: {
  busy: boolean;
  currentWorkspace?: string;
  recentWorkspaces: string[];
  listDirectory: (path: string, includeHidden?: boolean) => Promise<DirectoryListing>;
  getSystemInfo: () => Promise<{ homedir: string; platform: string }>;
  onClose: () => void;
  onSubmit: (path: string, label?: string) => Promise<void>;
}) {
  const [path, setPath] = useState("");
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [homePath, setHomePath] = useState<string>();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void getSystemInfo()
      .then((info) => {
        if (active) setHomePath(info.homedir);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [getSystemInfo]);

  useEffect(() => {
    if (!browsing) input.current?.focus();
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || submitting) return;
      if (browsing) setBrowsing(false);
      else onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [browsing, onClose, submitting]);

  const submit = async () => {
    const value = path.trim();
    if (!value || submitting || busy) return;
    setSubmitting(true);
    setError(undefined);
    try {
      await onSubmit(value, label.trim() || undefined);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSubmitting(false);
    }
  };

  const pick = (picked: string) => {
    const normalized = normalizePath(picked);
    setPath(normalized);
    setLabel((current) => current.trim() || directoryName(normalized));
    setError(undefined);
    setBrowsing(false);
  };

  return (
    <OverlayPortal>
    <div className="modal-backdrop">
      <div
        className={browsing ? "dialog workspace-dialog browsing" : "dialog workspace-dialog"}
        role="dialog"
        aria-modal="true"
        aria-label={browsing ? "选择工作区目录" : "添加工作区"}
      >
        <div className="dialog-head">
          {browsing ? (
            <button
              type="button"
              className="icon-button"
              aria-label="返回添加工作区"
              onClick={() => setBrowsing(false)}
            >
              <Icon name="arrow-left" />
            </button>
          ) : null}
          <h2>{browsing ? "选择工作区目录" : "添加工作区"}</h2>
          <button type="button" className="icon-button" aria-label="关闭" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>

        {browsing ? (
          <DirectoryPicker
            listDirectory={listDirectory}
            initialPath={path.trim() || undefined}
            homePath={homePath}
            currentWorkspace={currentWorkspace}
            recentWorkspaces={recentWorkspaces}
            onSelect={pick}
            onCancel={() => setBrowsing(false)}
          />
        ) : (
          <>
            <p className="dialog-note">
              选择 dcode Server 所在机器上的目录。目录必须存在；不会复制或移动任何文件。
            </p>
            <form
              className="dialog-form"
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <label>
                <span>路径</span>
                <div className="path-field">
                  <input
                    ref={input}
                    value={path}
                    placeholder="D:/projects/demo"
                    onChange={(event) => setPath(event.target.value)}
                  />
                  <button
                    type="button"
                    className="button browse-button"
                    onClick={() => setBrowsing(true)}
                    disabled={submitting || busy}
                  >
                    浏览…
                  </button>
                </div>
              </label>
              <span className="dialog-hint">可直接输入绝对路径，或点“浏览…”选择文件夹。</span>
              <label>
                <span>显示名称（可选）</span>
                <input
                  value={label}
                  placeholder="默认取目录名"
                  onChange={(event) => setLabel(event.target.value)}
                />
              </label>
              {error ? (
                <div className="dialog-error" role="alert">
                  {error}
                </div>
              ) : null}
              <div className="dialog-actions">
                <button type="button" className="button" onClick={onClose} disabled={submitting}>
                  取消
                </button>
                <button
                  type="submit"
                  className="button primary"
                  disabled={!path.trim() || submitting || busy}
                >
                  {submitting || busy ? "正在验证…" : "添加并切换"}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
    </OverlayPortal>
  );
}
