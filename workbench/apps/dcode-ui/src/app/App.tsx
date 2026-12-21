import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type RefObject } from "react";
import { formatDuration, formatRelativeTime, formatTokens } from "../lib/format";
import { CopyButton } from "../components/CopyButton";
import { MarkdownView } from "../markdown/MarkdownView";
import { messageFoldMeta } from "../markdown/messageFold";
import { PlanPanel } from "./PlanPanel";
import { ContextMeterButton, ContextPopover } from "./ContextPopover";
import { SessionInsightsPopover } from "./SessionInsightsPopover";
import { TaskDock } from "./TaskDock";
import { ContextTimelineView } from "./ContextTimelineView";
import { ModelMenu } from "./ModelMenu";
import { ModeMenu } from "./ModeMenu";
import { ComposerStatsDock } from "./ComposerStatsDock";
import {
  COMPOSER_COMMAND_MENU_ID,
  ComposerCommandMenu,
  composerCommandOptionId,
} from "./ComposerCommandMenu";
import {
  buildComposerCommandGroups,
  defaultComposerSelection,
  detectSlashTrigger,
  filterComposerCommandGroups,
  flattenComposerCommands,
  insertComposerCommand,
  isComposingKeyboardEvent,
  shouldSubmitOnEnter,
  type SlashTrigger,
} from "./composerCommands";
import { StatusbarPreview } from "./StatusbarPreview";
import {
  accessModeInfo,
  normalizeAccessMode,
  readPreferredAccessMode,
  savePreferredAccessMode,
  type AccessMode,
} from "./accessModes";
import { CommandPalette } from "./CommandPalette";
import { ShortcutHelp } from "./ShortcutHelp";
import { Sidebar } from "./Sidebar";
import { SettingsPanel } from "./SettingsPanel";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Toast } from "../components/Toast";
import { Icon } from "../components/Icon";
import type { CommandItem as PaletteCommand } from "./commands";
import { loadLayout, saveLayout, type LayoutView } from "./layout";
import type { PanelsFixture } from "./panelsFixture";
import { useZCodeSession } from "./useZCodeSession";
import { DiffView } from "./DiffView";
import type { FileDiffDisplay } from "./diff";
import type { Row, ServerClockView } from "../zcode/rows";
import { unmatchedBackgroundWorks } from "../zcode/toolActivity";
import type {
  BackgroundBashOutput,
  BackgroundWorkSummary,
} from "@zcode/shared/zcode-protocol-v4";
import { summarizeMcp, type McpServerItem } from "../zcode/mcp";
import {
  collectObservedMcpTools,
  mcpToolStatusLabel,
  type ObservedMcpTool,
} from "../zcode/mcpTools";
import { excludeArchivedSessions, filterSessions } from "../zcode/sessions";
import {
  groupTurnBody,
  splitTurns,
  type TurnGroup,
} from "../zcode/turns";
import { ToolCard, ToolGroup, type ToolActions, type ToolControl } from "./ToolCall";
import { StandaloneBackgroundBashTasks } from "./BackgroundBashTasks";
import { ReasoningMessage } from "./ReasoningMessage";
import { approvalRisk, approvalShortcut } from "../zcode/approvals";
import {
  firstBlockingInteraction,
  permissionOptions,
  type InteractionAnswer,
} from "./interactionModel";
import { UserInputPanel } from "./UserInputPanel";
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
  subagentItems,
  subagentDuration,
  subagentStatusLabel,
} from "../zcode/subagents";
import { mergeInsightTodos } from "../zcode/sessionInsights";
import {
  DEMO_INSIGHTS,
  DEMO_INSIGHTS_CONTEXT,
  DEMO_INSIGHTS_NOW,
  DEMO_WORKSPACE_LABEL,
  DEMO_WORKSPACE_PATH,
  DEMO_SUBAGENTS,
} from "./sessionInsightsFixture";
import {
  compactStatusLabel,
  normalizeCompactMarker,
  normalizeContextUsage,
  type CompactMarker,
  type ContextInfo,
} from "../zcode/context";
import { connectionStatusView } from "../zcode/connectionStatus";
import { useDelayedFlag } from "./useDelayedFlag";
import { FOLLOW_THRESHOLD, isNearBottom, scrollMetrics, shouldOfferJump } from "./scrollFollow";
import { workspaceKey } from "../zcode/workspaces";
import { uiStorage } from "../zcode/storage";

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
    cancelBackgroundWork,
    readBackgroundBashOutput,
    newSession,
    openSession,
    switchModel,
    switchMode,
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
    agents,
    agentsError,
    workspaceSlashCommands,
    composerCatalogLoading,
    renameSession,
    archiveSession,
    unarchiveSession,
    archivedSessions,
    archivedLoading,
    archivedError,
    refreshArchivedSessions,
    previewFileRewind,
    applyFileRewind,
    providerSettings,
    providerSettingsLoading,
    providerSettingsError,
    refreshProviderSettings,
    insights,
    insightsLoading,
    insightsError,
    refreshInsights,
    lastRequestMetrics,
    createProvider,
    createCustomProvider,
    addProviderModel,
    saveProviderModel,
    deleteProviderModel,
    setProviderModelEnabled,
    deleteProvider,
    testProviderModel,
    saveProvider,
    sessionError,
    sessionBootstrapping,
    retrySession,
    workspaces,
    workspacePath,
    workspaceBusy,
    addWorkspace,
    listDirectory,
    getSystemInfo,
    removeWorkspace,
    renameWorkspace,
    switchWorkspace,
  } = useZCodeSession();
  const [tab, setTab] = useState<View>(() => loadLayout(uiStorage).tab);
  const [collapsed, setCollapsed] = useState(() => loadLayout(uiStorage).collapsed);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState<string>();
  const [sending, setSending] = useState(false);
  const [followRequest, setFollowRequest] = useState(0);
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashTrigger, setSlashTrigger] = useState<SlashTrigger>();
  const [slashIndex, setSlashIndex] = useState(0);
  const composerRef = useRef<HTMLElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const composingRef = useRef(false);
  const composerCatalog = useMemo(
    () =>
      buildComposerCommandGroups({
        builtin: workspaceSlashCommands,
        commands,
        skills,
        agents,
      }),
    [agents, commands, skills, workspaceSlashCommands],
  );
  const slashGroups = useMemo(
    () =>
      slashOpen && slashTrigger
        ? filterComposerCommandGroups(composerCatalog, slashTrigger.query)
        : [],
    [composerCatalog, slashOpen, slashTrigger],
  );
  const slashItems = useMemo(() => flattenComposerCommands(slashGroups), [slashGroups]);

  useEffect(() => {
    if (!slashOpen) return;
    setSlashIndex((current) => Math.min(current, Math.max(0, slashItems.length - 1)));
  }, [slashItems.length, slashOpen]);

  const initialConnectingVisible = useDelayedFlag(status === "connecting", 1200);
  const connectionView = connectionStatusView(status, {
    reconnect,
    initialConnectingVisible,
  });
  const [sessionQuery, setSessionQuery] = useState("");
  const [renamingId, setRenamingId] = useState<string>();
  const [renameDraft, setRenameDraft] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [pendingNewSessionPath, setPendingNewSessionPath] = useState<string>();
  const [archiveTarget, setArchiveTarget] = useState<any>();
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" }>();
  const [sessionActionError, setSessionActionError] = useState<string>();
  const [rewindTarget, setRewindTarget] = useState<Row>();
  const [rewindPreview, setRewindPreview] = useState<FileRewindPreview>();
  const [rewindLoading, setRewindLoading] = useState(false);
  const [rewindApplying, setRewindApplying] = useState(false);
  const [rewindError, setRewindError] = useState<string>();
  const [rewindResult, setRewindResult] = useState<string>();
  const [showContext, setShowContext] = useState(false);
  const [insightsFocus, setInsightsFocus] = useState<"environment" | "context" | "subagents">("context");
  const [contextDemo, setContextDemo] = useState<ContextInfo>();
  const [timelineDemo, setTimelineDemo] = useState(false);
  const [tasksDemo, setTasksDemo] = useState(false);
  const [modelDemo, setModelDemo] = useState(false);
  const [modeDemo, setModeDemo] = useState(false);
  const contextAnchorRef = useRef<HTMLButtonElement | null>(null);
  const [perfRows, setPerfRows] = useState<Row[]>();
  const [diffDemo, setDiffDemo] = useState<FileDiffDisplay>();
  const [panelsDemo, setPanelsDemo] = useState<PanelsFixture>();
  const [visualRows, setVisualRows] = useState<Row[]>();
  const [visualBackgroundWorks, setVisualBackgroundWorks] = useState<BackgroundWorkSummary[]>();
  const [visualBackgroundOutput, setVisualBackgroundOutput] = useState<BackgroundBashOutput>();
  const [visualNow, setVisualNow] = useState<number>();
  const [visualUsage, setVisualUsage] = useState<Record<string, any>>();
  const [visualStatusbarOnly, setVisualStatusbarOnly] = useState(false);
  const [visualStatusbarMeta, setVisualStatusbarMeta] = useState<Record<string, any>>();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [dark, setDark] = useState(() => {
    try {
      return uiStorage.getItem("dcode-theme") === "dark";
    } catch {
      return false;
    }
  });

  const rows = view.rows;
  const allSessions = excludeArchivedSessions(
    [...(view.sessions ?? [])].sort(
      (a, b) => (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0),
    ),
    archivedSessions,
  );
  const sessions = filterSessions(allSessions, sessionQuery);
  const archivedFiltered = filterSessions(archivedSessions, sessionQuery);
  const currentSession = allSessions.find((session) => session.sessionId === view.sessionId);
  const title = view.meta?.title || currentSession?.title || "新会话";
  const currentIsArchived = archivedSessions.some((session) => session.sessionId === view.sessionId);
  const sidebarSessions =
    view.sessionId &&
    !currentIsArchived &&
    !sessions.some((session) => session.sessionId === view.sessionId) &&
    (!sessionQuery || title.toLowerCase().includes(sessionQuery.trim().toLowerCase()))
      ? [{ sessionId: view.sessionId, title, lastActivityAt: Date.now() }, ...sessions]
      : sessions;
  const workspaceLabel =
    workspaces.find((entry) => workspaceKey(entry.path) === workspaceKey(workspacePath ?? ""))
      ?.label ?? "workspace";
  const model =
    view.config?.model ?? view.config?.modelSelection?.modelId ?? "未选择模型";
  const contextInfo = contextDemo ?? normalizeContextUsage(view.usage);
  const subagentList = useMemo(
    () => subagentItems(insights?.subagentSnapshot ?? view.subagents, rows),
    [insights?.subagentSnapshot, rows, view.subagents],
  );
  const headerSubagents = contextDemo ? DEMO_SUBAGENTS : subagentList;
  const runningHeaderSubagents = headerSubagents.filter((item) => item.status === "running").length;
  const todos = mergeInsightTodos(view.plan, insights?.todos ?? []);
  const panelInsights = contextDemo ? DEMO_INSIGHTS : insights;
  const panelSubagents = contextDemo ? DEMO_SUBAGENTS : subagentList;
  const observedMcpTools = collectObservedMcpTools(rows);
  const running = view.control?.phase === "running";
  const connected = status === "connected";
  const sessionSnapshotReady = Boolean(view.sessionId && view.logEpoch);
  const closeToast = useCallback(() => setToast(undefined), []);
  const notify = useCallback(
    (message: string, tone: "success" | "error" = "success") => setToast({ message, tone }),
    [],
  );
  const openInsights = useCallback(
    (section: "environment" | "context" | "subagents" = "context") => {
      setInsightsFocus(section);
      setShowContext(true);
      if (!insights || insightsError) void refreshInsights();
    },
    [insights, insightsError, refreshInsights],
  );
  const interaction = firstBlockingInteraction(view.pendingInteractions);
  const interactionId = interaction?.interactionId;
  const interactionKind = interaction?.payload?.kind ?? interaction?.kind;
  const activeMode = normalizeAccessMode(view.config?.mode);

  useEffect(() => {
    if (!interactionId) return;
    // 阻塞交互必须优先于移动侧边栏/上下文浮层；否则窄屏下侧边栏会盖住批准按钮。
    setMobileSidebarOpen(false);
    setShowContext(false);
  }, [interactionId]);

  const changeAccessMode = useCallback(
    async (next: AccessMode) => {
      await switchMode(next);
      savePreferredAccessMode(uiStorage, workspacePath, next);
    },
    [switchMode, workspacePath],
  );

  /**
   * Create a session and restore the workspace's last accepted mode only when
   * the core snapshot did not already inherit it. createSession() waits for the
   * current subscription's first snapshot, so the mode command never races the
   * CAS watermark and an already-correct mode becomes a no-op.
   */
  const startNewSession = useCallback(async () => {
    setSendError(undefined);
    const created = await newSession();
    if (!created) return;
    const preferred = readPreferredAccessMode(uiStorage, workspacePath);
    if (!preferred || preferred === "build") return;
    try {
      await switchMode(preferred);
    } catch (cause) {
      setSendError(
        `新会话未能恢复${accessModeInfo(preferred).label}：${
          cause instanceof Error ? cause.message : String(cause)
        }`,
      );
    }
  }, [newSession, switchMode, workspacePath]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    // Theme colors must land in the same painted frame; without this the
    // per-element color transitions briefly show light surfaces in dark mode.
    root.classList.add("theme-switching");
    root.dataset.theme = dark ? "dark" : "light";
    window.dcodeDesktop?.setThemeSource?.(dark ? "dark" : "light");
    try {
      uiStorage.setItem("dcode-theme", dark ? "dark" : "light");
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

      if (event.ctrlKey && !event.altKey && !event.metaKey && event.key === ",") {
        event.preventDefault();
        setTab("settings");
        return;
      }

      if (event.ctrlKey && !event.altKey && !event.metaKey && event.key.toLowerCase() === "b") {
        event.preventDefault();
        if (window.matchMedia("(max-width: 900px)").matches) setMobileSidebarOpen((value) => !value);
        else setCollapsed((value) => !value);
        return;
      }

      if (event.ctrlKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        setTab("chat");
        void startNewSession();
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
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [startNewSession, paletteOpen, helpOpen]);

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
    if (params.get("popover") === "context" || params.get("popover") === "subagents") {
      if (!cancelled) {
        setContextDemo(DEMO_INSIGHTS_CONTEXT);
        setInsightsFocus(params.get("popover") === "subagents" ? "subagents" : "context");
        setShowContext(true);
      }
    }
    if (params.get("popover") === "model") {
      setModelDemo(true);
    }
    if (params.get("popover") === "mode") {
      setModeDemo(true);
    }
    const visualMode = params.get("visual");
    if (visualMode === "timeline") setTimelineDemo(true);
    if (visualMode === "tasks") setTasksDemo(true);
    if (visualMode === "1" || visualMode === "tools" || visualMode === "tool-liveness" || visualMode === "tool-background" || visualMode === "tool-error" || visualMode === "leading-tools" || visualMode === "reasoning" || visualMode === "statusbar" || visualMode === "statusbar-running") {
      void import("./visualFixture").then(
        ({ makeVisualRows, makeToolProcessRows, makeToolLivenessRows, makeToolErrorRows, makeLeadingToolRows, makeReasoningRows, makeStatusbarFixture, makeToolBackgroundWorks, DEMO_BACKGROUND_OUTPUT, DEMO_VISUAL_USAGE, DEMO_TOOL_NOW }) => {
          if (cancelled) return;
          if (visualMode === "statusbar" || visualMode === "statusbar-running") {
            const fixture = makeStatusbarFixture(visualMode === "statusbar-running");
            setVisualRows(fixture.rows);
            setVisualUsage(fixture.usage);
            setVisualStatusbarOnly(true);
            setVisualStatusbarMeta(fixture);
            return;
          }
          setVisualRows(
            visualMode === "tool-liveness" || visualMode === "tool-background"
              ? makeToolLivenessRows()
              : visualMode === "tools"
              ? makeToolProcessRows()
              : visualMode === "tool-error"
                ? makeToolErrorRows()
                : visualMode === "leading-tools"
                  ? makeLeadingToolRows()
                  : visualMode === "reasoning"
                    ? makeReasoningRows()
                    : makeVisualRows(),
          );
          setVisualUsage(DEMO_VISUAL_USAGE);
          if (visualMode === "tools" || visualMode === "tool-liveness" || visualMode === "tool-background") {
            setVisualNow(DEMO_TOOL_NOW);
          }
          if (visualMode === "tool-liveness" || visualMode === "tool-background") {
            setVisualBackgroundWorks(
              visualMode === "tool-background" ? makeToolBackgroundWorks() : [],
            );
            setVisualBackgroundOutput(
              visualMode === "tool-background" ? DEMO_BACKGROUND_OUTPUT : undefined,
            );
          }
        },
      );
    }
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (perfRows || diffDemo || panelsDemo || visualRows) return;
    saveLayout(uiStorage, { collapsed, tab });
  }, [collapsed, tab, perfRows, diffDemo, panelsDemo, visualRows]);

  useEffect(() => {
    if (tab === "settings" && showContext) setShowContext(false);
  }, [tab, showContext]);

  useEffect(() => {
    if (tab === "mcp" && connected) {
      void refreshMcp();
      void refreshSkills();
      void refreshCommands();
    }
  }, [tab, connected, refreshMcp, refreshSkills, refreshCommands]);

  useEffect(() => {
    if (tab === "context" && !insights && !insightsLoading) void refreshInsights();
  }, [tab, insights, insightsLoading, refreshInsights]);

  useEffect(() => {
    // Provider settings are read-only w.r.t. the session. Keep them available
    // even while the transport reconnects, so a missing Provider never hides
    // the very screen needed to add one.
    if (tab === "settings" && status !== "connecting") void refreshProviderSettings();
  }, [tab, status, refreshProviderSettings]);
  useEffect(() => {
    if (!pendingNewSessionPath) return;
    if (status === "error") {
      setPendingNewSessionPath(undefined);
      return;
    }
    if (
      status === "connected" &&
      workspacePath &&
      workspaceKey(workspacePath) === workspaceKey(pendingNewSessionPath)
    ) {
      setPendingNewSessionPath(undefined);
      setTab("chat");
      void startNewSession();
    }
  }, [pendingNewSessionPath, status, workspacePath, startNewSession]);

  const submit = async () => {
    const text = draft.trim();
    if (!text || !connected || sending) return;
    setDraft("");
    setSlashOpen(false);
    setSlashTrigger(undefined);
    setFollowRequest((current) => current + 1);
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

  const updateSlashState = (value: string, caret: number) => {
    const trigger = detectSlashTrigger(value, caret);
    if (!trigger) {
      setSlashOpen(false);
      setSlashTrigger(undefined);
      return;
    }
    setSlashTrigger(trigger);
    const groups = filterComposerCommandGroups(composerCatalog, trigger.query);
    setSlashIndex(defaultComposerSelection(groups, trigger.query));
    setSlashOpen(true);
  };

  const onComposerChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    const value = event.target.value;
    setDraft(value);
    updateSlashState(value, event.target.selectionStart ?? value.length);
  };

  const selectSlashItem = (index: number) => {
    const item = slashItems[index];
    if (!item || !slashTrigger) return;
    const next = insertComposerCommand(draft, slashTrigger, item.insert);
    setDraft(next.draft);
    setSlashOpen(false);
    setSlashTrigger(undefined);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(next.caret, next.caret);
    });
  };

  const onComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashOpen && !composingRef.current && !isComposingKeyboardEvent(event.nativeEvent)) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSlashIndex((current) =>
          slashItems.length === 0 ? 0 : (current + 1) % slashItems.length,
        );
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSlashIndex((current) =>
          slashItems.length === 0 ? 0 : (current - 1 + slashItems.length) % slashItems.length,
        );
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        if (slashItems.length > 0) selectSlashItem(slashIndex);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setSlashOpen(false);
        setSlashTrigger(undefined);
        return;
      }
    }
    if (shouldSubmitOnEnter(event.nativeEvent, slashOpen)) {
      event.preventDefault();
      void submit();
    }
  };

  const toggleArchived = () => {
    const next = !showArchived;
    setShowArchived(next);
    if (next) void refreshArchivedSessions();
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
      notify("已重命名会话");
    } catch (cause) {
      setSessionActionError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const runArchive = async (session: any) => {
    const isActive = session.sessionId === view.sessionId;
    setSessionActionError(undefined);
    setArchiveBusy(true);
    try {
      if (isActive && running) await stop();
      await archiveSession(session.sessionId);
      if (isActive) {
        const next = allSessions.find((item) => item.sessionId !== session.sessionId);
        if (next) await openSession(next.sessionId);
        else void startNewSession();
      }
      notify(`已归档「${session.title || "新会话"}」`);
    } catch (cause) {
      setSessionActionError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setArchiveBusy(false);
      setArchiveTarget(undefined);
    }
  };

  const requestArchive = (session: any) => {
    if (session.sessionId === view.sessionId && running) {
      setArchiveTarget(session);
      return;
    }
    void runArchive(session);
  };

  const addWorkspaceWithNotice = async (path: string, label?: string) => {
    await addWorkspace(path, label);
    notify("已添加并切换工作区");
  };

  const removeWorkspaceWithNotice = (path: string) => {
    removeWorkspace(path);
    notify("已移除工作区");
  };

  const renameWorkspaceWithNotice = (path: string, label: string) => {
    renameWorkspace(path, label);
    notify("已重命名工作区");
  };

  const newSessionInWorkspace = (path: string) => {
    if (workspacePath && workspaceKey(path) === workspaceKey(workspacePath)) {
      void startNewSession();
      return;
    }
    setPendingNewSessionPath(path);
    switchWorkspace(path);
  };

  const runRestore = async (sessionId: string) => {
    const item = archivedSessions.find((entry) => entry.sessionId === sessionId);
    if (!item) return;
    setSessionActionError(undefined);
    try {
      await unarchiveSession(item);
      notify("已恢复会话");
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
    { id: "tab-settings", label: "打开设置", group: "视图", keywords: "settings provider 模型", hint: "Ctrl ," },
    {
      id: "toggle-sidebar",
      label: collapsed ? "展开侧边栏" : "折叠侧边栏",
      group: "视图",
      keywords: "sidebar 侧栏",
      hint: "Ctrl B",
    },
    ...workspaces.map((entry) => ({
      id: `workspace:${entry.path}`,
      label: `切换到工作区：${entry.label}`,
      group: "工作区",
      keywords: entry.path,
    })),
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
      setTab("chat");
      void startNewSession();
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
    } else if (id === "toggle-sidebar") {
      if (window.matchMedia("(max-width: 900px)").matches) setMobileSidebarOpen((value) => !value);
      else setCollapsed((value) => !value);
    } else if (id.startsWith("workspace:")) {
      switchWorkspace(id.slice("workspace:".length));
    } else if (id === "focus-search") {
      if (window.matchMedia("(max-width: 900px)").matches) setMobileSidebarOpen(true);
      else setCollapsed(false);
      requestAnimationFrame(() => {
        document.querySelector<HTMLInputElement>(".session-search")?.focus();
      });
    } else if (id === "help") {
      setHelpOpen(true);
    } else if (id.startsWith("session:")) {
      setTab("chat");
      void openSession(id.slice("session:".length));
    }
  };

  if (visualRows) {
    return (
      <div className="app perf-mode">
        <main className="main">
          {visualStatusbarOnly ? <div className="conversation" aria-hidden="true" /> : <ChatView rows={visualRows} availability={{}} onRewind={() => undefined} backgroundWorks={visualBackgroundWorks} fixedNow={visualNow} toolActions={visualBackgroundWorks ? { connected: true, onStop: async () => undefined, ...(visualBackgroundOutput ? { onReadBackgroundOutput: async () => visualBackgroundOutput, onCancelBackground: async () => undefined } : {}) } : {}} />}
          <StatusbarPreview rows={visualRows} usage={visualUsage ?? {}} {...visualStatusbarMeta} />
        </main>
      </div>
    );
  }

  if (timelineDemo) {
    return (
      <div className="app perf-mode">
        <main className="main">
          <ContextTimelineView
            insights={DEMO_INSIGHTS}
            loading={false}
            error={undefined}
            now={DEMO_INSIGHTS_NOW}
            onRetry={() => undefined}
          />
        </main>
      </div>
    );
  }

  if (tasksDemo) {
    return (
      <div className="app perf-mode">
        <main className="main">
          <div className="conversation" aria-hidden="true" />
          <TaskDock todos={DEMO_INSIGHTS.todos} />
        </main>
      </div>
    );
  }

  if (panelsDemo) {
    return (
      <div className="app perf-mode">
        <main className="main">
          <PlanPanel
            plan={panelsDemo.plan}
            initialExpanded={
              new URLSearchParams(window.location.search).get("expanded") === "1"
            }
          />
          <ContextPopover info={panelsDemo.context} inline />
          <div className="conversation">
            <div className="empty-state">
              <div className="empty-title">面板预览</div>
              <p>计划与上下文浮层合成数据。</p>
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
    <div
      className={`${collapsed ? "app sidebar-collapsed" : "app"}${mobileSidebarOpen ? " mobile-sidebar-open" : ""}`}
      data-session-state={
        sessionBootstrapping || (view.sessionId && !sessionSnapshotReady)
          ? "loading"
          : sessionError
            ? "error"
            : sessionSnapshotReady
              ? "ready"
              : "idle"
      }
    >
      <Sidebar
        workspaces={workspaces}
        activeWorkspacePath={workspacePath}
        connectionStatus={status}
        workspaceBusy={workspaceBusy}
        sessions={sidebarSessions}
        archived={archivedFiltered}
        archivedLoading={archivedLoading}
        showArchived={showArchived}
        sessionQuery={sessionQuery}
        activeSessionId={view.sessionId}
        activeRunning={running}
        renamingId={renamingId}
        renameDraft={renameDraft}
        activeView={tab === "settings" ? "settings" : tab === "mcp" ? "plugins" : undefined}
        onQueryChange={setSessionQuery}
        onToggleArchived={toggleArchived}
        onOpenSession={(sessionId) => {
          setTab("chat");
          openSession(sessionId);
        }}
        onNewSession={() => {
          setTab("chat");
          void startNewSession();
        }}
        onNewSessionInWorkspace={newSessionInWorkspace}
        onArchive={requestArchive}
        onRestore={(sessionId) => void runRestore(sessionId)}
        onStartRename={startRename}
        onRenameDraftChange={setRenameDraft}
        onCommitRename={(sessionId) => void commitRename(sessionId)}
        onCancelRename={() => setRenamingId(undefined)}
        onSwitchWorkspace={switchWorkspace}
        onAddWorkspace={addWorkspaceWithNotice}
        listDirectory={listDirectory}
        getSystemInfo={getSystemInfo}
        onRemoveWorkspace={removeWorkspaceWithNotice}
        onRenameWorkspace={renameWorkspaceWithNotice}
        notify={notify}
        onOpenPlugins={() => {
          setTab("mcp");
          setMobileSidebarOpen(false);
        }}
        onOpenSettings={() => {
          setTab("settings");
          setMobileSidebarOpen(false);
        }}
        onCollapse={() => {
          if (window.matchMedia("(max-width: 900px)").matches) setMobileSidebarOpen(false);
          else setCollapsed(true);
        }}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div
        className="mobile-sidebar-backdrop"
        data-open={mobileSidebarOpen ? "true" : "false"}
        aria-hidden="true"
        onClick={() => setMobileSidebarOpen(false)}
      />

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
            <Icon name="panel-left" />
          </button>
          <div className="title-block">
            <h1>{tab === "settings" ? "设置" : title}</h1>
            <span className="subtitle">
              {tab === "settings" ? (
                "模型连接 · 运行信息 · 诊断"
              ) : (
                <>
                  {workspaceLabel} · {model}
                  {connectionView ? (
                    <>
                      {" · "}
                      {connectionView.connected ? (
                        <span
                          className="conn-state connected"
                          title={connectionView.label}
                          aria-label={connectionView.label}
                        >
                          <span className="conn-dot" aria-hidden="true" />
                          <span className="sr-only">{connectionView.label}</span>
                        </span>
                      ) : (
                        <span className={`conn-state ${connectionView.tone}`} role="status">
                          {connectionView.label}
                        </span>
                      )}
                    </>
                  ) : null}
                </>
              )}
            </span>
          </div>
          {tab !== "settings" ? (
            <nav
              className="view-tabs"
              aria-label="会话视图"
              data-active-index={{ chat: 0, trace: 1, context: 2, mcp: 3 }[tab] ?? 0}
            >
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
                className={tab === "context" ? "view-tab active" : "view-tab"}
                onClick={() => setTab("context")}
              >
                上下文
              </button>
              <button
                className={tab === "mcp" ? "view-tab active" : "view-tab"}
                onClick={() => setTab("mcp")}
              >
                能力
              </button>
            </nav>
          ) : null}
          <div className="topbar-actions">
            {tab !== "settings" && headerSubagents.length > 0 ? (
              <button
                type="button"
                className={`subagent-entry${runningHeaderSubagents > 0 ? " running" : ""}`}
                aria-label={`子智能体 ${runningHeaderSubagents > 0 ? runningHeaderSubagents : headerSubagents.length}`}
                aria-haspopup="dialog"
                aria-expanded={showContext && insightsFocus === "subagents"}
                title="查看子智能体"
                onClick={() => openInsights("subagents")}
              >
                <Icon name="agents" size={16} />
                <span className="subagent-entry-title">子智能体</span>
                <span className="subagent-entry-count">
                  {runningHeaderSubagents > 0 ? runningHeaderSubagents : headerSubagents.length}
                </span>
              </button>
            ) : null}
            {tab === "settings" ? (
              <button
                type="button"
                className="button settings-back"
                onClick={() => setTab("chat")}
              >
                <Icon name="chevron-right" size={14} />
                返回对话
              </button>
            ) : null}
            <button
              className="icon-button"
              aria-label={dark ? "切换到浅色主题" : "切换到深色主题"}
              onClick={() => setDark((value) => !value)}
            >
              <Icon name={dark ? "sun" : "moon"} />
            </button>
          </div>
        </header>

        {sessionActionError || archivedError || sendError || (status === "error" && error) ? (
          <div className="error-banner" role="alert">
            {sessionActionError ?? sendError ?? archivedError ?? error}
          </div>
        ) : null}

        {status === "reconnecting" ? (
          <div className="reconnect-banner" role="status">
            连接中断，正在重连
            {reconnect ? `（${reconnect.attempt}/${reconnect.maxAttempts}）` : ""}…
            {error ? <span className="reconnect-reason">{error}</span> : null}
          </div>
        ) : null}

        {connected && !view.sessionId && tab !== "settings" ? (
          <div className="session-cta" role="status">
            <div className="session-cta-text">
              <strong>
                {sessionBootstrapping
                  ? "正在启动会话…"
                  : (view.providers?.length ?? 0) === 0
                    ? "还没有可用的模型 Provider"
                    : "会话尚未就绪"}
              </strong>
              <p>
                {sessionBootstrapping
                  ? "本地服务已连接，正在恢复模型与工作区状态。"
                  : sessionError ??
                    ((view.providers?.length ?? 0) === 0
                      ? "配置一个 Provider 和至少一个模型后，即可创建会话并开始对话。"
                      : "已有可用的模型，但创建会话失败；可重试，或检查 Provider 配置。")}
              </p>
            </div>
            <div className="session-cta-actions">
              {sessionBootstrapping ? (
                <button type="button" className="button" disabled>
                  正在启动…
                </button>
              ) : (
                <>
                  <button type="button" className="button primary" onClick={() => setTab("settings")}>
                    配置 Provider
                  </button>
                  {(view.providers?.length ?? 0) > 0 ? (
                    <button type="button" className="button" onClick={() => void retrySession()}>
                      重试创建会话
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </div>
        ) : null}

        {interaction && interactionKind === "permission" ? (
          <ApprovalPanel
            key={interaction.interactionId}
            interaction={interaction}
            onResolve={resolveInteraction}
          />
        ) : null}
        {interaction && interactionKind === "userInput" ? (
          <UserInputPanel
            key={interaction.interactionId}
            interaction={interaction}
            onResolve={resolveInteraction}
          />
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

        {tab === "chat" ? (
          <ChatView
            key={view.sessionId}
            rows={rows}
            availability={view.availability}
            backgroundWorks={view.backgroundWorks}
            serverClock={view.serverClock}
            toolActions={{
              onStop: stop,
              onCancelBackground: cancelBackgroundWork,
              onReadBackgroundOutput: readBackgroundBashOutput,
              connected,
            }}
            onRewind={(row) => void openRewind(row)}
            sessionId={view.sessionId}
            followRequest={followRequest}
          />
        ) : tab === "trace" ? (
          <TraceView rows={rows} />
        ) : tab === "context" ? (
          <ContextTimelineView
            insights={insights}
            loading={insightsLoading}
            error={insightsError}
            onRetry={() => void refreshInsights()}
          />
        ) : tab === "settings" ? (
          <SettingsPanel
            settings={providerSettings}
            loading={providerSettingsLoading}
            error={providerSettingsError}
            onRefresh={() => void refreshProviderSettings()}
            onCreate={createProvider}
            onCreateCustom={createCustomProvider}
            onSave={saveProvider}
            onAddModel={addProviderModel}
            onSaveModel={saveProviderModel}
            onDeleteModel={deleteProviderModel}
            onSetModelEnabled={setProviderModelEnabled}
            onDeleteProvider={deleteProvider}
            onTestModel={testProviderModel}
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
          <>
            <TaskDock todos={todos} />
            <Composer
              draft={draft}
              sectionRef={composerRef}
              textareaRef={textareaRef}
              onChange={onComposerChange}
              onCompositionStart={() => {
                composingRef.current = true;
              }}
              onCompositionEnd={() => {
                composingRef.current = false;
              }}
              slashOpen={slashOpen}
              slashActiveId={
                slashOpen && slashItems.length > 0 ? composerCommandOptionId(slashIndex) : undefined
              }
              disabled={!connected || sending || !sessionSnapshotReady}
              running={running}
              providers={view.providers}
              config={view.config}
              model={model}
              mode={activeMode}
              autoOpenMode={modeDemo}
              onSwitchMode={changeAccessMode}
              onSwitchModel={switchModel}
              autoOpenModel={modelDemo}
              onKeyDown={onComposerKeyDown}
              onSend={() => void submit()}
              onStop={() =>
                void stop().catch((cause: unknown) => {
                  setSendError(cause instanceof Error ? cause.message : String(cause));
                })
              }
            />
            {slashOpen ? (
              <ComposerCommandMenu
                anchorRef={composerRef}
                groups={slashGroups}
                selectedIndex={slashIndex}
                query={slashTrigger?.query ?? ""}
                loading={composerCatalogLoading}
                error={commandsError || agentsError || skillsError}
                onHover={setSlashIndex}
                onSelect={selectSlashItem}
                onClose={() => {
                  setSlashOpen(false);
                  setSlashTrigger(undefined);
                }}
              />
            ) : null}
          </>
        ) : null}

        {tab !== "settings" ? <footer className="statusbar" aria-label="会话统计">
          <ComposerStatsDock
            key={view.sessionId}
            view={view}
            connected={connected}
            showSubagents={false}
            requestMetrics={lastRequestMetrics}
          />
          <span className="statusbar-spacer" />
          <ContextMeterButton
            info={contextInfo}
            open={showContext}
            onToggle={() => (showContext ? setShowContext(false) : openInsights("context"))}
            buttonRef={contextAnchorRef}
          />
        </footer> : null}
      </main>

      {showContext ? (
        <SessionInsightsPopover
          info={contextInfo}
          insights={panelInsights}
          insightsLoading={contextDemo ? false : insightsLoading}
          insightsError={contextDemo ? undefined : insightsError}
          subagents={panelSubagents}
          workspaceLabel={contextDemo ? DEMO_WORKSPACE_LABEL : workspaceLabel}
          workspacePath={contextDemo ? DEMO_WORKSPACE_PATH : workspacePath ?? ""}
          anchorRef={contextAnchorRef}
          onClose={() => setShowContext(false)}
          onOpenTimeline={() => {
            setShowContext(false);
            setTab("context");
          }}
          onOpenSubagent={(childSessionId) => {
            setShowContext(false);
            openSession(childSessionId);
          }}
          onRetry={() => void refreshInsights()}
          focusSection={insightsFocus}
          now={contextDemo ? DEMO_INSIGHTS_NOW : undefined}
        />
      ) : null}
      {toast ? <Toast message={toast.message} tone={toast.tone} onClose={closeToast} /> : null}
      {archiveTarget ? (
        <ConfirmDialog
          title="停止并归档这个会话？"
          description={`“${archiveTarget.title || "新会话"}”正在运行。归档会先请求停止当前轮次；之后可在“已归档”中恢复。`}
          confirmLabel="停止并归档"
          danger
          busy={archiveBusy}
          onCancel={() => setArchiveTarget(undefined)}
          onConfirm={() => void runArchive(archiveTarget)}
        />
      ) : null}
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

function toolRowsActive(rows: Row[]): boolean {
  return rows.some((row) =>
    ["running", "inputStreaming", "resultPending"].includes(row.status),
  );
}

/**
 * Pin a scroll container to its floor. `content-visibility: auto` estimates
 * unrendered turns with `contain-intrinsic-size`; assigning scrollTop once can
 * land short because the last turn grows after it renders. Re-pin for a few
 * frames so the honest floor is reached, and let the caller cancel on unmount.
 */
function pinToBottom(element: HTMLElement): () => void {
  let frame = 0;
  let handle = 0;
  const settle = () => {
    // A reader who scrolled away during the settle window owns the viewport.
    // Programmatic pins always leave the container at its (estimated) floor.
    const floor = element.scrollHeight - element.clientHeight;
    if (floor - element.scrollTop > FOLLOW_THRESHOLD) return;
    element.scrollTop = element.scrollHeight;
    frame += 1;
    if (frame < 4) handle = requestAnimationFrame(settle);
  };
  handle = requestAnimationFrame(settle);
  return () => cancelAnimationFrame(handle);
}

function ChatView({
  rows,
  availability,
  backgroundWorks = [],
  serverClock,
  toolActions = {},
  fixedNow,
  onRewind,
  sessionId,
  followRequest,
}: {
  rows: Row[];
  availability: Record<string, any>;
  backgroundWorks?: readonly BackgroundWorkSummary[];
  serverClock?: ServerClockView;
  toolActions?: ToolActions;
  fixedNow?: number;
  onRewind: (row: Row) => void;
  sessionId?: string;
  followRequest?: number;
}) {
  const [toolControl, setToolControl] = useState<ToolControl>({
    action: "expand",
    nonce: 0,
    targetIds: [],
  });
  const conversationRef = useRef<HTMLElement>(null);
  const [following, setFollowing] = useState(true);
  const [offerJump, setOfferJump] = useState(false);
  const { leading, turns } = splitTurns(rows);
  const leadingItems = groupTurnBody(leading);
  const leadingToolGroupIds = leadingItems.flatMap((item) =>
    item.type === "tools" ? [item.rows[0].rowId] : [],
  );
  const leadingToolGroupKey = leadingToolGroupIds.join(",");
  const [leadingToolGroupOpen, setLeadingToolGroupOpen] = useState<Record<number, boolean>>({});
  const toolGroupCount =
    leadingToolGroupIds.length +
    turns.reduce(
      (count, turn) =>
        count + groupTurnBody(turn.body).filter((item) => item.type === "tools").length,
      0,
    );
  const sessionBackgroundWorks = unmatchedBackgroundWorks(rows, backgroundWorks);

  useEffect(() => {
    if (toolControl.nonce === 0) return;
    const targets = new Set(toolControl.targetIds);
    const targeted = leadingToolGroupIds.filter((id) => targets.has(id));
    if (targeted.length === 0) return;
    const expand = toolControl.action === "expand";
    setLeadingToolGroupOpen((current) => {
      let changed = false;
      const next = { ...current };
      for (const id of targeted) {
        if (next[id] !== expand) {
          next[id] = expand;
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [toolControl, leadingToolGroupKey]);

  const jumpToBottom = () => {
    const element = conversationRef.current;
    if (!element) return;
    setFollowing(true);
    setOfferJump(false);
    element.scrollTop = element.scrollHeight;
    pinToBottom(element);
  };

  useLayoutEffect(() => {
    const element = conversationRef.current;
    if (!element) return;
    if (following) {
      element.scrollTop = element.scrollHeight;
      setOfferJump(shouldOfferJump(scrollMetrics(element)));
      return pinToBottom(element);
    }
    setOfferJump(shouldOfferJump(scrollMetrics(element)));
    return undefined;
  }, [rows, following]);

  useEffect(() => {
    const element = conversationRef.current;
    if (!element) return;
    setFollowing(true);
    setOfferJump(false);
    element.scrollTop = element.scrollHeight;
    return pinToBottom(element);
  }, [sessionId]);

  useEffect(() => {
    if (!followRequest) return;
    jumpToBottom();
  }, [followRequest]);

  const handleConversationScroll = () => {
    const element = conversationRef.current;
    if (!element) return;
    const metrics = scrollMetrics(element);
    setFollowing(isNearBottom(metrics));
    setOfferJump(shouldOfferJump(metrics));
  };

  if (rows.length === 0) {
    return (
      <section className="conversation empty" aria-label="对话">
        {sessionBackgroundWorks.some((work) => work.kind === "bash") ? (
          <StandaloneBackgroundBashTasks
            works={sessionBackgroundWorks}
            serverClock={serverClock}
            fixedNow={fixedNow}
            connected={toolActions.connected !== false}
            onReadOutput={toolActions.onReadBackgroundOutput}
            onCancel={toolActions.onCancelBackground}
          />
        ) : null}
        <div className="empty-state">
          <div className="empty-title">探索未至之境</div>
          <p>输入一条消息，开始使用 ZCode 核心。</p>
        </div>
      </section>
    );
  }

  const controlTools = (action: ToolControl["action"]) => {
    const targetIds = [
      ...leadingToolGroupIds,
      ...turns.flatMap((turn) =>
        groupTurnBody(turn.body).flatMap((item) =>
          item.type === "tools" ? [item.rows[0].rowId] : [],
        ),
      ),
    ];
    setToolControl((current) => ({ action, nonce: current.nonce + 1, targetIds }));
  };

  return (
    <section
      className="conversation"
      aria-label="对话"
      ref={conversationRef}
      onScroll={handleConversationScroll}
    >
      {turns.length > 0 || leadingToolGroupIds.length > 0 ? (
        <div className="conversation-toolbar">
          <span>{turns.length} 轮</span>
          <span className="conversation-toolbar-spacer" />
          <button
            type="button"
            disabled={toolGroupCount === 0}
            title="仅展开工具调用，不改变消息内容"
            onClick={() => controlTools("expand")}
          >
            展开全部工具
          </button>
          <button
            type="button"
            disabled={toolGroupCount === 0}
            title="仅收起工具调用，保留消息与最终结论"
            onClick={() => controlTools("collapse")}
          >
            收起全部工具
          </button>
        </div>
      ) : null}
      {leadingItems.map((item) =>
        item.type === "tools" ? (
          <ToolGroup
            key={`leading-tools-${item.rows[0].rowId}`}
            rows={item.rows}
            backgroundWorks={backgroundWorks}
            serverClock={serverClock}
            fixedNow={fixedNow}
            actions={toolActions}
            open={
              leadingToolGroupOpen[item.rows[0].rowId] ?? toolRowsActive(item.rows)
            }
            onToggle={() =>
              setLeadingToolGroupOpen((current) => {
                const id = item.rows[0].rowId;
                const next = {
                  ...current,
                  [id]: !(
                    current[id] ?? toolRowsActive(item.rows)
                  ),
                };
                return next;
              })
            }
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
      {turns.map((turn, index) => (
        <TurnBlock
          key={`turn-${turn.header.rowId}`}
          turn={turn}
          availability={availability}
          onRewind={onRewind}
          control={toolControl}
          latest={index === turns.length - 1}
          backgroundWorks={backgroundWorks}
          serverClock={serverClock}
          toolActions={toolActions}
          fixedNow={fixedNow}
        />
      ))}
      {sessionBackgroundWorks.some((work) => work.kind === "bash") ? (
        <StandaloneBackgroundBashTasks
          works={sessionBackgroundWorks}
          serverClock={serverClock}
          fixedNow={fixedNow}
          connected={toolActions.connected !== false}
          onReadOutput={toolActions.onReadBackgroundOutput}
          onCancel={toolActions.onCancelBackground}
        />
      ) : null}
      {offerJump ? (
        <button type="button" className="jump-to-bottom" onClick={jumpToBottom}>
          <Icon name="chevron-down" size={14} />
          回到底部
        </button>
      ) : null}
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
      return <ReasoningMessage row={row} />;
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
  backgroundWorks,
  serverClock,
  toolActions,
  fixedNow,
  onRewind,
  control,
  latest,
}: {
  turn: TurnGroup;
  availability: Record<string, any>;
  backgroundWorks: readonly BackgroundWorkSummary[];
  serverClock?: ServerClockView;
  toolActions: ToolActions;
  fixedNow?: number;
  onRewind: (row: Row) => void;
  control: ToolControl;
  latest?: boolean;
}) {
  const [open, setOpen] = useState(true);
  const [defaultToolsOpen] = useState(turn.header.state === "running");
  const [toolGroupOpen, setToolGroupOpen] = useState<Record<number, boolean>>({});
  const items = groupTurnBody(turn.body);
  const toolGroupIds = items.flatMap((item) =>
    item.type === "tools" ? [item.rows[0].rowId] : [],
  );
  const toolGroupKey = toolGroupIds.join(",");
  const toolCount = turn.body.filter((row) => row.kind === "toolCall").length;

  useEffect(() => {
    if (control.nonce === 0) return;
    const targets = new Set(control.targetIds);
    const targeted = toolGroupIds.filter((id) => targets.has(id));
    if (targeted.length === 0) return;
    if (control.action === "expand") setOpen(true);
    const expand = control.action === "expand";
    setToolGroupOpen((current) => {
      let changed = false;
      const next = { ...current };
      for (const id of targeted) {
        if (next[id] !== expand) {
          next[id] = expand;
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [control, toolGroupKey]);

  return (
    <section className={`turn${open ? "" : " is-collapsed"}${latest ? " latest" : ""}`}>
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
                backgroundWorks={backgroundWorks}
                serverClock={serverClock}
                fixedNow={fixedNow}
                actions={toolActions}
                open={toolGroupOpen[item.rows[0].rowId] ?? defaultToolsOpen}
                onToggle={() =>
                  setToolGroupOpen((current) => ({
                    ...current,
                    [item.rows[0].rowId]: !(current[item.rows[0].rowId] ?? defaultToolsOpen),
                  }))
                }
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
        title={open ? "折叠本轮（含最终回答）" : "展开本轮"}
        onClick={onToggle}
      >
        <span className="turn-caret"><Icon name={open ? "chevron-down" : "chevron-right"} size={12} /></span>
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
          <Icon name="close" size={14} />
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
  onResolve: (interactionId: string, answer: InteractionAnswer) => Promise<void>;
}) {
  const [busy, setBusy] = useState<string>();
  const payload = interaction.payload ?? {};
  const options = permissionOptions(payload);
  const risk = approvalRisk(payload);
  const allowRef = useRef<HTMLButtonElement>(null);
  const denyRef = useRef<HTMLButtonElement>(null);

  const choose = async (optionId: string) => {
    if (busy) return;
    setBusy(optionId);
    try {
      await onResolve(interaction.interactionId, { optionId });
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
  const shortcutHints = [
    options.some((option: any) => option.kind === "allowOnce") ? "A 允许一次" : undefined,
    options.some((option: any) => option.kind === "allowAlways") ? "Shift+A 总是允许" : undefined,
    options.some((option: any) => option.kind === "deny") ? "D 拒绝" : undefined,
  ].filter(Boolean);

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
        {shortcutHints.length > 0
          ? `${shortcutHints.join(" · ")}；输入框内不触发快捷键`
          : "请选择一个审批选项。"}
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

function Composer({
  draft,
  sectionRef,
  textareaRef,
  onChange,
  onCompositionStart,
  onCompositionEnd,
  slashOpen,
  slashActiveId,
  disabled,
  running,
  providers,
  config,
  model,
  mode,
  onSwitchModel,
  onSwitchMode,
  autoOpenModel,
  autoOpenMode,
  onKeyDown,
  onSend,
  onStop,
}: {
  draft: string;
  sectionRef: RefObject<HTMLElement | null>;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onChange: (event: ChangeEvent<HTMLTextAreaElement>) => void;
  onCompositionStart: () => void;
  onCompositionEnd: () => void;
  slashOpen: boolean;
  slashActiveId?: string;
  disabled: boolean;
  running: boolean;
  providers: any[];
  config: any;
  model: string;
  mode: AccessMode;
  onSwitchModel: (providerId: string, modelId: string, thought?: string) => Promise<void>;
  onSwitchMode: (mode: AccessMode) => Promise<void>;
  autoOpenModel?: boolean;
  autoOpenMode?: boolean;
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  onSend: () => void;
  onStop: () => void;
}) {
  const MAX_COMPOSER_ROWS = 8;
  useLayoutEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    const style = getComputedStyle(element);
    const lineHeight = Number.parseFloat(style.lineHeight) || 20;
    const padding = Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom);
    const border =
      Number.parseFloat(style.borderTopWidth) + Number.parseFloat(style.borderBottomWidth);
    const maxHeight = lineHeight * MAX_COMPOSER_ROWS + padding + border;
    const nextHeight = Math.min(Math.max(element.scrollHeight, 44), maxHeight);
    element.style.height = `${nextHeight}px`;
    element.style.overflowY = element.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [draft, textareaRef]);

  return (
    <section className="composer" aria-label="输入区" ref={sectionRef}>
      <textarea
        ref={textareaRef}
        value={draft}
        onChange={onChange}
        onCompositionStart={onCompositionStart}
        onCompositionEnd={onCompositionEnd}
        onKeyDown={onKeyDown}
        placeholder="发消息或创建任务，/ 调用命令"
        rows={1}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={slashOpen}
        aria-controls={slashOpen ? COMPOSER_COMMAND_MENU_ID : undefined}
        aria-activedescendant={slashOpen ? slashActiveId : undefined}
      />
      <div className="composer-actions">
        <ModeMenu
          mode={mode}
          disabled={disabled}
          autoOpen={autoOpenMode}
          onSelect={onSwitchMode}
        />
        <span className="composer-spacer" />
        <ModelMenu
          providers={providers}
          config={config}
          fallbackLabel={model}
          disabled={disabled}
          autoOpen={autoOpenModel}
          onSwitch={onSwitchModel}
        />
        {running ? (
          <button className="send-button stop" type="button" aria-label="停止" onClick={onStop}>
            <Icon name="stop" size={14} />
          </button>
        ) : (
          <button
            className="send-button"
            type="button"
            disabled={disabled || draft.trim().length === 0}
            aria-label="发送消息"
            onClick={onSend}
          >
            <Icon name="send" size={15} />
          </button>
        )}
      </div>
    </section>
  );
}
