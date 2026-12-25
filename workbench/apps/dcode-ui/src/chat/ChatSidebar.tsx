import { useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ContextMenu, type ContextMenuItem } from "../components/ContextMenu";
import { Icon } from "../components/Icon";
import {
  filterLocalConversations,
  formatChatClock,
  groupConversations,
  type ConversationGroup,
} from "./chatFormat";
import type { ChatConversationSummary } from "./types";

export interface ChatSidebarProps {
  conversations: ChatConversationSummary[];
  archivedConversations: ChatConversationSummary[];
  activeConversationId?: string;
  loading: boolean;
  archivedLoading: boolean;
  runningChatIds: string[];
  sidebarWidth: number;
  onSidebarWidthChange: (width: number) => void;
  onNew: () => void;
  onOpen: (chatId: string) => void;
  onSearch: (query: string, archived: boolean) => void;
  onUpdate: (
    chatId: string,
    patch: { title?: string; pinned?: boolean; archived?: boolean },
  ) => Promise<unknown>;
  onDelete: (chatId: string) => Promise<void>;
  onRestore: (chatId: string) => Promise<unknown>;
  onCollapse: () => void;
  onCloseMobile: () => void;
}

function PinIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none">
      <path d="M6 2.5h4l-1 4 2.5 2v1h-9v-1L5 6.5 6 2.5ZM8 9.5v4" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}

function ChatSidebarResizer({
  width,
  onWidthChange,
}: {
  width: number;
  onWidthChange: (width: number) => void;
}) {
  const [dragging, setDragging] = useState(false);
  return (
    <div
      className="sidebar-resizer chat-sidebar-resizer"
      role="separator"
      aria-label="调整对话侧栏宽度"
      aria-orientation="vertical"
      aria-valuemin={200}
      aria-valuemax={360}
      aria-valuenow={width}
      tabIndex={0}
      data-dragging={dragging}
      onPointerDown={(event) => {
        event.preventDefault();
        setDragging(true);
        const startX = event.clientX;
        const startWidth = width;
        const move = (moveEvent: PointerEvent) => {
          onWidthChange(Math.max(200, Math.min(360, startWidth + moveEvent.clientX - startX)));
        };
        const up = () => {
          setDragging(false);
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up, { once: true });
      }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        onWidthChange(Math.max(200, Math.min(360, width + (event.key === "ArrowRight" ? 8 : -8))));
      }}
    />
  );
}

export function ChatSidebar({
  conversations,
  archivedConversations,
  activeConversationId,
  loading,
  archivedLoading,
  runningChatIds,
  sidebarWidth,
  onSidebarWidthChange,
  onNew,
  onOpen,
  onSearch,
  onUpdate,
  onDelete,
  onRestore,
  onCollapse,
  onCloseMobile,
}: ChatSidebarProps) {
  const [query, setQuery] = useState("");
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [archivedQuery, setArchivedQuery] = useState("");
  const [renamingId, setRenamingId] = useState<string>();
  const [renameDraft, setRenameDraft] = useState("");
  const [menu, setMenu] = useState<{ x: number; y: number; conversation: ChatConversationSummary }>();
  const [deleteTarget, setDeleteTarget] = useState<ChatConversationSummary>();
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [actionError, setActionError] = useState<string>();
  const renameCommittedRef = useRef(false);

  useEffect(() => {
    const timer = window.setTimeout(() => onSearch(query, false), 180);
    return () => window.clearTimeout(timer);
  }, [onSearch, query]);

  useEffect(() => {
    if (!archivedOpen) return;
    const timer = window.setTimeout(() => onSearch(archivedQuery, true), 180);
    return () => window.clearTimeout(timer);
  }, [archivedOpen, archivedQuery, onSearch]);

  const groups = groupConversations(filterLocalConversations(conversations, query));
  const archived = filterLocalConversations(archivedConversations, archivedQuery);

  const commitRename = async (conversation: ChatConversationSummary) => {
    if (renameCommittedRef.current) return;
    renameCommittedRef.current = true;
    const title = renameDraft.trim();
    setRenamingId(undefined);
    if (!title || title === conversation.title) return;
    try {
      await onUpdate(conversation.id, { title });
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const runDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setActionError(undefined);
    try {
      await onDelete(deleteTarget.id);
      setDeleteTarget(undefined);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setDeleteBusy(false);
    }
  };

  const updateWithError = async (
    chatId: string,
    patch: { title?: string; pinned?: boolean; archived?: boolean },
  ) => {
    setActionError(undefined);
    try {
      await onUpdate(chatId, patch);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const menuItems: ContextMenuItem[] = menu
    ? [
        {
          id: "rename",
          label: "重命名",
          icon: "edit",
          onSelect: () => {
            setRenamingId(menu.conversation.id);
            setRenameDraft(menu.conversation.title);
            renameCommittedRef.current = false;
          },
        },
        {
          id: "pin",
          label: menu.conversation.pinned ? "取消置顶" : "置顶",
          icon: "layers",
          onSelect: () => void updateWithError(menu.conversation.id, { pinned: !menu.conversation.pinned }),
        },
        {
          id: "archive",
          label: "归档对话",
          icon: "archive",
          onSelect: () => void updateWithError(menu.conversation.id, { archived: true }),
        },
        {
          id: "delete",
          label: "删除对话",
          icon: "trash",
          danger: true,
          onSelect: () => setDeleteTarget(menu.conversation),
        },
      ]
    : [];

  const renderGroup = (group: ConversationGroup) => (
    <section className="chat-conversation-group" key={group.id} aria-label={group.label}>
      <h2>{group.label}</h2>
      <div className="chat-conversation-list">
        {group.items.map((conversation) => {
          const active = conversation.id === activeConversationId;
          const running = runningChatIds.includes(conversation.id);
          return (
            <div
              key={conversation.id}
              className={`chat-conversation-row${active ? " active" : ""}`}
              data-active={active}
            >
              {renamingId === conversation.id ? (
                <input
                  className="chat-conversation-rename"
                  value={renameDraft}
                  autoFocus
                  aria-label="对话标题"
                  onChange={(event) => setRenameDraft(event.target.value)}
                  onBlur={() => void commitRename(conversation)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void commitRename(conversation);
                    }
                    if (event.key === "Escape") {
                      event.preventDefault();
                      renameCommittedRef.current = true;
                      setRenamingId(undefined);
                    }
                  }}
                />
              ) : (
                <button
                  type="button"
                  className="chat-conversation-open"
                  aria-current={active ? "page" : undefined}
                  onClick={() => {
                    onOpen(conversation.id);
                    onCloseMobile();
                  }}
                >
                  <span className="chat-conversation-title">
                    {conversation.pinned ? <PinIcon /> : null}
                    {running ? <span className="chat-conversation-running" aria-label="正在回答" /> : null}
                    <span>{conversation.title || "新对话"}</span>
                  </span>
                  {query.trim() && conversation.preview ? (
                    <span className="chat-conversation-preview">{conversation.preview}</span>
                  ) : null}
                  <time dateTime={conversation.updatedAt}>{formatChatClock(conversation.updatedAt)}</time>
                </button>
              )}
              {renamingId !== conversation.id ? (
                <button
                  type="button"
                  className="chat-conversation-more"
                  aria-label={`${conversation.title || "新对话"}的更多操作`}
                  aria-haspopup="menu"
                  onClick={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    setMenu({ x: rect.right, y: rect.bottom, conversation });
                  }}
                >
                  <Icon name="more" size={14} />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );

  return (
    <aside className="sidebar chat-sidebar" aria-label="对话导航">
      <ChatSidebarResizer width={sidebarWidth} onWidthChange={onSidebarWidthChange} />
      <div className="brand">
        <span className="brand-name">dcode</span>
        <button type="button" className="icon-button" aria-label="收起侧边栏" onClick={onCollapse}>
          <Icon name="panel-left" />
        </button>
      </div>
      <button
        type="button"
        className="new-session chat-new-conversation"
        onClick={() => {
          onNew();
          onCloseMobile();
        }}
      >
        <Icon name="plus" />
        <span>新建对话</span>
        <kbd>Ctrl N</kbd>
      </button>
      <label className="session-search-wrap sidebar-search chat-sidebar-search">
        <Icon name="search" size={14} />
        <input
          className="session-search chat-search-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索对话"
          aria-label="搜索对话"
          autoComplete="off"
        />
      </label>
      {actionError ? <div className="chat-sidebar-error" role="alert">{actionError}</div> : null}
      <div className="chat-sidebar-history">
        {loading && conversations.length === 0 ? (
          <div className="chat-sidebar-empty" role="status">正在加载对话…</div>
        ) : groups.length === 0 ? (
          <div className="chat-sidebar-empty">
            {query.trim() ? "没有匹配的对话。" : "发送第一条消息后，对话会保存在这里。"}
          </div>
        ) : (
          groups.map(renderGroup)
        )}
      </div>
      <div className="chat-sidebar-archive">
        <button
          type="button"
          className="chat-archive-toggle"
          aria-expanded={archivedOpen}
          onClick={() => setArchivedOpen((value) => !value)}
        >
          <Icon name="archive" size={15} />
          <span>已归档</span>
          {archivedConversations.length > 0 ? <span>{archivedConversations.length}</span> : null}
          <Icon name="chevron-down" size={12} />
        </button>
        {archivedOpen ? (
          <div className="chat-archive-content">
            <label className="session-search-wrap sidebar-search chat-sidebar-search">
              <Icon name="search" size={14} />
              <input
                className="session-search chat-search-input"
                value={archivedQuery}
                onChange={(event) => setArchivedQuery(event.target.value)}
                placeholder="搜索已归档对话"
                aria-label="搜索已归档对话"
                autoComplete="off"
              />
            </label>
            {archivedLoading && archivedConversations.length === 0 ? (
              <div className="chat-sidebar-empty" role="status">正在加载归档…</div>
            ) : archived.length === 0 ? (
              <div className="chat-sidebar-empty">没有匹配的归档对话。</div>
            ) : (
              archived.map((conversation) => (
                <div className="chat-conversation-row archived" key={conversation.id}>
                  <button
                    type="button"
                    className="chat-conversation-open"
                    onClick={() => {
                      onOpen(conversation.id);
                      onCloseMobile();
                    }}
                  >
                    <span className="chat-conversation-title">{conversation.title || "新对话"}</span>
                    {archivedQuery.trim() && conversation.preview ? (
                      <span className="chat-conversation-preview">{conversation.preview}</span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    className="chat-conversation-more"
                    aria-label={`恢复 ${conversation.title || "新对话"}`}
                    title="恢复对话"
                    onClick={() => {
                      setActionError(undefined);
                      void onRestore(conversation.id).catch((cause: unknown) => {
                        setActionError(cause instanceof Error ? cause.message : String(cause));
                      });
                    }}
                  >
                    <Icon name="unarchive" size={14} />
                  </button>
                  <button
                    type="button"
                    className="chat-conversation-more"
                    aria-label={`删除 ${conversation.title || "新对话"}`}
                    title="删除对话"
                    onClick={() => setDeleteTarget(conversation)}
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </div>
              ))
            )}
          </div>
        ) : null}
      </div>
      <button type="button" className="new-session chat-sidebar-close" onClick={onCloseMobile}>
        <Icon name="panel-left" size={15} />
        收起导航
      </button>
      {menu ? <ContextMenu x={menu.x} y={menu.y} items={menuItems} onClose={() => setMenu(undefined)} /> : null}
      {deleteTarget ? (
        <ConfirmDialog
          title="删除这个对话？"
          description={`“${deleteTarget.title || "新对话"}”的历史、来源和草稿都会被删除，此操作无法撤销。`}
          confirmLabel="删除"
          danger
          busy={deleteBusy}
          onCancel={() => setDeleteTarget(undefined)}
          onConfirm={() => void runDelete()}
        />
      ) : null}
    </aside>
  );
}
