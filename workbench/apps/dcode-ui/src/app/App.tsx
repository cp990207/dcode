/* oxlint-disable max-lines -- The desktop shell keeps Code, chat, work, settings, and window controls in one mode-dispatch root. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type KeyboardEvent, type RefObject, type MouseEvent as ReactMouseEvent } from "react";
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
import { ContextMenu, type ContextMenuItem } from "../components/ContextMenu";
import { Toast } from "../components/Toast";
import { Icon } from "../components/Icon";
import { restoreEditorFocus } from "./editorFocus";
import { BrandMark } from "../components/BrandMark";
import { DESKTOP_COMMANDS, type CommandItem as PaletteCommand } from "./commands";
import { legacyDetailTab, loadLayout, loadSidebarWidth, normalizeLayoutTab, saveLayout, saveSidebarWidth, type LayoutView } from "./layout";
import type { PanelsFixture } from "./panelsFixture";
import { useZCodeSession } from "./useZCodeSession";
import { useProviderSettings } from "./useProviderSettings";
import { useChatController, type ChatSourceSnapshot } from "../chat/useChatController";
import { ChatWorkspace } from "../chat/ChatWorkspace";
import { ChatSidebar } from "../chat/ChatSidebar";
import { ChatSettingsPanel } from "../chat/ChatSettingsPanel";
import { ChatStatusbar } from "../chat/ChatStatusbar";
import { SourceDrawer } from "../chat/SourceDrawer";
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
import { FOLLOW_THRESHOLD, isNearBottom, scrollMetrics, shouldOfferJump } from "./scrollFollow";
import { workspaceKey } from "../zcode/workspaces";
import { directoryName } from "../zcode/paths";
import { uiStorage } from "../zcode/storage";
import { useModeState } from "./useModeState";
import { loadModeState, type Mode as AppMode } from "./modeState";
import { ModeRail } from "./ModeRail";
import { HomeView, type QuickStartPrompt } from "./HomeView";
import { canSubmitComposer } from "./composerAvailability";
import { DetailPanel, type DetailTab } from "./DetailPanel";
import { ComposerMentionMenu, COMPOSER_MENTION_MENU_ID } from "./ComposerMentionMenu";
import { detectMentionTrigger, insertMention, mentionedFilePaths, type MentionTrigger } from "./mentionCommands";
import { normalizeWorkspaceFiles, workspaceFilesMissing } from "./workspaceFiles";
import type { WorkspaceFileEntry } from "@zcode/shared";

type View = LayoutView;

export function App() {
  if (
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("crash") === "1"
  ) {
    throw new Error("dcode 前端崩溃兜底测试（?crash=1）");
  }
  const initialLayout = useMemo(() => loadLayout(uiStorage), []);
  const initialDetailTab = legacyDetailTab(initialLayout.tab);
  const [tab, setTab] = useState<View>(() => normalizeLayoutTab(initialLayout.tab));
  const [shellMode, setShellMode] = useState<AppMode>(() => loadModeState(uiStorage).activeMode);
  const [codeEnabled, setCodeEnabled] = useState(() => shellMode === "code");
  const {
    view,
    status,
    error,
    reconnect,
    osUser,
    send,
    stop,
    cancelBackgroundWork,
    readBackgroundBashOutput,
    newSession,
    newSessionBusy,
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
    insights,
    insightsLoading,
    insightsError,
    refreshInsights,
    lastRequestMetrics,
    sessionError,
    sessionBootstrapping,
    retrySession,
    testProviderModel,
    workspaces,
    workspacePath,
    workspaceBusy,
    addWorkspace,
    listDirectory,
    getSystemInfo,
    searchWorkspaceFiles,
    checkWorkspaceFiles,
    workspaceGit,
    removeWorkspace,
    renameWorkspace,
    switchWorkspace,
  } = useZCodeSession({ enabled: codeEnabled });
  const {
    providerSettings,
    providerSettingsLoading,
    providerSettingsError,
    refreshProviderSettings,
    createProvider,
    createCustomProvider,
    addProviderModel,
    saveProviderModel,
    deleteProviderModel,
    setProviderModelEnabled,
    deleteProvider,
    saveProvider,
  } = useProviderSettings();
  const runProviderMutation = useCallback(async <T,>(operation: () => Promise<T>): Promise<T> => {
    const result = await operation();
    if (codeEnabled) await retrySession().catch(() => undefined);
    return result;
  }, [codeEnabled, retrySession]);
  const draftScopeId = shellMode === "code" ? workspacePath ?? null : null;
  // Chat's concrete draft key is resolved from modes.chat.activeChatId inside useModeState.
  const draftSessionId = shellMode === "code" ? view.sessionId || "new" : "new";
  const {
    draft,
    setDraft,
    setDraftForKey,
    collapsed,
    setCollapsed,
    query: sessionQuery,
    setQuery: setSessionQuery,
    activeMode,
    setActiveMode,
    activeChatId,
    setActiveChatId,
    readingPositions,
    setReadingPosition,
    clearChatState,
    persistenceError,
  } = useModeState({
    mode: shellMode,
    scopeId: draftScopeId,
    sessionId: draftSessionId,
    fallbackCollapsed: initialLayout.collapsed,
  });
  const chat = useChatController({
    initialChatId: activeChatId ?? undefined,
    onConversationAccepted: setActiveChatId,
    onConversationDeleted: (deletedChatId) => {
      clearChatState(deletedChatId);
      if (activeChatId === deletedChatId) setActiveChatId(null);
    },
  });
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(() => loadSidebarWidth(uiStorage));
  const [detailOpen, setDetailOpen] = useState(() => Boolean(initialDetailTab) && view.rows.length > 0);
  const [detailTab, setDetailTab] = useState<DetailTab>(initialDetailTab ?? "trace");
  const initialDetailPendingRef = useRef(Boolean(initialDetailTab));
  const detailTriggerRef = useRef<HTMLButtonElement | null>(null);
  const chatSourceButtonRef = useRef<HTMLButtonElement | null>(null);
  const chatSourceReturnFocusRef = useRef<HTMLButtonElement | null>(null);
  const [chatSourceOpen, setChatSourceOpen] = useState(false);
  const [chatSourceTarget, setChatSourceTarget] = useState<ChatSourceSnapshot>();
  const [chatSelectedSourceId, setChatSelectedSourceId] = useState<string>();
  const paletteReturnFocusRef = useRef<{ element: HTMLElement; start?: number; end?: number } | undefined>(undefined);
  const [settingsSectionRequest, setSettingsSectionRequest] = useState<{ nonce: number; section: "providers" | "chat" | "commands" | "about" | "diagnostics" }>();
  const [composerContextMenu, setComposerContextMenu] = useState<{ x: number; y: number }>();
  const [quickStartPrompt, setQuickStartPrompt] = useState<QuickStartPrompt>();
  const [sendError, setSendError] = useState<string>();
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const [followRequest, setFollowRequest] = useState(0);
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashTrigger, setSlashTrigger] = useState<SlashTrigger>();
  const [slashIndex, setSlashIndex] = useState(0);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionTrigger, setMentionTrigger] = useState<MentionTrigger>();
  const [mentionIndex, setMentionIndex] = useState(0);
  const [mentionItems, setMentionItems] = useState<WorkspaceFileEntry[]>([]);
  const [selectedReferences, setSelectedReferences] = useState<WorkspaceFileEntry[]>([]);
  const [mentionLoading, setMentionLoading] = useState(false);
  const [mentionError, setMentionError] = useState<string>();

  useEffect(() => {
    saveSidebarWidth(uiStorage, sidebarWidth);
  }, [sidebarWidth]);
  const mentionRequestId = useRef(0);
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

  useEffect(() => {
    if (!mentionOpen || !mentionTrigger || activeMode !== "code") return;
    const requestId = ++mentionRequestId.current;
    setMentionLoading(true);
    setMentionError(undefined);
    const timer = window.setTimeout(() => {
      void searchWorkspaceFiles(mentionTrigger.query)
        .then((entries) => {
          if (mentionRequestId.current !== requestId) return;
          setMentionItems(normalizeWorkspaceFiles(entries));
          setMentionIndex(0);
        })
        .catch((cause: unknown) => {
          if (mentionRequestId.current !== requestId) return;
          setMentionItems([]);
          setMentionError(cause instanceof Error ? cause.message : String(cause));
        })
        .finally(() => {
          if (mentionRequestId.current === requestId) setMentionLoading(false);
        });
    }, 160);
    return () => window.clearTimeout(timer);
  }, [activeMode, mentionOpen, mentionTrigger, searchWorkspaceFiles]);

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
      return uiStorage.getItem("dcode-theme") !== "light";
    } catch {
      return true;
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
  // Empty sessions are not history. Only add an optimistic row after the
  // conversation has real content, otherwise repeated "new session" clicks
  // create a changing list of placeholder entries before the first message.
  const sidebarSessions =
    rows.length > 0 &&
    view.sessionId &&
    !currentIsArchived &&
    !sessions.some((session) => session.sessionId === view.sessionId) &&
    (!sessionQuery || title.toLowerCase().includes(sessionQuery.trim().toLowerCase()))
      ? [{ sessionId: view.sessionId, title, lastActivityAt: Date.now() }, ...sessions]
      : rows.length > 0
        ? sessions
        : sessions.filter((session) => String(session.title ?? "").trim() !== "新会话");
  const workspaceLabel =
    workspaces.find((entry) => workspaceKey(entry.path) === workspaceKey(workspacePath ?? ""))
      ?.label ?? "workspace";
  const projectName = workspacePath ? directoryName(workspacePath) : undefined;
  const gitBranch = workspaceGit?.isRepository && workspaceGit.headRefType === "branch"
    ? workspaceGit.branchName ?? undefined
    : undefined;
  const model =
    view.config?.model ?? view.config?.modelSelection?.modelId ?? "未选择模型";
  const contextInfo = contextDemo ?? normalizeContextUsage(view.usage);
  const subagentList = useMemo(
    () => subagentItems(insights?.subagentSnapshot ?? view.subagents, rows),
    [insights?.subagentSnapshot, rows, view.subagents],
  );
  const todos = mergeInsightTodos(view.plan, insights?.todos ?? []);
  const panelInsights = contextDemo ? DEMO_INSIGHTS : insights;
  const panelSubagents = contextDemo ? DEMO_SUBAGENTS : subagentList;
  const headerSubagents = contextDemo ? DEMO_SUBAGENTS : subagentList;
  const runningHeaderSubagents = headerSubagents.filter((item) => item.status === "running").length;
  const observedMcpTools = collectObservedMcpTools(rows);
  const running = view.control?.phase === "running";
  const connected = status === "connected";
  const chatRunningChatIds = chat.conversations.filter((conversation) =>
    Boolean(chat.actions.runningRequestIdForChat(conversation.id)),
  ).map((conversation) => conversation.id);
  const modeReady = activeMode === "chat"
    ? chat.initialized && !chat.loading
    : activeMode === "work"
      ? true
      : connected || status === "error";
  const unsupportedMode = activeMode === "work";
  const codeHome = activeMode === "code" && tab === "chat" && rows.length === 0;
  const noProviderHome = codeHome && connected && !sessionBootstrapping && (view.providers?.length ?? 0) === 0;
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
  const permissionMode = normalizeAccessMode(view.config?.mode);
  const codeRunActive = running || allSessions.some((session) => sessionStatusForRail(session));
  const codePending = Boolean(interactionId);
  const canSubmit = canSubmitComposer({
    draft,
    connected,
    sessionSnapshotReady,
    sending,
    running,
    providers: view.providers ?? [],
    config: view.config ?? {},
    fallbackModel: model,
  });

  const closePalette = useCallback(() => {
    setPaletteOpen(false);
    requestAnimationFrame(() => restoreEditorFocus(paletteReturnFocusRef.current, () => undefined));
  }, []);

  useEffect(() => {
    if (!initialDetailPendingRef.current || !sessionSnapshotReady) return;
    initialDetailPendingRef.current = false;
    if (rows.length > 0) setDetailOpen(true);
  }, [rows.length, sessionSnapshotReady]);

  const closeChatSources = useCallback(() => setChatSourceOpen(false), []);

  const startNewChat = useCallback(() => {
    const currentDraft = draftRef.current;
    if (currentDraft) setDraftForKey(["chat", null, "new"], currentDraft);
    chat.actions.newConversation();
    setActiveChatId(null);
    setChatSourceOpen(false);
    setChatSourceTarget(undefined);
    setChatSelectedSourceId(undefined);
    setTab("chat");
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>(".chat-composer textarea")?.focus());
  }, [chat.actions.newConversation, setActiveChatId, setDraftForKey]);

  const openChatConversation = useCallback((chatId: string) => {
    setActiveChatId(chatId);
    setChatSourceOpen(false);
    setChatSourceTarget(undefined);
    setChatSelectedSourceId(undefined);
    setTab("chat");
    void chat.actions.openConversation(chatId);
  }, [chat.actions.openConversation, setActiveChatId]);

  const acceptChatDraft = useCallback((chatId: string, frozenDraft: string, wasNew: boolean) => {
    const current = draftRef.current;
    const suffix = current === frozenDraft
      ? ""
      : current.startsWith(frozenDraft)
        ? current.slice(frozenDraft.length)
        : current;
    if (wasNew) {
      // Clear the frozen "new" key explicitly: the controller may already have
      // switched the active chat before this acceptance callback runs.
      setDraftForKey(["chat", null, "new"], "");
      setDraftForKey(["chat", null, chatId], suffix);
      setActiveChatId(chatId);
    } else if (current === frozenDraft || current.startsWith(frozenDraft)) {
      setDraftForKey(["chat", null, chatId], suffix);
    }
  }, [setActiveChatId, setDraftForKey]);

  const openChatSourceSnapshot = useCallback((snapshot: ChatSourceSnapshot, sourceId?: string) => {
    if (snapshot.sources.length === 0) return;
    chatSourceReturnFocusRef.current = document.activeElement as HTMLButtonElement | null;
    setChatSourceTarget(snapshot);
    setChatSelectedSourceId(sourceId);
    setChatSourceOpen(true);
    setMobileSidebarOpen(false);
  }, []);

  const openChatSources = useCallback((turnId: string, attemptId: string, sourceId?: string) => {
    const snapshot = chat.actions.sourceSnapshotFor(turnId, attemptId);
    if (snapshot) openChatSourceSnapshot(snapshot, sourceId);
  }, [chat.actions.sourceSnapshotFor, openChatSourceSnapshot]);

  const openLatestChatSources = useCallback(() => {
    if (!chat.latestSource) return;
    chatSourceReturnFocusRef.current = chatSourceButtonRef.current;
    openChatSourceSnapshot(chat.latestSource);
  }, [chat.latestSource, openChatSourceSnapshot]);

  const searchChats = useCallback((query: string, archived: boolean) => {
    void chat.actions.refreshConversations({ query, archived });
  }, [chat.actions.refreshConversations]);

  const updateChatConversation = useCallback(async (
    chatId: string,
    patch: { title?: string; pinned?: boolean; archived?: boolean; webMode?: "auto" | "always" | "off" },
  ) => {
    const result = await chat.actions.updateConversation(chatId, patch);
    if (patch.archived && chat.activeConversationId === chatId) startNewChat();
    return result;
  }, [chat.actions.updateConversation, chat.activeConversationId, startNewChat]);

  const deleteChatConversation = useCallback(async (chatId: string) => {
    await chat.actions.deleteConversation(chatId);
    clearChatState(chatId);
    if (chat.activeConversationId === chatId) startNewChat();
  }, [chat.actions.deleteConversation, chat.activeConversationId, clearChatState, startNewChat]);

  const restoreChatConversation = useCallback(async (chatId: string) => {
    await chat.actions.updateConversation(chatId, { archived: false });
  }, [chat.actions.updateConversation]);

  const changeMode = useCallback((next: AppMode) => {
    if (next === "code") setCodeEnabled(true);
    setShellMode(next);
    setActiveMode(next);
    setMobileSidebarOpen(false);
    setChatSourceOpen(false);
    setDetailOpen(false);
    setSlashOpen(false);
    setMentionOpen(false);
    if (next !== "code" || tab === "settings") setTab("chat");
  }, [setActiveMode, tab]);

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
    if (preferred === "yolo") {
      await switchMode("build");
      return;
    }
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

  const requestNewSession = useCallback(() => {
    if (activeMode === "chat") {
      startNewChat();
      return;
    }
    if (activeMode !== "code") {
      changeMode("code");
      return;
    }
    const pristine =
      codeHome &&
      !draft.trim() &&
      !running &&
      !interactionId &&
      !currentIsArchived &&
      (view.backgroundWorks?.length ?? 0) === 0 &&
      title === "新会话";
    if (pristine) {
      setTab("chat");
      setDetailOpen(false);
      requestAnimationFrame(() => composerRef.current?.querySelector("textarea")?.focus());
      return;
    }
    void startNewSession();
  }, [activeMode, changeMode, codeHome, currentIsArchived, draft, interactionId, running, startNewChat, startNewSession, title, view.backgroundWorks]);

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
    setSelectedReferences([]);
  }, [draftScopeId, draftSessionId, shellMode]);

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

      if (event.ctrlKey && !event.altKey && !event.metaKey && window.dcodeDesktop?.runWindowCommand) {
        const key = event.key.toLowerCase();
        const shortcut = key === "r" ? "reload"
          : key === "=" || key === "+" ? "zoom-in"
          : key === "-" ? "zoom-out"
          : key === "0" ? "zoom-reset"
          : event.shiftKey && key === "i" ? "toggle-devtools"
          : undefined;
        if (shortcut) {
          event.preventDefault();
          void invokeWindowCommand(shortcut).catch((cause: unknown) => {
            setSendError(cause instanceof Error ? cause.message : String(cause));
          });
          return;
        }
      }

      if (event.ctrlKey && !event.altKey && !event.metaKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (paletteOpen) {
          closePalette();
        } else {
          const element = document.activeElement as HTMLElement | null;
          const selection = element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement
            ? { start: element.selectionStart ?? undefined, end: element.selectionEnd ?? undefined }
            : {};
          paletteReturnFocusRef.current = element ? { element, ...selection } : undefined;
          setPaletteOpen(true);
        }
        setHelpOpen(false);
        return;
      }

      if (paletteOpen || helpOpen) {
        if (event.key === "Escape") {
          event.preventDefault();
          if (paletteOpen) closePalette();
          setHelpOpen(false);
        }
        return;
      }

      if (event.ctrlKey && !event.altKey && !event.metaKey && ["1", "2", "3"].includes(event.key)) {
        event.preventDefault();
        changeMode(event.key === "1" ? "code" : event.key === "2" ? "chat" : "work");
        return;
      }

      if (event.ctrlKey && !event.altKey && !event.metaKey && event.key === ",") {
        event.preventDefault();
        setChatSourceOpen(false);
        setTab("settings");
        setDetailOpen(false);
        return;
      }

      if (event.ctrlKey && !event.altKey && !event.metaKey && event.key.toLowerCase() === "b") {
        event.preventDefault();
        setChatSourceOpen(false);
        if (window.matchMedia("(max-width: 1179px)").matches) setMobileSidebarOpen((value) => !value);
        else setCollapsed((value) => !value);
        return;
      }

      if (event.ctrlKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        if (activeMode === "code") {
          setTab("chat");
          requestNewSession();
        } else if (activeMode === "chat") {
          startNewChat();
        } else {
          setDraft("");
          requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>(".mode-draft-input")?.focus());
        }
        return;
      }

      if (event.key === "Escape") {
        if (mobileSidebarOpen) {
          event.preventDefault();
          setMobileSidebarOpen(false);
          return;
        }
        if (detailOpen) {
          event.preventDefault();
          setDetailOpen(false);
          detailTriggerRef.current?.focus();
          return;
        }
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
  }, [activeMode, changeMode, closePalette, detailOpen, mobileSidebarOpen, setDraft, startNewChat, startNewSession, paletteOpen, helpOpen]);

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
    setChatSourceOpen(false);
    setChatSourceTarget(undefined);
    setChatSelectedSourceId(undefined);
  }, [chat.activeConversationId]);

  useEffect(() => {
    if (tab === "settings") setChatSourceOpen(false);
  }, [tab]);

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
    if (tab === "settings") void refreshProviderSettings();
  }, [tab, refreshProviderSettings]);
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
      requestNewSession();
    }
  }, [pendingNewSessionPath, status, workspacePath, startNewSession]);

  const submit = async () => {
    if (activeMode !== "code") {
      setSendError("当前模式尚未接入独立服务，不会发送给 Code 代理。");
      return;
    }
    const text = draft.trim();
    if (!canSubmit || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setSlashOpen(false);
    setMentionOpen(false);
    setSlashTrigger(undefined);
    setMentionTrigger(undefined);
    setFollowRequest((current) => current + 1);
    setSendError(undefined);
    try {
      const structured = selectedReferences.filter((reference) => text.includes(`@${reference.relativePath}`));
      const structuredPaths = new Set(structured.map((reference) => reference.relativePath.replace(/\\/g, "/")));
      const references = [
        ...structured.map((reference) => reference.relativePath),
        ...mentionedFilePaths(text).filter((path) => !structuredPaths.has(path.replace(/\\/g, "/"))),
      ];
      if (references.length > 0) {
        const checked = await checkWorkspaceFiles(references);
        const missing = workspaceFilesMissing(checked, checked.map((entry) => entry.path));
        if (missing.length > 0) {
          throw new Error(`引用文件不存在或不可访问：${missing.join("、")}。请重新选择后再发送。`);
        }
      }
      await send(text);
      // ACK accepts this exact version. Preserve anything typed while the
      // request was in flight instead of clearing a newer draft.
      if (draftRef.current.trim() === text) {
        setDraft("");
        setSelectedReferences([]);
      }
    } catch (cause) {
      setSendError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      sendingRef.current = false;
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
    setSelectedReferences((current) => current.filter((reference) => value.includes(`@${reference.relativePath}`)));
    const caret = event.target.selectionStart ?? value.length;
    const mention = detectMentionTrigger(value, caret);
    if (mention) {
      setMentionTrigger(mention);
      setMentionOpen(true);
      setMentionIndex(0);
      setSlashOpen(false);
      setSlashTrigger(undefined);
      return;
    }
    setMentionOpen(false);
    setMentionTrigger(undefined);
    updateSlashState(value, caret);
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

  const selectMention = (index: number) => {
    const item = mentionItems[index];
    if (!item || !mentionTrigger) return;
    const next = insertMention(draft, mentionTrigger, `@${item.relativePath}`);
    setDraft(next.draft);
    setSelectedReferences((current) => current.some((reference) => reference.path === item.path) ? current : [...current, item]);
    setMentionOpen(false);
    setMentionTrigger(undefined);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(next.caret, next.caret);
    });
  };

  const onComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionOpen && !composingRef.current && !isComposingKeyboardEvent(event.nativeEvent)) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setMentionIndex((current) => (mentionItems.length === 0 ? 0 : (current + 1) % mentionItems.length));
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setMentionIndex((current) => (mentionItems.length === 0 ? 0 : (current - 1 + mentionItems.length) % mentionItems.length));
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        if (mentionItems.length > 0) selectMention(mentionIndex);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setMentionOpen(false);
        setMentionTrigger(undefined);
        return;
      }
    }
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
      requestNewSession();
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
    ...DESKTOP_COMMANDS.filter((command) =>
      activeMode !== "chat" || !["open-workspace", "plugins", "toggle-details"].includes(command.id),
    ).map((command) =>
      activeMode === "chat" && command.id === "new-session"
        ? { ...command, label: "新建对话" }
        : command,
    ),
    { id: "tab-chat", label: activeMode === "chat" ? "聚焦对话输入框" : "回到对话", group: "视图", keywords: "chat 对话" },
    ...(activeMode === "code" ? [
      { id: "tab-trace", label: "查看轨迹", group: "视图", keywords: "trace 轨迹" },
      { id: "tab-mcp", label: "打开能力页", group: "视图", keywords: "capabilities mcp skills" },
    ] : []),
    ...(activeMode === "code" ? workspaces.map((entry) => ({
      id: `workspace:${entry.path}`,
      label: `切换到工作区：${entry.label}`,
      group: "工作区",
      keywords: entry.path,
    })) : []),
    { id: "focus-search", label: activeMode === "chat" ? "聚焦对话搜索" : "聚焦会话搜索", group: "导航", keywords: "search session 搜索" },
    ...(activeMode === "chat"
      ? chat.conversations.slice(0, 8).map((conversation) => ({
          id: `chat:${conversation.id}`,
          label: `对话：${conversation.title || "新对话"}`,
          group: "对话",
          keywords: conversation.title ?? "",
        }))
      : sessions.slice(0, 8).map((session) => ({
          id: `session:${session.sessionId}`,
          label: `会话：${session.title || "新会话"}`,
          group: "会话",
          keywords: session.title ?? "",
        }))),
  ];

  const openSettingsSection = (section: "commands" | "about" | "diagnostics") => {
    setChatSourceOpen(false);
    setTab("settings");
    setDetailOpen(false);
    setSettingsSectionRequest({ nonce: Date.now(), section });
  };

  const openDetails = (next: DetailTab) => {
    if (activeMode !== "code") return;
    setDetailTab(next === "chat" ? "trace" : next);
    setDetailOpen(true);
  };

  const requestQuickStart = (prompt: QuickStartPrompt) => {
    if (draft.trim()) {
      setQuickStartPrompt(prompt);
      return;
    }
    setDraft(prompt.prompt);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const applyQuickStart = (replace: boolean) => {
    if (!quickStartPrompt) return;
    setDraft((current) => replace ? quickStartPrompt.prompt : `${current.trimEnd()}\n${quickStartPrompt.prompt}`);
    if (replace) setSelectedReferences([]);
    setQuickStartPrompt(undefined);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const runCommand = (id: string) => {
    const returnFocus = paletteReturnFocusRef.current;
    setPaletteOpen(false);
    if (
      activeMode === "chat" &&
      ["tab-trace", "tab-mcp", "plugins", "toggle-details", "open-workspace"].includes(id)
    ) {
      return;
    }
    const restoreEditor = (invoke: () => void) => {
      requestAnimationFrame(() => restoreEditorFocus(returnFocus, invoke));
    };
    if (id === "new-session") {
      if (activeMode === "code") {
        setTab("chat");
        requestNewSession();
      } else if (activeMode === "chat") {
        startNewChat();
      } else {
        setDraft("");
      }
    } else if (id === "theme") {
      setDark((value) => !value);
    } else if (id === "tab-chat") {
      if (activeMode === "chat") {
        requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>(".chat-composer textarea")?.focus());
      } else {
        changeMode("code");
        setTab("chat");
      }
    } else if (id === "tab-trace") {
      openDetails("trace");
    } else if (id === "tab-mcp") {
      openDetails("mcp");
    } else if (id === "settings") {
      setChatSourceOpen(false);
      setTab("settings");
      setDetailOpen(false);
    } else if (id === "about") {
      openSettingsSection("about");
    } else if (id === "diagnostics") {
      openSettingsSection("diagnostics");
    } else if (id === "shortcuts") {
      setHelpOpen(true);
    } else if (id === "plugins") {
      openDetails("mcp");
    } else if (id === "toggle-details") {
      if (detailOpen) {
        setDetailOpen(false);
        detailTriggerRef.current?.focus();
      } else {
        openDetails("trace");
      }
    } else if (id === "toggle-sidebar") {
      setChatSourceOpen(false);
      if (window.matchMedia("(max-width: 1179px)").matches) setMobileSidebarOpen((value) => !value);
      else setCollapsed((value) => !value);
    } else if (id === "mode-code" || id === "mode-chat" || id === "mode-work") {
      changeMode(id === "mode-code" ? "code" : id === "mode-chat" ? "chat" : "work");
    } else if (id === "open-workspace") {
      if (window.matchMedia("(max-width: 1179px)").matches) setMobileSidebarOpen(true);
      else setCollapsed(false);
      requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.section-action[aria-label="添加工作区"]')?.click());
    } else if (id.startsWith("workspace:")) {
      switchWorkspace(id.slice("workspace:".length));
    } else if (id === "focus-search") {
      setChatSourceOpen(false);
      if (window.matchMedia("(max-width: 1179px)").matches) setMobileSidebarOpen(true);
      else setCollapsed(false);
      requestAnimationFrame(() =>
        document.querySelector<HTMLInputElement>(activeMode === "chat" ? ".chat-search-input" : ".session-search")?.focus(),
      );
    } else if (id.startsWith("chat:")) {
      openChatConversation(id.slice("chat:".length));
    } else if (id.startsWith("session:")) {
      if (activeMode !== "code") return;
      changeMode("code");
      setTab("chat");
      void openSession(id.slice("session:".length));
    } else if (id === "toggle-terminal") {
      notify("终端服务尚未接入", "error");
    } else if (id === "open-logs" || id === "reload" || id === "quit" || id.startsWith("zoom-") || id === "toggle-devtools") {
      void invokeWindowCommand(id).catch((cause: unknown) => notify(cause instanceof Error ? cause.message : String(cause), "error"));
    } else if (id.startsWith("edit-")) {
      restoreEditor(() => {
        void invokeWindowCommand(id).catch((cause: unknown) => notify(cause instanceof Error ? cause.message : String(cause), "error"));
      });
    }
  };

  useEffect(() => {
    if (!codeHome || !connected) return;
    const frame = requestAnimationFrame(() => textareaRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [codeHome, connected]);

  const openMentionPicker = () => {
    const prefix = draft.length > 0 && !/\s$/u.test(draft) ? " " : "";
    const start = draft.length + prefix.length;
    setDraft(`${draft}${prefix}@`);
    setMentionTrigger({ start, end: start + 1, query: "" });
    setMentionOpen(true);
    setMentionIndex(0);
    setSlashOpen(false);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(start + 1, start + 1);
    });
  };

  const capabilitiesView = (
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
        setDetailOpen(false);
        setTab("chat");
      }}
    />
  );

  const composerContextItems: ContextMenuItem[] = [
    { id: "edit-undo", label: "撤销" },
    { id: "edit-redo", label: "重做" },
    { id: "edit-cut", label: "剪切" },
    { id: "edit-copy", label: "复制" },
    { id: "edit-paste", label: "粘贴" },
    { id: "edit-select-all", label: "全选" },
  ].map((item) => ({
    ...item,
    onSelect: () => {
      void invokeWindowCommand(item.id).catch((cause: unknown) => notify(cause instanceof Error ? cause.message : String(cause), "error"));
    },
  }));

  const composer = (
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
      slashActiveId={slashOpen && slashItems.length > 0 ? composerCommandOptionId(slashIndex) : undefined}
      mentionOpen={mentionOpen}
      mentionActiveId={mentionOpen && mentionItems.length > 0 ? `composer-mention-option-${mentionIndex}` : undefined}
      references={selectedReferences}
      onRemoveReference={(path) => {
        const reference = selectedReferences.find((item) => item.path === path);
        if (reference) setDraft((current) => current.replace(`@${reference.relativePath}`, "").trimStart());
        setSelectedReferences((current) => current.filter((item) => item.path !== path));
      }}
      onAddContext={openMentionPicker}
      home={codeHome}
      disabled={!connected || sending || !sessionSnapshotReady}
      running={running}
      sendDisabled={!canSubmit}
      providers={view.providers}
      config={view.config}
      model={model}
      mode={permissionMode}
      autoOpenMode={modeDemo}
      onSwitchMode={changeAccessMode}
      onSwitchModel={switchModel}
      autoOpenModel={modelDemo}
      onKeyDown={onComposerKeyDown}
      onContextMenu={(event) => {
        event.preventDefault();
        setComposerContextMenu({ x: event.clientX, y: event.clientY });
      }}
      onSend={() => void submit()}
      onStop={() =>
        void stop().catch((cause: unknown) => {
          setSendError(cause instanceof Error ? cause.message : String(cause));
        })
      }
    />
  );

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
      style={{ "--sidebar-width": `${sidebarWidth}px` } as CSSProperties}
      data-mode={activeMode}
      data-active-mode={activeMode}
      data-mode-ready={modeReady ? "true" : "false"}
      data-connection-state={status}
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
      <ModeRail
        mode={activeMode}
        running={codeRunActive}
        pending={codePending}
        onChange={changeMode}
        onOpenPlugins={() => {
          if (activeMode === "code") openDetails("mcp");
        }}
        onOpenSettings={() => setTab("settings")}
        userName={osUser}
        activeView={tab === "settings" ? "settings" : detailOpen && detailTab === "mcp" ? "plugins" : undefined}
      />
      {activeMode === "code" ? (
      <Sidebar
        workspaces={workspaces}
        activeWorkspacePath={workspacePath}
        connectionStatus={status}
        workspaceBusy={workspaceBusy}
        newSessionBusy={newSessionBusy}
        sessions={sidebarSessions}
        archived={archivedFiltered}
        archivedLoading={archivedLoading}
        showArchived={showArchived}
        sessionQuery={sessionQuery}
        activeSessionId={view.sessionId}
        activeRunning={running}
        renamingId={renamingId}
        renameDraft={renameDraft}
        onQueryChange={setSessionQuery}
        onToggleArchived={toggleArchived}
        onOpenSession={(sessionId) => {
          setTab("chat");
          openSession(sessionId);
        }}
        onNewSession={() => {
          setTab("chat");
          requestNewSession();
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
        onCollapse={() => {
          if (window.matchMedia("(max-width: 1179px)").matches) setMobileSidebarOpen(false);
          else setCollapsed(true);
        }}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        sidebarWidth={sidebarWidth}
        onSidebarWidthChange={setSidebarWidth}
      />
      ) : activeMode === "chat" ? (
        <ChatSidebar
          conversations={chat.conversations}
          archivedConversations={chat.archivedConversations}
          activeConversationId={chat.activeConversationId}
          loading={chat.conversationsLoading}
          archivedLoading={chat.archivedLoading}
          runningChatIds={chatRunningChatIds}
          sidebarWidth={sidebarWidth}
          onSidebarWidthChange={setSidebarWidth}
          onNew={startNewChat}
          onOpen={openChatConversation}
          onSearch={searchChats}
          onUpdate={updateChatConversation}
          onDelete={deleteChatConversation}
          onRestore={restoreChatConversation}
          onCollapse={() => {
            if (window.matchMedia("(max-width: 1179px)").matches) setMobileSidebarOpen(false);
            else setCollapsed(true);
          }}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />
      ) : (
        <ModeSidebar
          mode={activeMode}
          query={sessionQuery}
          onQueryChange={setSessionQuery}
          onCollapse={() => {
            if (window.matchMedia("(max-width: 1179px)").matches) setMobileSidebarOpen(false);
            else setCollapsed(true);
          }}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          onReturnCode={() => changeMode("code")}
        />
      )}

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
              setChatSourceOpen(false);
              if (window.matchMedia("(max-width: 1179px)").matches) setMobileSidebarOpen(true);
              else setCollapsed(false);
            }}
          >
            <Icon name="panel-left" />
          </button>
          <div className="title-block">
            <h1>
              {tab === "settings" ? (
                "设置"
              ) : activeMode === "code" ? (
                <>
                  <Icon name="folder" size={15} />
                  <span className="title-project" title={workspacePath}>{projectName || workspaceLabel}</span>
                  <span className="title-separator">/</span>
                  <span className="title-session" title={title}>{title}</span>
                </>
              ) : activeMode === "chat" ? (
                <span title={chat.activeConversation?.title}>{chat.activeConversation?.title || "新对话"}</span>
              ) : (
                "工作"
              )}
            </h1>
          </div>
          <div className="topbar-actions">
            {tab === "settings" ? (
              <button
                type="button"
                className="button settings-back"
                onClick={() => setTab("chat")}
              >
                <Icon name="chevron-right" size={14} />
                返回
              </button>
            ) : activeMode === "chat" ? (
              <button
                ref={chatSourceButtonRef}
                type="button"
                className="chat-topbar-source"
                aria-label="查看回答来源"
                aria-expanded={chatSourceOpen}
                disabled={!chat.latestSource}
                onClick={openLatestChatSources}
              >
                <Icon name="search" size={14} />
                <span>{chat.latestSource ? `${chat.latestSource.sources.length} 个来源` : "来源"}</span>
              </button>
            ) : activeMode === "code" ? (
              <>
                {headerSubagents.length > 0 ? (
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
                <button
                  type="button"
                  className="icon-button"
                  aria-label="终端"
                  title="终端尚未接入"
                  disabled
                >
                  <Icon name="terminal" size={16} />
                </button>
                <button
                  ref={detailTriggerRef}
                  type="button"
                  className="icon-button"
                  aria-label="打开详情面板"
                  aria-expanded={detailOpen}
                  title="详情面板"
                  onClick={() => detailOpen ? setDetailOpen(false) : openDetails("trace")}
                >
                  <Icon name="panel-right" size={16} />
                </button>
              </>
            ) : null}
            <WindowControls />
          </div>
        </header>

        {persistenceError ||
        (activeMode === "code" && (sessionActionError || archivedError || sendError || (status === "error" && error))) ||
        (activeMode === "chat" && chat.available && chat.error) ? (
          <div className="error-banner" role="alert">
            {persistenceError
              ? "模式草稿或侧栏状态未能保存，当前内容仍保留在内存中。"
              : activeMode === "chat"
                ? chat.error
                : sessionActionError ?? sendError ?? archivedError ?? error}
          </div>
        ) : null}

        {activeMode === "code" && status === "reconnecting" ? (
          <div className="reconnect-banner" role="status">
            连接中断，正在重连
            {reconnect ? `（${reconnect.attempt}/${reconnect.maxAttempts}）` : ""}…
            {error ? <span className="reconnect-reason">{error}</span> : null}
          </div>
        ) : null}

        {activeMode === "code" && connected && (!view.sessionId || noProviderHome) && tab !== "settings" ? (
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

        {activeMode === "code" && interaction && interactionKind === "permission" ? (
          <ApprovalPanel
            key={interaction.interactionId}
            interaction={interaction}
            onResolve={resolveInteraction}
          />
        ) : null}
        {activeMode === "code" && interaction && interactionKind === "userInput" ? (
          <UserInputPanel
            key={interaction.interactionId}
            interaction={interaction}
            onResolve={resolveInteraction}
          />
        ) : null}

        {activeMode === "code" && view.plan ? <PlanPanel plan={view.plan} /> : null}

        {activeMode === "code" && rewindTarget ? (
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

        {tab === "settings" ? (
          <SettingsPanel
            key={settingsSectionRequest?.nonce ?? "settings"}
            settings={providerSettings}
            loading={providerSettingsLoading}
            error={providerSettingsError}
            onRefresh={() => void refreshProviderSettings()}
            onCreate={(input) => runProviderMutation(() => createProvider(input))}
            onCreateCustom={(input) => runProviderMutation(() => createCustomProvider(input))}
            onSave={(providerId, config, metadata) => runProviderMutation(() => saveProvider(providerId, config, metadata))}
            onAddModel={(providerId, modelId, config) => runProviderMutation(() => addProviderModel(providerId, modelId, config))}
            onSaveModel={(input) => runProviderMutation(() => saveProviderModel(input))}
            onDeleteModel={deleteProviderModel}
            onSetModelEnabled={setProviderModelEnabled}
            onDeleteProvider={deleteProvider}
            onTestModel={activeMode === "chat" && !codeEnabled ? chat.actions.testModel : testProviderModel}
            chatSettings={
              <ChatSettingsPanel
                settings={chat.searchSettings}
                error={chat.error}
                onUpdate={chat.actions.updateSearchSettings}
                onSaveCredential={chat.actions.saveStandaloneSearchCredential}
                onDeleteCredential={chat.actions.deleteStandaloneSearchCredential}
                onTest={chat.actions.testSearch}
                onRefresh={chat.actions.refreshSearchSettings}
              />
            }
            onRunCommand={runCommand}
            requestedSettingsSection={settingsSectionRequest}
          />
        ) : activeMode === "chat" ? (
          <>
            {codeRunActive || codePending ? (
              <div className="chat-code-background" role="status">
                <span>{codePending ? "Code 会话仍在等待授权" : "Code 会话仍在运行"}</span>
                <button type="button" className="text-action" onClick={() => changeMode("code")}>
                  返回 Code
                </button>
              </div>
            ) : null}
            <ChatWorkspace
              chat={chat}
              draft={draft}
              onDraftChange={setDraft}
              onDraftAccepted={acceptChatDraft}
              readingPositions={readingPositions}
              onSavePosition={setReadingPosition}
              onOpenSettings={() => {
                setSettingsSectionRequest({ nonce: Date.now(), section: "providers" });
                setTab("settings");
              }}
              onOpenSearchSettings={() => {
                setSettingsSectionRequest({ nonce: Date.now(), section: "chat" });
                setTab("settings");
              }}
              onOpenSource={openChatSources}
            />
          </>
        ) : unsupportedMode ? (
          <UnsupportedModeView
            mode={activeMode}
            draft={draft}
            onDraftChange={setDraft}
            codeRunning={codeRunActive}
            codePending={codePending}
            onReturnCode={() => changeMode("code")}
          />
        ) : codeHome ? (
          <HomeView
            projectName={projectName}
            projectPath={workspacePath}
            hasProject={Boolean(workspacePath)}
            branch={gitBranch}
            onOpenFolder={() => runCommand("open-workspace")}
            onQuickStart={requestQuickStart}
          >
            {composer}
          </HomeView>
        ) : (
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
        )}

        {activeMode === "code" && tab !== "settings" ? (
          <>
            {!codeHome ? <TaskDock todos={todos} /> : null}
            {!codeHome ? composer : null}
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
            {mentionOpen ? (
              <ComposerMentionMenu
                anchorRef={composerRef}
                items={mentionItems}
                selectedIndex={mentionIndex}
                loading={mentionLoading}
                error={mentionError}
                onHover={setMentionIndex}
                onSelect={selectMention}
                onClose={() => {
                  setMentionOpen(false);
                  setMentionTrigger(undefined);
                }}
              />
            ) : null}
          </>
        ) : null}

        {tab !== "settings" ? activeMode === "code" ? (
          <footer className="statusbar" aria-label="会话统计">
            <span className={`conn-state ${connected ? "connected" : "disconnected"}`} role="status">
              <span className="conn-dot" aria-hidden="true" />
              <span>{connected ? "本地已连接" : status === "reconnecting" ? "重连中" : "未连接"}</span>
            </span>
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
          </footer>
        ) : activeMode === "chat" ? (
          <ChatStatusbar chat={chat} />
        ) : (
          <footer className="statusbar mode-statusbar" aria-label="模式状态">
            <span className={`conn-state ${connected ? "connected" : "disconnected"}`}>
              <span className="conn-dot" aria-hidden="true" />
              {connected ? "本地已连接" : "未连接"}
            </span>
            <span className="statusbar-spacer" />
            <span>上下文 —</span>
          </footer>
        ) : null}
      </main>

      {activeMode === "chat" && tab !== "settings" ? (
        <SourceDrawer
          open={chatSourceOpen}
          snapshot={chatSourceTarget}
          selectedSourceId={chatSelectedSourceId}
          onSelect={setChatSelectedSourceId}
          onClose={closeChatSources}
          returnFocusRef={chatSourceReturnFocusRef}
        />
      ) : null}

      {detailOpen && activeMode === "code" && tab !== "settings" ? (
        <DetailPanel activeTab={detailTab} onTabChange={setDetailTab} onClose={() => {
          setDetailOpen(false);
          detailTriggerRef.current?.focus();
        }}>
          {detailTab === "trace" ? <TraceView rows={rows} /> : detailTab === "context" ? (
            <ContextTimelineView
              insights={insights}
              loading={insightsLoading}
              error={insightsError}
              onRetry={() => void refreshInsights()}
            />
          ) : detailTab === "mcp" ? capabilitiesView : (
            <div className="detail-chat-summary">
              <h2>对话</h2>
              <p>消息与工具进度在主画布显示。此抽屉保留轨迹、上下文和能力详情。</p>
            </div>
          )}
        </DetailPanel>
      ) : null}

      {activeMode === "code" && showContext ? (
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
            setDetailTab("context");
            setDetailOpen(true);
          }}
          onOpenSubagent={(childSessionId) => {
            setShowContext(false);
            changeMode("code");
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
      {composerContextMenu ? (
        <ContextMenu
          x={composerContextMenu.x}
          y={composerContextMenu.y}
          items={composerContextItems}
          onClose={() => setComposerContextMenu(undefined)}
        />
      ) : null}
      {quickStartPrompt ? (
        <ConfirmDialog
          title="输入框已有内容"
          description={`“${quickStartPrompt.label}”只填入草稿，不会自动发送。选择如何保留当前内容。`}
          confirmLabel="替换"
          cancelLabel="取消"
          busy={false}
          onCancel={() => setQuickStartPrompt(undefined)}
          onConfirm={() => applyQuickStart(true)}
          alternateLabel="追加到末尾"
          onAlternate={() => applyQuickStart(false)}
        />
      ) : null}
      {paletteOpen ? (
        <CommandPalette
          commands={paletteCommands}
          onRun={runCommand}
          onClose={closePalette}
        />
      ) : null}
      {helpOpen ? <ShortcutHelp onClose={() => setHelpOpen(false)} /> : null}
    </div>
  );
}

function sessionStatusForRail(session: any): boolean {
  return session?.phase === "running" || session?.phase === "prewarming" || Boolean(session?.pendingInteraction) || Boolean(session?.pendingInteractionSummary) || Boolean(session?.hasCompactWork) || Boolean(session?.hasBackgroundWork);
}

function ModeSidebar({
  mode,
  query,
  onQueryChange,
  onCollapse,
  onCloseMobile,
  onReturnCode,
}: {
  mode: AppMode;
  query: string;
  onQueryChange: (value: string) => void;
  onCollapse: () => void;
  onCloseMobile: () => void;
  onReturnCode: () => void;
}) {
  const label = mode === "chat" ? "对话" : "工作";
  return (
    <aside className="sidebar mode-sidebar" aria-label={`${label}导航`}>
      <div className="brand">
        <BrandMark size={28} />
        <span className="brand-name">dcode</span>
        <button type="button" className="icon-button" aria-label="收起侧边栏" onClick={onCollapse}>
          <Icon name="panel-left" />
        </button>
      </div>
      <label className="session-search-wrap mode-sidebar-search">
        <Icon name="search" size={14} />
        <input
          className="session-search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder={`搜索${label}`}
          aria-label={`搜索${label}`}
        />
      </label>
      <div className="mode-sidebar-empty">
        <Icon name={mode === "chat" ? "chat" : "work"} size={28} />
        <strong>{label}服务尚未接入</strong>
        <p>当前只保存本地草稿，不会创建会话、任务或调用 Code 工具。</p>
        <button type="button" className="button" onClick={onReturnCode}>返回 Code</button>
      </div>
      <button type="button" className="new-session mode-sidebar-close" onClick={onCloseMobile}>
        <Icon name="panel-left" size={15} />
        收起导航
      </button>
    </aside>
  );
}

function UnsupportedModeView({
  mode,
  draft,
  onDraftChange,
  codeRunning,
  codePending,
  onReturnCode,
}: {
  mode: AppMode;
  draft: string;
  onDraftChange: (value: string) => void;
  codeRunning: boolean;
  codePending: boolean;
  onReturnCode: () => void;
}) {
  const chat = mode === "chat";
  return (
    <section className="unsupported-mode-view" aria-label={chat ? "对话模式尚未接入" : "工作模式尚未接入"}>
      <div className="unsupported-mode-content">
        <BrandMark size={64} />
        <h1>{chat ? "今天想聊点什么？" : "想完成什么工作？"}</h1>
        <div className="unsupported-mode-banner" role="status">
          <Icon name="info" size={18} />
          <div>
            <strong>{chat ? "独立对话服务尚未接入" : "独立工作服务尚未接入"}</strong>
            <p>这里可以保存草稿，但发送、附件、联网与交付能力暂不可用。请求不会发送给具有工具执行权限的 Code 代理。</p>
          </div>
        </div>
        {codeRunning || codePending ? (
          <div className="unsupported-code-run">
            <span>{codePending ? "Code 会话正在等待授权" : "Code 会话仍在运行"}</span>
            <button type="button" className="button" onClick={onReturnCode}>返回 Code 处理</button>
          </div>
        ) : null}
        <textarea
          className="mode-draft-input"
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
          placeholder={chat ? "输入聊天草稿…" : "输入任务要求或资料…"}
          aria-label={chat ? "对话草稿" : "工作草稿"}
        />
        <div className="unsupported-mode-actions">
          <span>草稿按模式独立保存</span>
          <button type="button" className="button primary" disabled>发送（未接入）</button>
        </div>
      </div>
    </section>
  );
}

async function invokeWindowCommand(command: string): Promise<void> {
  if (typeof window !== "undefined" && window.dcodeDesktop?.runWindowCommand) {
    await window.dcodeDesktop.runWindowCommand(command);
    return;
  }
  if (command.startsWith("edit-")) {
    const action = command.slice("edit-".length);
    document.execCommand(action === "select-all" ? "selectAll" : action);
    return;
  }
  throw new Error("当前浏览器不支持这个桌面命令");
}

function WindowControls() {
  if (typeof window === "undefined") return null;
  const bridge = window.dcodeDesktop;
  if (!bridge?.runWindowCommand) return null;
  const run = (command: string) => {
    void bridge.runWindowCommand?.(command);
  };
  return (
    <div className="window-controls" aria-label="窗口控制">
      <button type="button" aria-label="最小化" title="最小化" onClick={() => run("minimize")}>
        <Icon name="window-minimize" size={16} />
      </button>
      <button type="button" aria-label="最大化或还原" title="最大化或还原" onClick={() => run("maximize")}>
        <Icon name="window-maximize" size={14} />
      </button>
      <button type="button" className="window-close" aria-label="关闭" title="关闭" onClick={() => run("close")}>
        <Icon name="window-close" size={16} />
      </button>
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
  availability: _availability,
  onRewind: _onRewind,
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
  mentionOpen,
  mentionActiveId,
  references,
  onRemoveReference,
  onAddContext,
  home,
  disabled,
  running,
  sendDisabled,
  providers,
  config,
  model,
  mode,
  onSwitchModel,
  onSwitchMode,
  autoOpenModel,
  autoOpenMode,
  onKeyDown,
  onContextMenu,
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
  mentionOpen: boolean;
  mentionActiveId?: string;
  references: WorkspaceFileEntry[];
  onRemoveReference: (path: string) => void;
  onAddContext: () => void;
  home: boolean;
  disabled: boolean;
  running: boolean;
  sendDisabled: boolean;
  providers: any[];
  config: any;
  model: string;
  mode: AccessMode;
  onSwitchModel: (providerId: string, modelId: string, thought?: string) => Promise<void>;
  onSwitchMode: (mode: AccessMode) => Promise<void>;
  autoOpenModel?: boolean;
  autoOpenMode?: boolean;
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  onContextMenu: (event: ReactMouseEvent<HTMLTextAreaElement>) => void;
  onSend: () => void;
  onStop: () => void;
}) {
  const MAX_COMPOSER_HEIGHT = 280;
  useLayoutEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    const maxHeight = MAX_COMPOSER_HEIGHT;
    const nextHeight = Math.min(Math.max(element.scrollHeight, 44), maxHeight);
    element.style.height = `${nextHeight}px`;
    element.style.overflowY = element.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [draft, textareaRef]);

  return (
    <section className={`composer${home ? " composer-home" : ""}`} aria-label="输入区" ref={sectionRef}>
      <textarea
        ref={textareaRef}
        value={draft}
        onChange={onChange}
        onCompositionStart={onCompositionStart}
        onCompositionEnd={onCompositionEnd}
        onKeyDown={onKeyDown}
        onContextMenu={onContextMenu}
        placeholder="描述任务，输入 @ 引用文件，/ 使用命令"
        aria-label="任务输入"
        rows={1}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={slashOpen || mentionOpen}
        aria-controls={mentionOpen ? COMPOSER_MENTION_MENU_ID : slashOpen ? COMPOSER_COMMAND_MENU_ID : undefined}
        aria-activedescendant={mentionOpen ? mentionActiveId : slashOpen ? slashActiveId : undefined}
      />
      {references.length > 0 ? (
        <div className="composer-references" aria-label="已引用文件">
          {references.map((reference) => (
            <span key={reference.path} className="composer-reference" title={reference.path}>
              <Icon name={reference.type === "directory" ? "folder" : "file"} size={13} />
              <span>{reference.relativePath}</span>
              <button
                type="button"
                aria-label={`移除引用 ${reference.relativePath}`}
                onClick={() => onRemoveReference(reference.path)}
              >
                <Icon name="close" size={12} />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <div className="composer-actions">
        <button type="button" className="composer-add" aria-label="引用工作区文件" title="引用工作区文件" onClick={onAddContext}>
          <Icon name="plus" size={16} />
        </button>
        <span className="composer-divider" aria-hidden="true" />
        <ModelMenu
          providers={providers}
          config={config}
          fallbackLabel={model}
          disabled={disabled}
          autoOpen={autoOpenModel}
          onSwitch={onSwitchModel}
        />
        <ModeMenu
          mode={mode}
          disabled={disabled}
          autoOpen={autoOpenMode}
          onSelect={onSwitchMode}
        />
        <span className="composer-spacer" />
        {running ? (
          <button className="send-button stop" type="button" aria-label="停止" onClick={onStop}>
            <Icon name="stop" size={16} />
          </button>
        ) : (
          <button
            className="send-button"
            type="button"
            disabled={sendDisabled}
            aria-label="发送消息"
            onClick={onSend}
          >
            <Icon name="send" size={18} />
          </button>
        )}
      </div>
    </section>
  );
}
