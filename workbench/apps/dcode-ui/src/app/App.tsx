import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { formatDuration, formatPercent, formatRelativeTime, formatTokens } from "../lib/format";
import { CopyButton } from "../components/CopyButton";
import { MarkdownView } from "../markdown/MarkdownView";
import { messageFoldMeta } from "../markdown/messageFold";
import { PlanPanel } from "./PlanPanel";
import { ContextPanel } from "./ContextPanel";
import { CommandPalette } from "./CommandPalette";
import { ShortcutHelp } from "./ShortcutHelp";
import { AboutPanel } from "./AboutPanel";
import { DiagnosticsPanel } from "./DiagnosticsPanel";
import type { CommandItem as PaletteCommand } from "./commands";
import { loadLayout, saveLayout, type LayoutView } from "./layout";
import type { PanelsFixture } from "./panelsFixture";
import { useZCodeSession } from "./useZCodeSession";
import { DiffView } from "./DiffView";
import type { FileDiffDisplay } from "./diff";
import type { Row } from "../zcode/rows";
import { summarizeMcp, type McpServerItem } from "../zcode/mcp";
import {
  collectObservedMcpTools,
  mcpToolStatusLabel,
  type ObservedMcpTool,
} from "../zcode/mcpTools";
import { filterSessions, type ArchivedSession } from "../zcode/sessions";
import {
  groupTurnBody,
  splitTurns,
  summarizeToolRun,
  type TurnGroup,
} from "../zcode/turns";
import {
  toolArgsText,
  toolDurationMs,
  toolResultText,
  toolStatusLabel,
  toolSummary,
} from "../zcode/toolDisplay";
import { approvalRisk, approvalShortcut } from "../zcode/approvals";
import { summarizeCapabilities, type CommandItem, type SkillItem } from "../zcode/capabilities";
import {
  describeRewindError,
  rewindActionLabel,
  rewindEligibility,
  rewindReasonLabel,
  summarizeRewind,
  type FileRewindPreview,
} from "../zcode/rewind";
import {
  normalizeSubagentRow,
  subagentCounts,
  subagentDuration,
  subagentStatusLabel,
} from "../zcode/subagents";
import {
  compactStatusLabel,
  normalizeCompactMarker,
  normalizeContextUsage,
  type CompactMarker,
} from "../zcode/context";
import {
  accountStatusLabel,
  buildNewProviderConfig,
  buildProviderOverlay,
  providerKeyConfigured,
  providerKind,
  providerModelNames,
  providerModelTotal,
  providerTemplateLabel,
} from "../zcode/providers";
import type { ProviderSettingsView } from "@zcode/services";
import { reconnectLabel } from "../zcode/reconnect";

type View = LayoutView;

export function App() {
  if (
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("crash") === "1"
  ) {
    throw new Error("dcode 前端崩溃兜底测试（?crash=1）");
  }
  const {
    view,
    status,
    error,
    reconnect,
    send,
    stop,
    newSession,
    openSession,
    switchModel,
    resolveInteraction,
    mcpServers,
    mcpLoading,
    mcpError,
    refreshMcp,
    skills,
    skillsLoading,
    skillsError,
    refreshSkills,
    commands,
    commandsLoading,
    commandsError,
    refreshCommands,
    renameSession,
    archiveSession,
    unarchiveSession,
    loadArchivedSessions,
    previewFileRewind,
    applyFileRewind,
    providerSettings,
    providerSettingsLoading,
    providerSettingsError,
    refreshProviderSettings,
    createProvider,
    saveProvider,
  } = useZCodeSession();
  const [tab, setTab] = useState<View>(() => loadLayout(localStorage).tab);
  const [collapsed, setCollapsed] = useState(() => loadLayout(localStorage).collapsed);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState<string>();
  const [sending, setSending] = useState(false);
  const [sessionQuery, setSessionQuery] = useState("");
  const [renamingId, setRenamingId] = useState<string>();
  const [renameDraft, setRenameDraft] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [archived, setArchived] = useState<ArchivedSession[]>([]);
  const [archivedLoading, setArchivedLoading] = useState(false);
  const [sessionActionError, setSessionActionError] = useState<string>();
  const [rewindTarget, setRewindTarget] = useState<Row>();
  const [rewindPreview, setRewindPreview] = useState<FileRewindPreview>();
  const [rewindLoading, setRewindLoading] = useState(false);
  const [rewindApplying, setRewindApplying] = useState(false);
  const [rewindError, setRewindError] = useState<string>();
  const [rewindResult, setRewindResult] = useState<string>();
  const [showContext, setShowContext] = useState(() => loadLayout(localStorage).showContext);
  const [perfRows, setPerfRows] = useState<Row[]>();
  const [diffDemo, setDiffDemo] = useState<FileDiffDisplay>();
  const [panelsDemo, setPanelsDemo] = useState<PanelsFixture>();
  const [visualRows, setVisualRows] = useState<Row[]>();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem("dcode-theme") === "dark";
    } catch {
      return false;
    }
  });

  const rows = view.rows;
  const allSessions = [...(view.sessions ?? [])].sort(
    (a, b) => (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0),
  );
  const sessions = filterSessions(allSessions, sessionQuery);
  const archivedFiltered = filterSessions(archived, sessionQuery);
  const currentSession = allSessions.find((session) => session.sessionId === view.sessionId);
  const title = view.meta?.title || currentSession?.title || "新会话";
  const model =
    view.config?.model ?? view.config?.modelSelection?.modelId ?? "未选择模型";
  const contextWindow = view.usage?.contextWindow;
  const used = contextWindow?.usedTokens ?? 0;
  const max = contextWindow?.maxTokens ?? 0;
  const contextInfo = normalizeContextUsage(view.usage);
  const output = view.usage?.cumulative?.outputTokens ?? 0;
  const turns = rows.filter((row) => row.kind === "turnHeader").length;
  const subagents = subagentCounts(view.subagents, rows);
  const subagentTotal = subagents.running + subagents.ended;
  const observedMcpTools = collectObservedMcpTools(rows);
  const running = view.control?.phase === "running";
  const connected = status === "connected";
  const permission = view.pendingInteractions?.find(
    (interaction: any) => interaction.kind === "permission",
  );

  useLayoutEffect(() => {
    const root = document.documentElement;
    // Theme colors must land in the same painted frame; without this the
    // per-element color transitions briefly show light surfaces in dark mode.
    root.classList.add("theme-switching");
    root.dataset.theme = dark ? "dark" : "light";
    try {
      localStorage.setItem("dcode-theme", dark ? "dark" : "light");
    } catch {
      /* ignore */
    }
    let inner = 0;
    const frame = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => root.classList.remove("theme-switching"));
    });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(inner);
      root.classList.remove("theme-switching");
    };
  }, [dark]);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable),
      );

      if (event.ctrlKey && !event.altKey && !event.metaKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((value) => !value);
        setHelpOpen(false);
        return;
      }

      if (paletteOpen || helpOpen) {
        if (event.key === "Escape") {
          event.preventDefault();
          setPaletteOpen(false);
          setHelpOpen(false);
        }
        return;
      }

      if (event.ctrlKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        newSession();
        return;
      }

      if (
        !typing &&
        (event.key === "?" || (event.key === "/" && event.shiftKey)) &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        event.preventDefault();
        setHelpOpen(true);
        return;
      }

      if (event.key === "Escape" && showContext) {
        setShowContext(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [newSession, paletteOpen, helpOpen, showContext]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    let cancelled = false;
    const raw = params.get("perf");
    const count = raw ? Number(raw) : 0;
    if (Number.isInteger(count) && count > 0 && count <= 2000) {
      void import("./perfRows").then(({ makePerfRows }) => {
        if (!cancelled) setPerfRows(makePerfRows(count));
      });
    }
    const diffMode = params.get("diff");
    if (diffMode === "1" || diffMode === "large") {
      void import("./diffFixture").then(({ DEMO_DIFF, DEMO_LARGE_DIFF }) => {
        if (!cancelled) setDiffDemo(diffMode === "large" ? DEMO_LARGE_DIFF : DEMO_DIFF);
      });
    }
    if (params.get("panels") === "1") {
      void import("./panelsFixture").then(({ DEMO_PANELS }) => {
        if (!cancelled) setPanelsDemo(DEMO_PANELS);
      });
    }
    if (params.get("visual") === "1") {
      void import("./visualFixture").then(({ makeVisualRows }) => {
        if (!cancelled) setVisualRows(makeVisualRows());
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (perfRows || diffDemo || panelsDemo || visualRows) return;
    saveLayout(localStorage, { collapsed, tab, showContext });
  }, [collapsed, tab, showContext, perfRows, diffDemo, panelsDemo, visualRows]);

  useEffect(() => {
    if (tab === "mcp" && connected) {
      void refreshMcp();
      void refreshSkills();
      void refreshCommands();
    }
  }, [tab, connected, refreshMcp, refreshSkills, refreshCommands]);

  useEffect(() => {
    if (tab === "settings" && connected) void refreshProviderSettings();
  }, [tab, connected, refreshProviderSettings]);

  const submit = async () => {
    const text = draft.trim();
    if (!text || !connected || sending) return;
    setDraft("");
    setSendError(undefined);
    setSending(true);
    try {
      await send(text);
    } catch (cause) {
      setSendError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSending(false);
    }
  };

  const onComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submit();
    }
  };

  const refreshArchived = async () => {
    setArchivedLoading(true);
    setSessionActionError(undefined);
    try {
      setArchived(await loadArchivedSessions());
    } catch (cause) {
      setSessionActionError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setArchivedLoading(false);
    }
  };

  const toggleArchived = () => {
    const next = !showArchived;
    setShowArchived(next);
    if (next) void refreshArchived();
  };

  const startRename = (session: any) => {
    setRenamingId(session.sessionId);
    setRenameDraft(String(session.title ?? ""));
    setSessionActionError(undefined);
  };

  const commitRename = async (sessionId: string) => {
    const title = renameDraft.trim();
    setRenamingId(undefined);
    if (!title) return;
    try {
      await renameSession(sessionId, title);
    } catch (cause) {
      setSessionActionError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const runArchive = async (sessionId: string) => {
    setSessionActionError(undefined);
    try {
      await archiveSession(sessionId);
      if (showArchived) void refreshArchived();
    } catch (cause) {
      setSessionActionError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const runRestore = async (sessionId: string) => {
    const item = archived.find((entry) => entry.sessionId === sessionId);
    if (!item) return;
    setSessionActionError(undefined);
    try {
      await unarchiveSession(item);
      setArchived((items) => items.filter((entry) => entry.sessionId !== sessionId));
    } catch (cause) {
      setSessionActionError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const openRewind = async (row: Row) => {
    setRewindTarget(row);
    setRewindPreview(undefined);
    setRewindError(undefined);
    setRewindResult(undefined);
    setRewindLoading(true);
    try {
      setRewindPreview(await previewFileRewind(row));
    } catch (cause) {
      setRewindError(describeRewindError(cause));
    } finally {
      setRewindLoading(false);
    }
  };

  const closeRewind = () => {
    setRewindTarget(undefined);
    setRewindPreview(undefined);
    setRewindError(undefined);
    setRewindResult(undefined);
  };

  const confirmRewind = async () => {
    if (!rewindTarget) return;
    setRewindApplying(true);
    setRewindError(undefined);
    try {
      const result = await applyFileRewind(rewindTarget);
      setRewindPreview(result.preview);
      setRewindResult(
        result.response ||
          (result.applied ? "已回滚本轮文件改动。" : "没有可回滚的文件改动。"),
      );
    } catch (cause) {
      setRewindError(describeRewindError(cause));
    } finally {
      setRewindApplying(false);
    }
  };

  const paletteCommands: PaletteCommand[] = [
    { id: "new-session", label: "新建会话", group: "操作", keywords: "new session", hint: "Ctrl N" },
    {
      id: "toggle-theme",
      label: dark ? "切换到亮色主题" : "切换到暗色主题",
      group: "外观",
      keywords: "theme dark light 主题",
    },
    { id: "tab-chat", label: "回到对话", group: "视图", keywords: "chat 对话" },
    { id: "tab-trace", label: "查看轨迹", group: "视图", keywords: "trace 轨迹" },
    { id: "tab-mcp", label: "打开能力页", group: "视图", keywords: "capabilities mcp skills" },
    { id: "tab-settings", label: "打开设置", group: "视图", keywords: "settings provider 模型" },
    { id: "focus-search", label: "聚焦会话搜索", group: "导航", keywords: "search session 搜索" },
    { id: "help", label: "查看快捷键帮助", group: "帮助", keywords: "shortcut help", hint: "?" },
    ...sessions.slice(0, 8).map((session) => ({
      id: `session:${session.sessionId}`,
      label: `会话：${session.title || "新会话"}`,
      group: "会话",
      keywords: session.title ?? "",
    })),
  ];

  const runCommand = (id: string) => {
    setPaletteOpen(false);
    if (id === "new-session") {
      newSession();
    } else if (id === "toggle-theme") {
      setDark((value) => !value);
    } else if (id === "tab-chat") {
      setTab("chat");
    } else if (id === "tab-trace") {
      setTab("trace");
    } else if (id === "tab-mcp") {
      setTab("mcp");
    } else if (id === "tab-settings") {
      setTab("settings");
    } else if (id === "focus-search") {
      if (window.matchMedia("(max-width: 900px)").matches) setMobileSidebarOpen(true);
      else setCollapsed(false);
      requestAnimationFrame(() => {
        document.querySelector<HTMLInputElement>(".session-search")?.focus();
      });
    } else if (id === "help") {
      setHelpOpen(true);
    } else if (id.startsWith("session:")) {
      void openSession(id.slice("session:".length));
    }
  };

  if (visualRows) {
    return (
      <div className="app perf-mode">
        <main className="main">
          <ChatView rows={visualRows} availability={{}} onRewind={() => undefined} />
        </main>
      </div>
    );
  }

  if (panelsDemo) {
    return (
      <div className="app perf-mode">
        <main className="main">
          <PlanPanel plan={panelsDemo.plan} />
          <ContextPanel info={panelsDemo.context} onClose={() => undefined} />
          <div className="conversation">
            <div className="empty-state">
              <div className="empty-title">面板预览</div>
              <p>计划与上下文面板合成数据。</p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (diffDemo) {
    return (
      <div className="app perf-mode">
        <main className="main">
          <div className="conversation">
            <DiffView display={diffDemo} />
          </div>
        </main>
      </div>
    );
  }

  if (perfRows) {
    return (
      <div className="app perf-mode">
        <main className="main">
          <ChatView rows={perfRows} availability={{}} onRewind={() => undefined} />
        </main>
      </div>
    );
  }

  return (
    <div className={`${collapsed ? "app sidebar-collapsed" : "app"}${mobileSidebarOpen ? " mobile-sidebar-open" : ""}`}>
      <aside className="sidebar" aria-label="会话导航">
        <div className="brand">
          <span className="brand-mark">dc</span>
          <span className="brand-name">dcode</span>
          <button
            className="icon-button"
            aria-label="收起侧边栏"
            onClick={() => {
              if (window.matchMedia("(max-width: 900px)").matches) setMobileSidebarOpen(false);
              else setCollapsed(true);
            }}
          >
            ⟨
          </button>
        </div>

        <button
          className="new-session"
          type="button"
          onClick={() => {
            newSession();
            setMobileSidebarOpen(false);
          }}
        >
          <span>＋</span> 新建会话
          <kbd>Ctrl N</kbd>
        </button>

        <div className="sidebar-section">
          <div className="section-title">工作区</div>
          <div className="workspace-row">
            <span className="workspace-dot" />
            <span>workspace</span>
            <span className="workspace-branch">ZCode</span>
          </div>
        </div>

        <div className="sidebar-section">
          <div className="section-title">
            <span>会话</span>
            <button
              type="button"
              className={showArchived ? "section-action active" : "section-action"}
              onClick={toggleArchived}
            >
              归档{showArchived ? ` (${archived.length})` : ""}
            </button>
          </div>
          <input
            className="session-search"
            value={sessionQuery}
            onChange={(event) => setSessionQuery(event.target.value)}
            placeholder="搜索会话"
            aria-label="搜索会话"
          />
          <ul className="session-list">
            {sessions.length === 0 ? (
              <li className="session-empty">
                {sessionQuery ? "没有匹配的会话" : connected ? "暂无会话" : "连接中…"}
              </li>
            ) : (
              sessions.map((session) => (
                <li
                  key={session.sessionId}
                  className={
                    session.sessionId === view.sessionId ? "session active" : "session"
                  }
                  onClick={() => {
                    openSession(session.sessionId);
                    setMobileSidebarOpen(false);
                  }}
                >
                  <div className="session-row">
                    {renamingId === session.sessionId ? (
                      <input
                        className="session-rename"
                        autoFocus
                        value={renameDraft}
                        aria-label="会话标题"
                        onChange={(event) => setRenameDraft(event.target.value)}
                        onClick={(event) => event.stopPropagation()}
                        onBlur={() => void commitRename(session.sessionId)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void commitRename(session.sessionId);
                          } else if (event.key === "Escape") {
                            setRenamingId(undefined);
                          }
                        }}
                      />
                    ) : (
                      <>
                        <span className="session-title">{session.title || "新会话"}</span>
                        <span className="session-actions">
                          <button
                            type="button"
                            aria-label="重命名会话"
                            title="重命名"
                            onClick={(event) => {
                              event.stopPropagation();
                              startRename(session);
                            }}
                          >
                            ✎
                          </button>
                          {session.sessionId !== view.sessionId ? (
                            <button
                              type="button"
                              aria-label="归档会话"
                              title="归档"
                              onClick={(event) => {
                                event.stopPropagation();
                                void runArchive(session.sessionId);
                              }}
                            >
                              ⌫
                            </button>
                          ) : null}
                        </span>
                      </>
                    )}
                  </div>
                  <span className="session-time">
                    {formatRelativeTime(session.lastActivityAt)}
                  </span>
                </li>
              ))
            )}
          </ul>

          {showArchived ? (
            <div className="archived-block">
              <div className="section-title">
                <span>已归档</span>
                <span>{archivedLoading ? "加载中…" : archived.length}</span>
              </div>
              <ul className="session-list archived">
                {archivedFiltered.map((item) => (
                  <li key={item.sessionId} className="session">
                    <div className="session-row">
                      <span className="session-title">{item.title}</span>
                      <button
                        type="button"
                        className="restore-button"
                        onClick={() => void runRestore(item.sessionId)}
                      >
                        恢复
                      </button>
                    </div>
                    <span className="session-time">{formatRelativeTime(item.updatedAt)}</span>
                  </li>
                ))}
                {!archivedLoading && archivedFiltered.length === 0 ? (
                  <li className="session-empty">没有归档会话</li>
                ) : null}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="sidebar-footer">
          <button
            className="footer-button"
            type="button"
            onClick={() => {
              setTab("mcp");
              setMobileSidebarOpen(false);
            }}
          >
            插件
          </button>
          <button
            className={tab === "settings" ? "footer-button active" : "footer-button"}
            type="button"
            onClick={() => {
              setTab("settings");
              setMobileSidebarOpen(false);
            }}
          >
            设置
          </button>
        </div>
      </aside>

      {mobileSidebarOpen ? (
        <div className="mobile-sidebar-backdrop" onClick={() => setMobileSidebarOpen(false)} />
      ) : null}

      <main className="main">
        <header className="topbar">
          <button
            className="icon-button sidebar-toggle"
            aria-label="展开侧边栏"
            onClick={() => {
              if (window.matchMedia("(max-width: 900px)").matches) setMobileSidebarOpen(true);
              else setCollapsed(false);
            }}
          >
            ☰
          </button>
          <div className="title-block">
            <h1>{title}</h1>
            <span className="subtitle">
              workspace · {model} ·{" "}
              <span className={`conn-state ${status}`}>
                {status === "connected"
                  ? "已连接"
                  : status === "reconnecting"
                    ? reconnectLabel(reconnect)
                    : status === "connecting"
                      ? "连接中"
                      : status === "closed"
                        ? "已关闭"
                        : "错误"}
              </span>
            </span>
          </div>
          <nav className="view-tabs" aria-label="会话视图">
            <button
              className={tab === "chat" ? "view-tab active" : "view-tab"}
              onClick={() => setTab("chat")}
            >
              对话
            </button>
            <button
              className={tab === "trace" ? "view-tab active" : "view-tab"}
              onClick={() => setTab("trace")}
            >
              轨迹
            </button>
            <button
              className={tab === "mcp" ? "view-tab active" : "view-tab"}
              onClick={() => setTab("mcp")}
            >
              能力
            </button>
          </nav>
          <div className="topbar-actions">
            <button
              className="icon-button"
              aria-label="切换主题"
              onClick={() => setDark((value) => !value)}
            >
              {dark ? "☀" : "◐"}
            </button>
            <button className="icon-button" aria-label="更多操作">
              ⋯
            </button>
          </div>
        </header>

        {sessionActionError || sendError || (status === "error" && error) ? (
          <div className="error-banner" role="alert">
            {sessionActionError ?? sendError ?? error}
          </div>
        ) : null}

        {status === "reconnecting" ? (
          <div className="reconnect-banner" role="status">
            连接中断，正在重连
            {reconnect ? `（${reconnect.attempt}/${reconnect.maxAttempts}）` : ""}…
            {error ? <span className="reconnect-reason">{error}</span> : null}
          </div>
        ) : null}

        {permission ? (
          <ApprovalPanel interaction={permission} onResolve={resolveInteraction} />
        ) : null}

        {view.plan ? <PlanPanel plan={view.plan} /> : null}

        {rewindTarget ? (
          <RewindPanel
            target={rewindTarget}
            preview={rewindPreview}
            loading={rewindLoading}
            applying={rewindApplying}
            error={rewindError}
            result={rewindResult}
            onClose={closeRewind}
            onConfirm={() => void confirmRewind()}
          />
        ) : null}

        {showContext ? (
          <ContextPanel info={contextInfo} onClose={() => setShowContext(false)} />
        ) : null}

        {tab === "chat" ? (
          <ChatView
            rows={rows}
            availability={view.availability}
            onRewind={(row) => void openRewind(row)}
          />
        ) : tab === "trace" ? (
          <TraceView rows={rows} />
        ) : tab === "settings" ? (
          <SettingsView
            settings={providerSettings}
            loading={providerSettingsLoading}
            error={providerSettingsError}
            onRefresh={() => void refreshProviderSettings()}
            onCreate={createProvider}
            onSave={saveProvider}
          />
        ) : (
          <CapabilitiesView
            items={mcpServers}
            loading={mcpLoading}
            error={mcpError}
            onRefresh={() => void refreshMcp()}
            observedTools={observedMcpTools}
            skills={skills}
            skillsLoading={skillsLoading}
            skillsError={skillsError}
            onRefreshSkills={() => void refreshSkills()}
            commands={commands}
            commandsLoading={commandsLoading}
            commandsError={commandsError}
            onRefreshCommands={() => void refreshCommands()}
            onUseCommand={(name) => {
              setDraft(`/${name} `);
              setTab("chat");
            }}
          />
        )}

        {tab !== "settings" ? (
          <Composer
            draft={draft}
            setDraft={setDraft}
            disabled={!connected || sending}
            running={running}
            providers={view.providers}
            config={view.config}
            model={model}
            onSwitchModel={switchModel}
            onKeyDown={onComposerKeyDown}
            onSend={() => void submit()}
            onStop={stop}
          />
        ) : null}

        <footer className="statusbar" aria-label="会话统计">
          <span className="status-turns">{turns} 轮</span>
          <span className="status-rows">{rows.length} 行</span>
          {subagentTotal > 0 ? (
            <span className="status-subagents">
              子 Agent {subagents.running} 运行 / {subagents.ended} 结束
            </span>
          ) : null}
          <span className="status-tokens">{formatTokens(output)} tok</span>
          <button
            type="button"
            className={`context-button ${contextInfo.level}`}
            title="查看上下文用量明细"
            onClick={() => setShowContext((value) => !value)}
          >
            上下文 {max > 0 ? formatPercent(used, max) : "—"}
            {contextInfo.level !== "ok" ? " ⚠" : ""}
          </button>
          <span className="statusbar-spacer" />
          <span className="status-context-numbers">
            {max > 0 ? `${formatTokens(used)} / ${formatTokens(max)}` : "无上下文数据"}
          </span>
        </footer>
      </main>

      {paletteOpen ? (
        <CommandPalette
          commands={paletteCommands}
          onRun={runCommand}
          onClose={() => setPaletteOpen(false)}
        />
      ) : null}
      {helpOpen ? <ShortcutHelp onClose={() => setHelpOpen(false)} /> : null}
    </div>
  );
}

type TurnControl = { action: "expand" | "collapse"; nonce: number };

function ChatView({
  rows,
  availability,
  onRewind,
}: {
  rows: Row[];
  availability: Record<string, any>;
  onRewind: (row: Row) => void;
}) {
  const [turnControl, setTurnControl] = useState<TurnControl>({ action: "expand", nonce: 0 });
  const { leading, turns } = splitTurns(rows);

  if (rows.length === 0) {
    return (
      <section className="conversation empty" aria-label="对话">
        <div className="empty-state">
          <div className="empty-title">探索未至之境</div>
          <p>输入一条消息，开始使用 ZCode 核心。</p>
        </div>
      </section>
    );
  }

  const controlTurns = (action: TurnControl["action"]) => {
    setTurnControl((current) => ({ action, nonce: current.nonce + 1 }));
  };

  return (
    <section className="conversation" aria-label="对话">
      {turns.length > 0 ? (
        <div className="conversation-toolbar">
          <span>{turns.length} 轮</span>
          <span className="conversation-toolbar-spacer" />
          <button type="button" onClick={() => controlTurns("expand")}>
            展开全部
          </button>
          <button type="button" onClick={() => controlTurns("collapse")}>
            收起全部
          </button>
        </div>
      ) : null}
      {leading.map((row) => (
        <RowView
          key={`${row.kind}-${row.rowId}`}
          row={row}
          availability={availability}
          onRewind={onRewind}
        />
      ))}
      {turns.map((turn) => (
        <TurnBlock
          key={`turn-${turn.header.rowId}`}
          turn={turn}
          availability={availability}
          onRewind={onRewind}
          control={turnControl}
        />
      ))}
    </section>
  );
}

function RowView({
  row,
  availability,
  onRewind,
}: {
  row: Row;
  availability: Record<string, any>;
  onRewind: (row: Row) => void;
}) {
  switch (row.kind) {
    case "userInput":
      return (
        <article className="message user">
          <div className="bubble">{row.text}</div>
        </article>
      );
    case "assistantText":
      return <AssistantMessage row={row} />;
    case "toolCall":
      return <ToolCard row={row} />;
    case "subagent":
      return <SubagentCard row={row} />;
    case "reasoning":
      return (
        <details className="reasoning">
          <summary>思考过程</summary>
          <pre>{row.text}</pre>
        </details>
      );
    case "timelineMarker": {
      const compact = normalizeCompactMarker(row);
      return compact ? <CompactMarkerCard marker={compact} /> : null;
    }
    case "unreadable":
      return <div className="unreadable-row">无法解析的行：{row.sourceKind}</div>;
    default:
      return null;
  }
}

function AssistantMessage({ row }: { row: Row }) {
  const [expanded, setExpanded] = useState(false);
  const text = row.text ?? "";
  const fold = messageFoldMeta(text);
  const folded = fold.long && row.state !== "streaming" && !expanded;
  const source = folded ? fold.preview : text;

  return (
    <article className="message assistant">
      <div className="assistant-text">
        <MarkdownView source={source} />
        {fold.long && row.state !== "streaming" ? (
          <button
            type="button"
            className="message-fold"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded
              ? "收起全文"
              : `展开全文（共 ${fold.chars.toLocaleString("zh-CN")} 字符）`}
          </button>
        ) : null}
        {row.state === "streaming" ? <span className="caret">▍</span> : null}
      </div>
      <MessageActions text={text} />
    </article>
  );
}

function TurnBlock({
  turn,
  availability,
  onRewind,
  control,
}: {
  turn: TurnGroup;
  availability: Record<string, any>;
  onRewind: (row: Row) => void;
  control: TurnControl;
}) {
  const [open, setOpen] = useState(true);
  const [toolsOpen, setToolsOpen] = useState(turn.header.state === "running");

  useEffect(() => {
    if (control.nonce === 0) return;
    const expand = control.action === "expand";
    setOpen(expand);
    setToolsOpen(expand);
  }, [control]);

  const items = groupTurnBody(turn.body);
  const toolCount = turn.body.filter((row) => row.kind === "toolCall").length;

  return (
    <section className={`turn${open ? "" : " is-collapsed"}`}>
      <TurnDivider
        row={turn.header}
        availability={availability}
        onRewind={onRewind}
        open={open}
        onToggle={() => setOpen((value) => !value)}
      />
      {open ? (
        <div className="turn-body">
          {items.map((item) =>
            item.type === "tools" ? (
              <ToolGroup
                key={`tools-${item.rows[0].rowId}`}
                rows={item.rows}
                open={toolsOpen}
                onToggle={() => setToolsOpen((value) => !value)}
              />
            ) : (
              <RowView
                key={`${item.row.kind}-${item.row.rowId}`}
                row={item.row}
                availability={availability}
                onRewind={onRewind}
              />
            ),
          )}
        </div>
      ) : (
        <div className="turn-collapsed">
          已折叠 · {turn.body.length} 条事件
          {toolCount > 0 ? ` · ${toolCount} 个工具调用` : ""}
        </div>
      )}
    </section>
  );
}

function ToolGroup({
  rows,
  open,
  onToggle,
}: {
  rows: Row[];
  open: boolean;
  onToggle: () => void;
}) {
  const summary = summarizeToolRun(rows);
  const names = Array.from(
    new Set(rows.map((row) => row.toolName).filter((name): name is string => Boolean(name))),
  ).slice(0, 3);

  return (
    <div className={`tool-group${open ? " is-open" : ""}`}>
      <button type="button" className="tool-group-head" aria-expanded={open} onClick={onToggle}>
        <span className="tool-group-caret">{open ? "▾" : "▸"}</span>
        <span className="tool-group-title">本轮 {summary.total} 个工具调用</span>
        {names.length > 0 ? <span className="tool-group-names">{names.join(" · ")}</span> : null}
        <span className="tool-group-spacer" />
        {summary.running > 0 ? (
          <span className="tool-group-running">{summary.running} 运行中</span>
        ) : null}
        {summary.failed > 0 ? (
          <span className="tool-group-failed">{summary.failed} 失败</span>
        ) : null}
      </button>
      {open ? (
        <div className="tool-group-body">
          {rows.map((row) => (
            <ToolCard key={`${row.kind}-${row.rowId}`} row={row} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function MessageActions({ text }: { text: string }) {
  return (
    <div className="message-actions">
      <CopyButton text={text} title="复制消息" />
    </div>
  );
}

function TurnDivider({
  row,
  availability,
  onRewind,
  open,
  onToggle,
}: {
  row: Row;
  availability: Record<string, any>;
  onRewind: (row: Row) => void;
  open: boolean;
  onToggle: () => void;
}) {
  const label =
    row.state === "running"
      ? "工作中…"
      : row.state === "failed"
        ? "失败"
        : row.activeMs
          ? `已工作 ${formatDuration(row.activeMs)}`
          : "已完成";
  const eligibility = rewindEligibility(row, availability);
  const files = row.fileChanges;
  return (
    <div className={`turn-divider ${row.state ?? ""}`}>
      <button
        type="button"
        className="turn-toggle"
        aria-expanded={open}
        title={open ? "折叠本轮" : "展开本轮"}
        onClick={onToggle}
      >
        <span className="turn-caret">{open ? "▾" : "▸"}</span>
        <span>{label}</span>
      </button>
      {files ? (
        <span className="turn-files">
          {files.files} 个文件 · +{files.additions} −{files.deletions}
        </span>
      ) : null}
      {eligibility.allowed ? (
        <button
          type="button"
          className="rewind-button"
          title="预览并回滚本轮产生的文件改动"
          onClick={() => onRewind(row)}
        >
          回滚文件
        </button>
      ) : files?.state === "reverted" ? (
        <span className="turn-reverted">已回滚</span>
      ) : null}
    </div>
  );
}

function RewindPanel({
  target,
  preview,
  loading,
  applying,
  error,
  result,
  onClose,
  onConfirm,
}: {
  target: Row;
  preview?: FileRewindPreview;
  loading: boolean;
  applying: boolean;
  error?: string;
  result?: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const summary = preview ? summarizeRewind(preview) : undefined;
  const empty =
    preview &&
    preview.safeFiles.length === 0 &&
    preview.unsafeFiles.length === 0 &&
    preview.ignoredFiles.length === 0;
  const canConfirm = Boolean(preview?.canApply) && !loading && !applying && !result;
  return (
    <section className="rewind-panel" aria-label="文件回滚">
      <div className="rewind-head">
        <span className="rewind-title">回滚本轮文件</span>
        <span className="rewind-target">turn row #{target.rowId}</span>
        <button type="button" className="rewind-close" aria-label="关闭回滚面板" onClick={onClose}>
          ×
        </button>
      </div>

      <div className="rewind-warning">
        将按检查点恢复或删除下列文件；工作区当前内容会被覆盖，操作不可撤销。
      </div>

      {error ? (
        <div className="error-banner" role="alert">
          {error}
        </div>
      ) : null}

      {result ? <div className="rewind-result">{result}</div> : null}

      {loading ? (
        <div className="rewind-empty">正在生成预览…</div>
      ) : preview ? (
        <>
          <div className="rewind-summary">
            <span>安全 {summary?.safe ?? 0}</span>
            <span>冲突 {summary?.unsafe ?? 0}</span>
            <span>忽略 {summary?.ignored ?? 0}</span>
            {summary ? (
              <span>
                恢复 {summary.restores} · 删除 {summary.deletes}
              </span>
            ) : null}
          </div>

          {empty ? <div className="rewind-empty">本轮没有可回滚的文件改动。</div> : null}

          {preview.safeFiles.length > 0 ? (
            <div className="rewind-group">
              <div className="rewind-group-title">将修改的文件</div>
              <ul className="rewind-list">
                {preview.safeFiles.map((file) => (
                  <li key={file.path} className="rewind-file safe">
                    <span className="rewind-action">{rewindActionLabel(file.action)}</span>
                    <span className="rewind-path" title={file.path}>
                      {file.path}
                    </span>
                    <span className="rewind-meta">
                      {file.operationCount} 次操作
                      {file.toolNames.length > 0 ? ` · ${file.toolNames.join(", ")}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {preview.unsafeFiles.length > 0 ? (
            <div className="rewind-group">
              <div className="rewind-group-title">冲突（不会自动改动）</div>
              <ul className="rewind-list">
                {preview.unsafeFiles.map((file) => (
                  <li key={file.path} className="rewind-file unsafe">
                    <span className="rewind-action">冲突</span>
                    <span className="rewind-path" title={file.path}>
                      {file.path}
                    </span>
                    <span className="rewind-meta">
                      {rewindReasonLabel(file.reason)}
                      {file.message ? ` · ${file.message}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {preview.ignoredFiles.length > 0 ? (
            <div className="rewind-group">
              <div className="rewind-group-title">忽略</div>
              <ul className="rewind-list">
                {preview.ignoredFiles.map((file) => (
                  <li key={file.path} className="rewind-file ignored">
                    <span className="rewind-action">忽略</span>
                    <span className="rewind-path" title={file.path}>
                      {file.path}
                    </span>
                    <span className="rewind-meta">{rewindReasonLabel(file.reason)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {!preview.canApply && !empty ? (
            <div className="rewind-blocked">
              存在冲突或当前会话不允许回滚，无法执行。请先处理冲突后重新预览。
            </div>
          ) : null}
        </>
      ) : null}

      <div className="rewind-actions">
        <button type="button" className="rewind-cancel" onClick={onClose}>
          取消
        </button>
        <button
          type="button"
          className="rewind-confirm"
          disabled={!canConfirm}
          onClick={onConfirm}
        >
          {applying
            ? "正在回滚…"
            : result
              ? "已完成"
              : `确认回滚${summary?.safe ? `（${summary.safe} 个）` : ""}`}
        </button>
      </div>
    </section>
  );
}

function SubagentCard({ row }: { row: Row }) {
  const item = normalizeSubagentRow(row);
  const duration = subagentDuration(item);
  const meta = [
    duration,
    item.backgrounded ? "后台运行" : undefined,
    item.childSessionId ? `子会话 ${item.childSessionId}` : undefined,
  ].filter(Boolean);
  return (
    <article
      className={`subagent-card ${item.status}`}
      aria-label={`子 Agent ${item.subagentType}`}
    >
      <div className="subagent-head">
        <span className="subagent-icon">↳</span>
        <span className="subagent-type">{item.subagentType}</span>
        <span className={`subagent-status ${item.status}`}>
          {subagentStatusLabel(item.status)}
        </span>
      </div>
      <div className="subagent-summary">
        {item.summaryText || (item.status === "running" ? "等待子 Agent 输出…" : "没有摘要")}
      </div>
      {meta.length > 0 ? <div className="subagent-meta">{meta.join(" · ")}</div> : null}
    </article>
  );
}

function CompactMarkerCard({ marker }: { marker: CompactMarker }) {
  const tokens =
    marker.tokensBefore !== undefined && marker.tokensAfter !== undefined
      ? `${formatTokens(marker.tokensBefore)} → ${formatTokens(marker.tokensAfter)}`
      : marker.tokensBefore !== undefined
        ? `压缩前 ${formatTokens(marker.tokensBefore)}`
        : "";
  return (
    <div className={`compact-marker ${marker.status}`}>
      <span className="compact-icon">⇣</span>
      <span>
        上下文{compactStatusLabel(marker.status)}（{marker.origin === "manual" ? "手动" : "自动"}）
      </span>
      {tokens ? <span className="compact-tokens">{tokens}</span> : null}
      {marker.saved !== undefined && marker.saved > 0 ? (
        <span className="compact-tokens">释放 {formatTokens(marker.saved)}</span>
      ) : null}
    </div>
  );
}


function ToolCard({ row }: { row: Row }) {
  const status = row.status === "unknown" || row.status === undefined ? "pending" : row.status;
  const [open, setOpen] = useState(status === "error");
  const name = row.toolName ?? "tool";
  const summary = toolSummary(row);
  const args = toolArgsText(row);
  const result = toolResultText(row);
  const duration = toolDurationMs(row);
  const diff =
    row.output?.display?.kind === "file_diff" ? row.output.display : undefined;

  return (
    <article className="tool-card" aria-label={`工具调用 ${name}`}>
      <button
        className="tool-head"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="tool-icon">⌘</span>
        <span className="tool-name">{name}</span>
        {summary ? (
          <span className="tool-args" title={summary}>
            {summary}
          </span>
        ) : (
          <span className="tool-args" />
        )}
        <span className={`tool-state ${status}`}>{toolStatusLabel(status)}</span>
        {duration !== undefined ? (
          <span className="tool-duration">{formatDuration(duration)}</span>
        ) : null}
        <span className="tool-chevron">{open ? "▾" : "▸"}</span>
      </button>
      {open ? (
        <div className="tool-body">
          <div className="tool-label">参数</div>
          <pre className="tool-args-body">{args}</pre>
          {diff ? (
            <DiffView display={diff} />
          ) : result ? (
            <>
              <div className="tool-label">结果</div>
              <pre className="tool-result">{result}</pre>
            </>
          ) : (
            <div className="tool-label">运行中…</div>
          )}
        </div>
      ) : null}
    </article>
  );
}

function TraceView({ rows }: { rows: Row[] }) {
  const [query, setQuery] = useState("");
  const filtered = rows.filter((row) => {
    if (!query.trim()) return true;
    const haystack = `${kindLabel(row.kind)} ${rowSummary(row)} ${rowDetail(row)}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });
  return (
    <section className="trace" aria-label="轨迹">
      <div className="trace-toolbar">
        <span>时长</span>
        <span>轮次</span>
        <span>调用</span>
        <input
          aria-label="搜索轨迹"
          placeholder="搜索轨迹"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <ol className="trace-list">
        {filtered.map((row) => (
          <li key={`${row.kind}-${row.rowId}`} className="trace-row">
            <span className={`trace-kind kind-${row.kind}`}>{kindLabel(row.kind)}</span>
            <span className="trace-label">{rowSummary(row)}</span>
            <span className="trace-detail">{rowDetail(row)}</span>
          </li>
        ))}
        {filtered.length === 0 ? <li className="trace-row">没有匹配的轨迹事件</li> : null}
      </ol>
    </section>
  );
}

function kindLabel(kind: string): string {
  const labels: Record<string, string> = {
    turnHeader: "轮次",
    userInput: "用户",
    assistantText: "助手",
    reasoning: "思考",
    toolCall: "工具",
    subagent: "子代理",
    hookInvocation: "Hook",
    timelineMarker: "标记",
    unreadable: "未知",
  };
  return labels[kind] ?? kind;
}

function rowSummary(row: Row): string {
  switch (row.kind) {
    case "userInput":
    case "assistantText":
    case "reasoning":
      return String(row.text ?? "").slice(0, 160);
    case "toolCall":
      return `${row.toolName ?? "tool"} ${row.inputText ?? ""}`.slice(0, 160);
    case "subagent":
      return `${row.subagentType ?? "subagent"} ${row.summaryText ?? ""}`.slice(0, 160);
    case "timelineMarker":
      return row.marker?.type === "compact"
        ? `上下文压缩 · ${row.marker.status ?? ""}`
        : String(row.marker?.type ?? "marker");
    case "turnHeader":
      return `turn ${row.rowId} · ${row.state ?? ""}`;
    default:
      return String(row.rowId);
  }
}

function rowDetail(row: Row): string {
  if (row.kind === "toolCall") return String(row.status ?? "");
  if (row.kind === "subagent") return String(row.status ?? "");
  if (row.kind === "timelineMarker") return String(row.marker?.status ?? "");
  if (row.kind === "turnHeader" && row.activeMs) return formatDuration(row.activeMs);
  if (row.kind === "assistantText") return String(row.state ?? "");
  return "";
}

function ApprovalPanel({
  interaction,
  onResolve,
}: {
  interaction: any;
  onResolve: (interactionId: string, optionId: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState<string>();
  const payload = interaction.payload ?? {};
  const options = payload.options ?? [];
  const risk = approvalRisk(payload);
  const allowRef = useRef<HTMLButtonElement>(null);
  const denyRef = useRef<HTMLButtonElement>(null);

  const choose = async (optionId: string) => {
    if (busy) return;
    setBusy(optionId);
    try {
      await onResolve(interaction.interactionId, optionId);
    } finally {
      setBusy(undefined);
    }
  };

  useEffect(() => {
    const target =
      risk.level === "high" ? denyRef.current ?? allowRef.current : allowRef.current ?? denyRef.current;
    target?.focus({ preventScroll: true });
  }, [interaction.interactionId, risk.level]);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (busy) return;
      if (document.querySelector(".modal-backdrop")) return;
      const target = event.target as HTMLElement | null;
      const typing = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable),
      );
      const action = approvalShortcut({
        key: event.key,
        shiftKey: event.shiftKey,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        repeat: event.repeat,
        typing,
      });
      if (!action) return;
      const option = options.find((item: any) => item.kind === action);
      if (!option) return;
      event.preventDefault();
      void choose(option.optionId);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const shortcutFor = (kind: string): string | undefined => {
    if (kind === "allowOnce") return "A";
    if (kind === "allowAlways") return "⇧A";
    if (kind === "deny") return "D";
    return undefined;
  };

  return (
    <section className="approval" aria-label="权限审批">
      <div className="approval-head">
        <span className="approval-badge">需要确认</span>
        <span className="approval-tool">{payload.toolName ?? "tool"}</span>
      </div>
      <div className={`approval-risk ${risk.level}`}>
        <span className="approval-risk-dot" />
        <span>{risk.reason}</span>
      </div>
      <div className="approval-summary">
        {payload.summary ?? "Agent 请求执行一个操作，请确认是否允许。"}
      </div>
      <div className="approval-options">
        {options.map((option: any) => {
          const shortcut = shortcutFor(option.kind);
          return (
            <button
              key={option.optionId}
              ref={
                option.kind === "allowOnce"
                  ? allowRef
                  : option.kind === "deny"
                    ? denyRef
                    : undefined
              }
              className={`approval-option ${option.kind ?? ""}`}
              disabled={Boolean(busy)}
              aria-keyshortcuts={
                shortcut === "⇧A" ? "Shift+A" : shortcut
              }
              onClick={() => void choose(option.optionId)}
            >
              {busy === option.optionId ? "处理中…" : option.label}
              {shortcut ? <kbd>{shortcut}</kbd> : null}
            </button>
          );
        })}
        {options.length === 0 ? <span className="approval-summary">没有可用的审批选项。</span> : null}
      </div>
      <div className="approval-hint">
        A 允许一次 · Shift+A 总是允许 · D 拒绝；输入框内不触发快捷键
      </div>
    </section>
  );
}


function mcpStatusLabel(status: string): string {
  switch (status) {
    case "connected":
      return "已连接";
    case "connecting":
      return "连接中";
    case "pending":
      return "等待";
    case "failed":
      return "失败";
    case "disconnected":
      return "未连接";
    default:
      return status;
  }
}

function CapabilitiesView({
  items,
  loading,
  error,
  onRefresh,
  observedTools,
  skills,
  skillsLoading,
  skillsError,
  onRefreshSkills,
  commands,
  commandsLoading,
  commandsError,
  onRefreshCommands,
  onUseCommand,
}: {
  items: McpServerItem[];
  loading: boolean;
  error?: string;
  onRefresh: () => void;
  observedTools: ObservedMcpTool[];
  skills: SkillItem[];
  skillsLoading: boolean;
  skillsError?: string;
  onRefreshSkills: () => void;
  commands: CommandItem[];
  commandsLoading: boolean;
  commandsError?: string;
  onRefreshCommands: () => void;
  onUseCommand: (name: string) => void;
}) {
  const summary = summarizeMcp(items);
  const skillSummary = summarizeCapabilities(skills);
  const commandSummary = summarizeCapabilities(commands);
  return (
    <section className="capabilities-view" aria-label="能力">
      <div className="cap-section">
        <div className="mcp-toolbar">
          <span className="mcp-title">MCP 服务器</span>
          <span className="mcp-summary">
            {summary.total} 个 · {summary.connected} 已连接 · {summary.tools} 个工具
          </span>
          <button className="mcp-refresh" type="button" onClick={onRefresh} disabled={loading}>
            {loading ? "连接中…" : "刷新"}
          </button>
        </div>

        {error ? (
          <div className="error-banner" role="alert">
            {error}
          </div>
        ) : null}

        {loading && items.length === 0 ? (
          <div className="mcp-empty">正在连接 MCP 服务器…</div>
        ) : items.length === 0 ? (
          <div className="mcp-empty">未发现 MCP 服务器。</div>
        ) : (
          <ul className="mcp-list">
            {items.map((item) => {
              const updated = Date.parse(item.updatedAt ?? "");
              return (
                <li key={item.name} className={`mcp-item ${item.status}`}>
                  <span className="mcp-dot" />
                  <div className="mcp-main">
                    <div className="mcp-name-row">
                      <span className="mcp-name">{item.label}</span>
                      <span className="mcp-raw">{item.name}</span>
                    </div>
                    <div className="mcp-meta">
                      {item.transport} · {item.toolCount} 个工具
                      {item.protocolEra ? ` · ${item.protocolEra}` : ""}
                      {Number.isFinite(updated) ? ` · ${formatRelativeTime(updated)}` : ""}
                    </div>
                    {item.error ? <div className="mcp-error">{item.error}</div> : null}
                  </div>
                  <span className={`mcp-status ${item.status}`}>
                    {mcpStatusLabel(item.status)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {items.length > 0 ? (
          <div className="cap-desc">
            工具数来自 MCP 服务器清单；实际可调用工具以当前会话为准。
          </div>
        ) : null}

        <div className="mcp-trace">
          <div className="mcp-toolbar">
            <span className="mcp-title">已观察到的 MCP 调用</span>
            <span className="mcp-summary">
              {observedTools.length} 个工具 · 来自当前会话
            </span>
          </div>
          {observedTools.length === 0 ? (
            <div className="cap-desc">
              当前会话尚未观察到 MCP 工具调用。核心未提供完整工具清单接口，这里只展示实际发生过的调用。
            </div>
          ) : (
            <ul className="mcp-list">
              {observedTools.map((tool) => (
                <li key={tool.name} className="mcp-item connected">
                  <span className="mcp-dot" />
                  <div className="mcp-main">
                    <div className="mcp-name-row">
                      <span className="mcp-name">{tool.name}</span>
                      <span className="mcp-raw">
                        {tool.server} · {tool.tool}
                      </span>
                    </div>
                    <div className="mcp-meta">
                      {tool.calls} 次调用 · 成功 {tool.success}
                      {tool.failed > 0 ? ` · 失败 ${tool.failed}` : ""}
                    </div>
                  </div>
                  <span className={`mcp-status ${tool.lastStatus}`}>
                    {mcpToolStatusLabel(tool.lastStatus)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="cap-section">
        <div className="mcp-toolbar">
          <span className="mcp-title">Skills</span>
          <span className="mcp-summary">
            {skillSummary.total} 个 · {skillSummary.enabled} 启用 · 自动匹配
          </span>
          <button
            className="mcp-refresh"
            type="button"
            onClick={onRefreshSkills}
            disabled={skillsLoading}
          >
            {skillsLoading ? "加载中…" : "刷新"}
          </button>
        </div>

        {skillsError ? (
          <div className="error-banner" role="alert">
            {skillsError}
          </div>
        ) : null}

        {skillsLoading && skills.length === 0 ? (
          <div className="mcp-empty">正在加载 Skills…</div>
        ) : skills.length === 0 ? (
          <div className="mcp-empty">未发现 Skills。</div>
        ) : (
          <ul className="mcp-list">
            {skills.map((skill) => (
              <li
                key={skill.id}
                className={`mcp-item ${skill.enabled ? "connected" : "disconnected"}`}
              >
                <span className="mcp-dot" />
                <div className="mcp-main">
                  <div className="mcp-name-row">
                    <span className="mcp-name">{skill.name}</span>
                    <span className="mcp-raw">
                      {skill.scope}
                      {skill.pluginName ? ` · ${skill.pluginName}` : ""}
                    </span>
                  </div>
                  {skill.description ? <div className="cap-desc">{skill.description}</div> : null}
                </div>
                <span
                  className={`mcp-status ${skill.enabled ? "connected" : "disconnected"}`}
                >
                  {skill.enabled ? "启用" : "停用"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="cap-section">
        <div className="mcp-toolbar">
          <span className="mcp-title">Commands</span>
          <span className="mcp-summary">
            {commandSummary.total} 个 · {commandSummary.enabled} 启用 · 输入 /name 填入
          </span>
          <button
            className="mcp-refresh"
            type="button"
            onClick={onRefreshCommands}
            disabled={commandsLoading}
          >
            {commandsLoading ? "加载中…" : "刷新"}
          </button>
        </div>

        {commandsError ? (
          <div className="error-banner" role="alert">
            {commandsError}
          </div>
        ) : null}

        {commandsLoading && commands.length === 0 ? (
          <div className="mcp-empty">正在加载 Commands…</div>
        ) : commands.length === 0 ? (
          <div className="mcp-empty">未发现 Commands。</div>
        ) : (
          <ul className="mcp-list">
            {commands.map((command) => (
              <li
                key={command.id}
                className={`mcp-item ${command.enabled ? "connected" : "disconnected"}`}
              >
                <span className="mcp-dot" />
                <div className="mcp-main">
                  <div className="mcp-name-row">
                    <span className="mcp-name">/{command.name}</span>
                    <span className="mcp-raw">
                      {command.source} · {command.scope}
                      {command.pluginName ? ` · ${command.pluginName}` : ""}
                    </span>
                  </div>
                  {command.description ? (
                    <div className="cap-desc">{command.description}</div>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="restore-button"
                  title="填入输入框"
                  onClick={() => onUseCommand(command.name)}
                >
                  填入
                </button>
                <span
                  className={`mcp-status ${command.enabled ? "connected" : "disconnected"}`}
                >
                  {command.enabled ? "启用" : "停用"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function SettingsView({
  settings,
  loading,
  error,
  onRefresh,
  onCreate,
  onSave,
}: {
  settings?: ProviderSettingsView;
  loading: boolean;
  error?: string;
  onRefresh: () => void;
  onCreate: (input: {
    templateId: string;
    providerName?: string;
    initialConfig: Record<string, any>;
  }) => Promise<void>;
  onSave: (
    providerId: string,
    config: Record<string, any>,
    metadata?: { providerName?: string; templateId?: string; enabled?: boolean },
  ) => Promise<void>;
}) {
  const providers = settings?.providers ?? [];
  const templates = settings?.providerTemplates ?? [];
  const personalProviders = providers.filter((provider) => {
    const kind = providerKind(provider);
    return kind === "template" || kind === "custom";
  });
  const configured = personalProviders.filter((provider) => providerKeyConfigured(provider)).length;
  return (
    <section className="settings-view" aria-label="设置">
      <div className="settings-section">
        <div className="settings-toolbar">
          <span className="settings-title">模型 Provider</span>
          <span className="settings-summary">
            {providers.length} 个 · {configured} 个个人 Key 已配置
          </span>
          <button className="mcp-refresh" type="button" onClick={onRefresh} disabled={loading}>
            {loading ? "加载中…" : "刷新"}
          </button>
        </div>
        <div className="settings-note">
          API Key 只保存在本机 gitignored 数据目录。保存后如果模型下拉未更新，请重启 dcode
          Server。
        </div>
        {error ? (
          <div className="error-banner" role="alert">
            {error}
          </div>
        ) : null}
        {loading && providers.length === 0 ? (
          <div className="mcp-empty">正在加载 Provider 配置…</div>
        ) : providers.length === 0 ? (
          <div className="mcp-empty">还没有配置 Provider，使用下方表单添加。</div>
        ) : (
          <ul className="provider-list">
            {providers.map((provider) => {
              const kind = providerKind(provider);
              const keyed = providerKeyConfigured(provider);
              const account = accountStatusLabel(provider.accountState);
              const models = providerModelNames(provider);
              const kindLabel =
                kind === "account"
                  ? "账户登录"
                  : kind === "template"
                    ? `模板 ${provider.templateId}`
                    : kind === "custom"
                      ? "个人自定义"
                      : "内置";
              return (
                <li key={provider.providerId} className="provider-item">
                  <div className="provider-head">
                    <span className="provider-name">{provider.providerName}</span>
                    <span className="provider-template">{kindLabel}</span>
                    {kind === "account" && account ? (
                      <span
                        className={`mcp-status ${provider.accountState?.availability === "available" ? "connected" : "failed"}`}
                      >
                        {account}
                      </span>
                    ) : null}
                    {kind !== "account" && kind !== "builtin" ? (
                      <span className={`mcp-status ${keyed ? "connected" : "failed"}`}>
                        {keyed ? "Key 已配置" : "Key 未配置"}
                      </span>
                    ) : null}
                    {!provider.executable ? (
                      <span className="mcp-status failed">不可执行</span>
                    ) : null}
                  </div>
                  <div className="provider-meta">
                    {providerModelTotal(provider)} 个模型
                    {models.length > 0 ? ` · ${models.join(", ")}` : ""}
                    {providerModelTotal(provider) > models.length ? " …" : ""}
                  </div>
                  {provider.issues?.length ? (
                    <ul className="provider-issues">
                      {provider.issues.map((issue, index) => (
                        <li key={`${issue.path ?? "issue"}-${index}`}>
                          {issue.path ? `${issue.path}: ` : ""}
                          {issue.message}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {kind === "template" || kind === "custom" ? (
                    <ProviderEditor provider={provider} onSave={onSave} />
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <ProviderCreateForm templates={templates} onCreate={onCreate} />
      <AboutPanel />
      <DiagnosticsPanel />
    </section>
  );
}

function ProviderEditor({
  provider,
  onSave,
}: {
  provider: any;
  onSave: (
    providerId: string,
    config: Record<string, any>,
    metadata?: { providerName?: string; templateId?: string; enabled?: boolean },
  ) => Promise<void>;
}) {
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const config = buildProviderOverlay(provider, { apiKey, baseUrl });
      await onSave(provider.providerId, config, {
        providerName: provider.providerName,
        templateId: provider.templateId,
        enabled: provider.enabled,
      });
      setApiKey("");
      setBaseUrl("");
      setNotice("已保存；如模型下拉未更新请重启 Server。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="provider-editor">
      <summary>更新 Key / Base URL</summary>
      <form onSubmit={(event) => void submit(event)}>
        <label>
          <span>新 API Key（留空保留原值）</span>
          <input
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </label>
        <label>
          <span>Base URL（留空保留原值）</span>
          <input
            type="text"
            value={baseUrl}
            placeholder={provider?.effectiveConfig?.api?.baseUrl ?? ""}
            onChange={(event) => setBaseUrl(event.target.value)}
          />
        </label>
        {error ? <div className="provider-form-error">{error}</div> : null}
        {notice ? <div className="provider-form-notice">{notice}</div> : null}
        <button type="submit" className="restore-button" disabled={busy}>
          {busy ? "保存中…" : "保存"}
        </button>
      </form>
    </details>
  );
}

function ProviderCreateForm({
  templates,
  onCreate,
}: {
  templates: readonly any[];
  onCreate: (input: {
    templateId: string;
    providerName?: string;
    initialConfig: Record<string, any>;
  }) => Promise<void>;
}) {
  const [templateId, setTemplateId] = useState("");
  const [providerName, setProviderName] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  useEffect(() => {
    if (!templateId && templates.length > 0) setTemplateId(templates[0].templateId);
  }, [templateId, templates]);

  const template = templates.find((item: any) => item.templateId === templateId);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const initialConfig = buildNewProviderConfig(template, { apiKey, baseUrl });
      await onCreate({
        templateId,
        ...(providerName.trim() ? { providerName: providerName.trim() } : {}),
        initialConfig,
      });
      setApiKey("");
      setBaseUrl("");
      setProviderName("");
      setNotice("已创建 Provider；如模型下拉未更新请重启 Server。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="settings-section">
      <div className="settings-toolbar">
        <span className="settings-title">添加 Provider（内置模板）</span>
        <span className="settings-summary">只需要模板 + API Key</span>
      </div>
      <form className="provider-create" onSubmit={(event) => void submit(event)}>
        <label>
          <span>模板</span>
          <select
            value={templateId}
            onChange={(event) => setTemplateId(event.target.value)}
            disabled={templates.length === 0}
          >
            {templates.map((item: any) => (
              <option key={item.templateId} value={item.templateId}>
                {providerTemplateLabel(item)} ({item.templateId})
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>名称（可选）</span>
          <input
            type="text"
            value={providerName}
            onChange={(event) => setProviderName(event.target.value)}
          />
        </label>
        <label>
          <span>API Key</span>
          <input
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </label>
        <label>
          <span>Base URL（可选）</span>
          <input
            type="text"
            value={baseUrl}
            placeholder={template?.config?.api?.baseUrl ?? "覆盖模板 Base URL"}
            onChange={(event) => setBaseUrl(event.target.value)}
          />
        </label>
        {error ? <div className="provider-form-error">{error}</div> : null}
        {notice ? <div className="provider-form-notice">{notice}</div> : null}
        <button
          type="submit"
          className="rewind-confirm"
          disabled={busy || !templateId || !apiKey.trim()}
        >
          {busy ? "创建中…" : "添加 Provider"}
        </button>
      </form>
    </div>
  );
}

function Composer({
  draft,
  setDraft,
  disabled,
  running,
  providers,
  config,
  model,
  onSwitchModel,
  onKeyDown,
  onSend,
  onStop,
}: {
  draft: string;
  setDraft: (value: string) => void;
  disabled: boolean;
  running: boolean;
  providers: any[];
  config: any;
  model: string;
  onSwitchModel: (providerId: string, modelId: string) => Promise<void>;
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  onSend: () => void;
  onStop: () => void;
}) {
  return (
    <section className="composer" aria-label="输入区">
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder="发消息或创建任务，/ 调用指令，@ 文件或对话"
        rows={2}
      />
      <div className="composer-actions">
        <button className="composer-button" type="button">
          ＋
        </button>
        <span className="access-mode">工作区内修改</span>
        <span className="composer-spacer" />
        {providers.length > 0 ? (
          <select
            className="model-select"
            aria-label="选择模型"
            value={`${config?.modelSelection?.providerId ?? config?.provider ?? ""}/${
              config?.modelSelection?.modelId ?? config?.model ?? ""
            }`}
            onChange={(event) => {
              const [providerId, modelId] = event.target.value.split("/");
              if (providerId && modelId) {
                void onSwitchModel(providerId, modelId).catch(() => undefined);
              }
            }}
          >
            <option value="">选择模型</option>
            {providers.map((provider: any) => (
              <optgroup
                key={provider.providerId}
                label={provider.providerName ?? provider.providerId}
              >
                {(provider.models ?? []).map((item: any) => (
                  <option
                    key={`${provider.providerId}/${item.modelId}`}
                    value={`${provider.providerId}/${item.modelId}`}
                  >
                    {item.modelId}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        ) : (
          <span className="model-pill">{model}</span>
        )}
        {running ? (
          <button className="send-button stop" type="button" aria-label="停止" onClick={onStop}>
            ■
          </button>
        ) : (
          <button
            className="send-button"
            type="button"
            disabled={disabled || draft.trim().length === 0}
            aria-label="发送消息"
            onClick={onSend}
          >
            ↑
          </button>
        )}
      </div>
    </section>
  );
}
