import { useCallback, useEffect, useRef, useState } from "react";
import { ZCodeSessionClient, type ConnectionStatus } from "../zcode/connection";
import type { InteractionAnswer } from "../zcode/interaction";
import type { ReconnectState } from "../zcode/reconnect";
import { emptyView, type Row, type SessionView } from "../zcode/rows";
import { recordEvent } from "./diagnostics";
import { onUiStorageFailure, uiStorage } from "../zcode/storage";
import type { McpServerItem } from "../zcode/mcp";
import { upsertArchivedSession, type ArchivedSession } from "../zcode/sessions";
import type { AgentItem, CommandItem, SkillItem, WorkspaceSlashCommandItem } from "../zcode/capabilities";
import type { FileRewindPreview } from "../zcode/rewind";
import type { DirectoryListing } from "../zcode/directories";
import type { ProviderSettingsView } from "@zcode/services";
import type { BackgroundBashOutputResult } from "@zcode/shared/zcode-protocol-v4";
import type { GitRepositorySummary, WorkspaceFileEntry } from "@zcode/shared";
import type { SessionInsights } from "../zcode/sessionInsights";
import {
  normalizeGenerationRequestMetrics,
  type GenerationRequestMetrics,
} from "../zcode/generationMetrics";
import {
  addWorkspace as addWorkspaceEntry,
  defaultWorkspaceEntry,
  loadWorkspaceRegistry,
  removeWorkspace as removeWorkspaceEntry,
  renameWorkspace as renameWorkspaceEntry,
  saveWorkspaceRegistry,
  setActiveWorkspace,
  type WorkspaceEntry,
  type WorkspaceRegistry,
} from "../zcode/workspaces";

export interface ZCodeSessionState {
  view: SessionView;
  status: ConnectionStatus;
  error?: string;
  reconnect?: ReconnectState;
  osUser?: string;
  workspaces: WorkspaceEntry[];
  workspacePath?: string;
  workspaceBusy: boolean;
  addWorkspace: (path: string, label?: string) => Promise<void>;
  listDirectory: (path: string, includeHidden?: boolean) => Promise<DirectoryListing>;
  getSystemInfo: () => Promise<{ homedir: string; platform: string }>;
  searchWorkspaceFiles: (query: string) => Promise<WorkspaceFileEntry[]>;
  checkWorkspaceFiles: (paths: string[]) => Promise<Array<{ path: string; exists: boolean }>>;
  workspaceGit?: GitRepositorySummary;
  removeWorkspace: (path: string) => void;
  renameWorkspace: (path: string, label: string) => void;
  switchWorkspace: (path: string) => void;
  send: (text: string) => Promise<void>;
  stop: () => Promise<void>;
  cancelBackgroundWork: (workId: string) => Promise<void>;
  readBackgroundBashOutput: (workId: string) => Promise<BackgroundBashOutputResult>;
  newSession: () => Promise<boolean>;
  newSessionBusy: boolean;
  openSession: (sessionId: string) => void;
  switchModel: (providerId: string, modelId: string, thought?: string) => Promise<void>;
  switchMode: (mode: "plan" | "build" | "guarded" | "yolo") => Promise<void>;
  resolveInteraction: (interactionId: string, answer: InteractionAnswer) => Promise<void>;
  mcpServers: McpServerItem[];
  mcpLoading: boolean;
  mcpError?: string;
  refreshMcp: () => Promise<void>;
  skills: SkillItem[];
  skillsLoading: boolean;
  skillsError?: string;
  refreshSkills: () => Promise<void>;
  commands: CommandItem[];
  commandsLoading: boolean;
  commandsError?: string;
  refreshCommands: () => Promise<void>;
  agents: AgentItem[];
  agentsLoading: boolean;
  agentsError?: string;
  workspaceSlashCommands: WorkspaceSlashCommandItem[];
  composerCatalogLoading: boolean;
  refreshComposerCatalogs: () => Promise<void>;
  renameSession: (sessionId: string, title: string) => Promise<void>;
  archiveSession: (sessionId: string) => Promise<void>;
  unarchiveSession: (session: ArchivedSession) => Promise<void>;
  archivedSessions: ArchivedSession[];
  archivedLoading: boolean;
  archivedError?: string;
  refreshArchivedSessions: () => Promise<void>;
  previewFileRewind: (row: Row) => Promise<FileRewindPreview>;
  applyFileRewind: (row: Row) => Promise<{
    applied: boolean;
    response: string;
    preview: FileRewindPreview;
  }>;
  providerSettings?: ProviderSettingsView;
  providerSettingsLoading: boolean;
  providerSettingsError?: string;
  refreshProviderSettings: () => Promise<void>;
  insights?: SessionInsights;
  insightsLoading: boolean;
  insightsError?: string;
  refreshInsights: () => Promise<void>;
  lastRequestMetrics?: GenerationRequestMetrics;
  createProvider: (input: {
    templateId?: string;
    providerName?: string;
    initialConfig: Record<string, any>;
  }) => Promise<{ providerId: string }>;
  createCustomProvider: (input: {
    providerName?: string;
    initialConfig: Record<string, any>;
    models: Array<{ modelId: string; config: Record<string, any> }>;
  }) => Promise<{ modelErrors: Array<{ modelId: string; error: string }> }>;
  addProviderModel: (
    providerId: string,
    modelId: string,
    config: Record<string, any>,
  ) => Promise<void>;
  saveProviderModel: (input: {
    providerId: string;
    originalModelId: string;
    nextModelId: string;
    config: Record<string, any>;
    basedOnRevision: number;
  }) => Promise<void>;
  deleteProviderModel: (providerId: string, modelId: string) => Promise<void>;
  setProviderModelEnabled: (
    providerId: string,
    modelId: string,
    enabled: boolean,
  ) => Promise<void>;
  deleteProvider: (providerId: string) => Promise<void>;
  testProviderModel: (
    providerId: string,
    modelId: string,
  ) => Promise<{ success: boolean; message?: string }>;
  saveProvider: (
    providerId: string,
    config: Record<string, any>,
    metadata?: { providerName?: string; templateId?: string; enabled?: boolean },
  ) => Promise<void>;
  sessionError?: string;
  sessionBootstrapping: boolean;
  retrySession: () => Promise<boolean>;
}

export function useZCodeSession(): ZCodeSessionState {
  const [view, setView] = useState<SessionView>(emptyView);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [error, setError] = useState<string>();
  const [reconnect, setReconnect] = useState<ReconnectState>();
  const [osUser, setOsUser] = useState<string>();
  const [mcpServers, setMcpServers] = useState<McpServerItem[]>([]);
  const [mcpLoading, setMcpLoading] = useState(false);
  const [mcpError, setMcpError] = useState<string>();
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [skillsLoading, setSkillsLoading] = useState(false);
  const [skillsError, setSkillsError] = useState<string>();
  const [commands, setCommands] = useState<CommandItem[]>([]);
  const [commandsLoading, setCommandsLoading] = useState(false);
  const [commandsError, setCommandsError] = useState<string>();
  const [agents, setAgents] = useState<AgentItem[]>([]);
  const [agentsLoading, setAgentsLoading] = useState(false);
  const [agentsError, setAgentsError] = useState<string>();
  const [workspaceSlashCommands, setWorkspaceSlashCommands] = useState<WorkspaceSlashCommandItem[]>(
    [],
  );
  const composerCatalogKey = useRef("");
  const [providerSettings, setProviderSettings] = useState<ProviderSettingsView>();
  const [providerSettingsLoading, setProviderSettingsLoading] = useState(false);
  const [providerSettingsError, setProviderSettingsError] = useState<string>();
  const [insights, setInsights] = useState<SessionInsights>();
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState<string>();
  const [lastRequestMetrics, setLastRequestMetrics] = useState<GenerationRequestMetrics>();
  const [sessionError, setSessionError] = useState<string>();
  const [sessionBootstrapping, setSessionBootstrapping] = useState(false);
  const [newSessionBusy, setNewSessionBusy] = useState(false);
  const [archivedSessions, setArchivedSessions] = useState<ArchivedSession[]>([]);
  const [archivedLoading, setArchivedLoading] = useState(false);
  const [archivedError, setArchivedError] = useState<string>();
  const [registry, setRegistry] = useState<WorkspaceRegistry>({ entries: [] });
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [workspaceBusy, setWorkspaceBusy] = useState(false);
  const [workspaceGit, setWorkspaceGit] = useState<GitRepositorySummary>();
  const clientRef = useRef<ZCodeSessionClient | null>(null);
  const newSessionFlightRef = useRef<{ client: ZCodeSessionClient; promise: Promise<boolean> } | undefined>(undefined);
  const archivedRequestId = useRef(0);
  const insightsRequestId = useRef(0);
  const activeWorkspace = registry.activePath;

  const refreshInsights = useCallback(async () => {
    const client = clientRef.current;
    if (!client || !client.isWorkspaceReady() || !view.sessionId) return;
    const requestId = ++insightsRequestId.current;
    setInsightsLoading(true);
    setInsightsError(undefined);
    try {
      const next = await client.loadSessionInsights();
      if (clientRef.current !== client || requestId !== insightsRequestId.current) return;
      setInsights(next ?? undefined);
    } catch (cause) {
      if (clientRef.current !== client || requestId !== insightsRequestId.current) return;
      setInsightsError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (clientRef.current === client && requestId === insightsRequestId.current) {
        setInsightsLoading(false);
      }
    }
  }, [view.sessionId]);

  const refreshArchivedSessions = useCallback(async () => {
    const client = clientRef.current;
    if (!client || !client.isWorkspaceReady()) return;
    const requestId = ++archivedRequestId.current;
    setArchivedLoading(true);
    setArchivedError(undefined);
    try {
      const sessions = await client.loadArchivedSessions();
      if (clientRef.current !== client || requestId !== archivedRequestId.current) return;
      setArchivedSessions(sessions);
    } catch (cause) {
      if (clientRef.current !== client || requestId !== archivedRequestId.current) return;
      setArchivedError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (clientRef.current === client && requestId === archivedRequestId.current) {
        setArchivedLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let info: any;
      try {
        const response = await fetch("/api/server-info", { cache: "no-store" });
        info = response.ok ? await response.json() : undefined;
      } catch {
        info = undefined;
      }
      if (cancelled) return;
      const nextOsUser = typeof info?.identity?.osUser === "string" ? info.identity.osUser.trim() : "";
      setOsUser(nextOsUser || undefined);
      setRegistry(loadWorkspaceRegistry(uiStorage, defaultWorkspaceEntry(info)));
      setWorkspaceReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(
    () =>
      onUiStorageFailure(({ operation, key }) => {
        recordEvent({
          kind: "error",
          message: "UI 状态保存失败",
          detail: `${operation} ${key}；当前会话使用浏览器回退存储`,
        });
      }),
    [],
  );

  useEffect(() => {
    if (!workspaceReady) return;
    let active = true;
    const client = new ZCodeSessionClient({
      workspacePath: activeWorkspace,
      onView: (next) => {
        if (active) setView(next);
      },
      onStatus: (next, message, nextReconnect) => {
        if (!active) return;
        setStatus(next);
        setError(message);
        setReconnect(nextReconnect);
        if (next === "connected") {
          recordEvent({ kind: "connection", message: "连接成功" });
        } else if (next === "reconnecting") {
          recordEvent({
            kind: "connection",
            message: message ?? "连接断开",
            detail: nextReconnect
              ? `attempt ${nextReconnect.attempt}/${nextReconnect.maxAttempts}`
              : undefined,
          });
        } else if (next === "error" && message) {
          recordEvent({ kind: "error", message });
        }
      },
      onWorkspaceSlashCommands: (next) => {
        if (!active) return;
        setWorkspaceSlashCommands(next);
      },
      onSessionError: (message) => {
        if (!active) return;
        setSessionError(message);
      },
      onSessionBootstrapState: (state) => {
        if (!active) return;
        setSessionBootstrapping(state === "loading");
      },
      onArchiveMembershipChanged: refreshArchivedSessions,
      onModelRequestMetrics: (fact) => {
        const next = normalizeGenerationRequestMetrics(fact, fact.sessionId);
        if (!next) return;
        setLastRequestMetrics((current) => {
          if (current?.sessionId === next.sessionId && current.eventSeq >= next.eventSeq) {
            return current;
          }
          return next;
        });
      },
    });
    clientRef.current = client;
    archivedRequestId.current += 1;
    setArchivedSessions([]);
    setArchivedLoading(false);
    setArchivedError(undefined);
    insightsRequestId.current += 1;
    setInsights(undefined);
    setInsightsLoading(false);
    setInsightsError(undefined);
    setLastRequestMetrics(undefined);
    setWorkspaceGit(undefined);
    setView(emptyView());
    setStatus("connecting");
    setError(undefined);
    setReconnect(undefined);
    setSessionError(undefined);
    setSessionBootstrapping(false);
    setWorkspaceSlashCommands([]);
    composerCatalogKey.current = "";
    void client.connect().catch(() => undefined);
    return () => {
      active = false;
      client.close();
      if (clientRef.current === client) clientRef.current = null;
    };
  }, [workspaceReady, activeWorkspace, refreshArchivedSessions]);

  useEffect(() => {
    insightsRequestId.current += 1;
    setInsights(undefined);
    setInsightsLoading(false);
    setInsightsError(undefined);
    setLastRequestMetrics(undefined);
  }, [view.sessionId, view.logEpoch]);

  useEffect(() => {
    if (status !== "connected" || !activeWorkspace) return;
    const client = clientRef.current;
    if (!client) return;
    let active = true;
    void client.getWorkspaceGitSummary().then((summary) => {
      if (active && clientRef.current === client) setWorkspaceGit(summary);
    });
    return () => {
      active = false;
    };
  }, [activeWorkspace, status]);

  useEffect(() => {
    if (status !== "connected" || !activeWorkspace) return;
    void refreshArchivedSessions();
  }, [activeWorkspace, refreshArchivedSessions, status]);

  useEffect(() => {
    if (!workspaceReady) return;
    saveWorkspaceRegistry(uiStorage, registry);
  }, [registry, workspaceReady]);

  const send = useCallback(async (text: string) => {
    await clientRef.current?.send(text);
  }, []);

  const stop = useCallback(async () => {
    await clientRef.current?.stop();
  }, []);

  const cancelBackgroundWork = useCallback(async (workId: string) => {
    const client = clientRef.current;
    if (!client) throw new Error("客户端未连接");
    await client.cancelBackgroundWork(workId);
  }, []);

  const readBackgroundBashOutput = useCallback(async (workId: string) => {
    const client = clientRef.current;
    if (!client) throw new Error("客户端未连接");
    return client.readBackgroundBashOutput(workId);
  }, []);

  const newSession = useCallback(async () => {
    const client = clientRef.current;
    if (!client) return false;
    if (newSessionFlightRef.current?.client === client) return newSessionFlightRef.current.promise;
    const promise = (async () => {
      setNewSessionBusy(true);
      try {
        await client.ensureSession();
        await client.createSession();
        return true;
      } catch {
        return false;
      } finally {
        setNewSessionBusy(false);
      }
    })();
    newSessionFlightRef.current = { client, promise };
    void promise.finally(() => {
      if (newSessionFlightRef.current?.promise === promise) {
        newSessionFlightRef.current = undefined;
        setNewSessionBusy(false);
      }
    });
    return promise;
  }, []);

  const retrySession = useCallback(async () => {
    const client = clientRef.current;
    if (!client) return false;
    return client.ensureSession();
  }, []);

  const openSession = useCallback((sessionId: string) => {
    void clientRef.current?.openSession(sessionId).catch(() => undefined);
  }, []);

  const addWorkspace = useCallback(async (path: string, label?: string) => {
    const client = clientRef.current;
    if (!client) throw new Error("连接未就绪，无法校验工作区");
    setWorkspaceBusy(true);
    try {
      const validated = await client.ensureWorkspace(path);
      const name = label?.trim() || validated.name;
      setRegistry((current) =>
        setActiveWorkspace(
          addWorkspaceEntry(current, { path: validated.path, label: name }),
          validated.path,
        ),
      );
      recordEvent({ kind: "action", message: `添加工作区 ${validated.path}` });
    } finally {
      setWorkspaceBusy(false);
    }
  }, []);

  const listDirectory = useCallback(
    async (path: string, includeHidden = false): Promise<DirectoryListing> => {
      const client = clientRef.current;
      if (!client) throw new Error("连接未就绪，无法浏览目录");
      return client.listDirectory(path, includeHidden);
    },
    [],
  );

  const getSystemInfo = useCallback(async (): Promise<{ homedir: string; platform: string }> => {
    const desktop = window.dcodeDesktop;
    if (desktop?.getInfo) {
      const info = await desktop.getInfo();
      if (info.realHome) return { homedir: info.realHome, platform: desktop.platform };
    }
    const client = clientRef.current;
    if (!client) throw new Error("连接未就绪，无法读取系统信息");
    return client.getSystemInfo();
  }, []);

  const searchWorkspaceFiles = useCallback(async (query: string) => {
    const client = clientRef.current;
    if (!client) throw new Error("连接未就绪，无法搜索工作区文件");
    return client.searchWorkspaceFiles(query);
  }, []);

  const checkWorkspaceFiles = useCallback(async (paths: string[]) => {
    const client = clientRef.current;
    if (!client) throw new Error("连接未就绪，无法校验引用文件");
    return client.checkWorkspaceFiles(paths);
  }, []);

  const switchWorkspace = useCallback((path: string) => {
    setRegistry((current) => setActiveWorkspace(current, path));
  }, []);

  const removeWorkspace = useCallback((path: string) => {
    setRegistry((current) => removeWorkspaceEntry(current, path));
  }, []);

  const renameWorkspace = useCallback((path: string, label: string) => {
    setRegistry((current) => renameWorkspaceEntry(current, path, label));
  }, []);

  const switchModel = useCallback(async (providerId: string, modelId: string, thought = "") => {
    await clientRef.current?.switchModel(providerId, modelId, thought);
  }, []);

  const switchMode = useCallback(
    async (mode: "plan" | "build" | "guarded" | "yolo") => {
      await clientRef.current?.switchCollaborationMode(mode);
    },
    [],
  );

  const resolveInteraction = useCallback(async (interactionId: string, answer: InteractionAnswer) => {
    await clientRef.current?.resolveInteraction(interactionId, answer);
  }, []);

  const refreshMcp = useCallback(async () => {
    if (!clientRef.current) return;
    setMcpLoading(true);
    setMcpError(undefined);
    try {
      const items = await clientRef.current.loadMcpServers();
      setMcpServers(items);
    } catch (cause) {
      setMcpError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setMcpLoading(false);
    }
  }, []);

  const refreshSkills = useCallback(async () => {
    if (!clientRef.current) return;
    setSkillsLoading(true);
    setSkillsError(undefined);
    try {
      setSkills(await clientRef.current.loadSkills());
    } catch (cause) {
      setSkillsError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSkillsLoading(false);
    }
  }, []);

  const refreshCommands = useCallback(async () => {
    if (!clientRef.current) return;
    setCommandsLoading(true);
    setCommandsError(undefined);
    try {
      setCommands(await clientRef.current.loadCommands());
    } catch (cause) {
      setCommandsError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setCommandsLoading(false);
    }
  }, []);

  const refreshAgents = useCallback(async () => {
    if (!clientRef.current) return;
    setAgentsLoading(true);
    setAgentsError(undefined);
    try {
      setAgents(await clientRef.current.loadSubagents());
    } catch (cause) {
      setAgentsError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setAgentsLoading(false);
    }
  }, []);

  /** Warm the slash palette once per workspace after the session is usable. */
  const refreshComposerCatalogs = useCallback(async () => {
    await Promise.all([refreshCommands(), refreshSkills(), refreshAgents()]);
  }, [refreshAgents, refreshCommands, refreshSkills]);

  useEffect(() => {
    if (status === "reconnecting") composerCatalogKey.current = "";
    if (status !== "connected" || !activeWorkspace) return;
    const key = activeWorkspace.toLowerCase();
    if (composerCatalogKey.current === key) return;
    composerCatalogKey.current = key;
    void refreshComposerCatalogs();
  }, [activeWorkspace, refreshComposerCatalogs, status]);

  const renameSession = useCallback(async (sessionId: string, title: string) => {
    await clientRef.current?.renameSession(sessionId, title);
    setView((current) => ({
      ...current,
      sessions: current.sessions.map((session: any) =>
        session.sessionId === sessionId ? { ...session, title } : session,
      ),
      meta: current.sessionId === sessionId ? { ...current.meta, title } : current.meta,
    }));
  }, []);

  const archiveSession = useCallback(async (sessionId: string) => {
    const client = clientRef.current;
    if (!client) throw new Error("客户端未连接");
    const archived = await client.archiveSession(sessionId);
    if (clientRef.current !== client) return;
    archivedRequestId.current += 1;
    setArchivedLoading(false);
    setArchivedError(undefined);
    setArchivedSessions((current) => upsertArchivedSession(current, archived));
    void refreshArchivedSessions();
  }, [refreshArchivedSessions]);

  const unarchiveSession = useCallback(async (session: ArchivedSession) => {
    const client = clientRef.current;
    if (!client) throw new Error("客户端未连接");
    await client.unarchiveSession(session.sessionId);
    if (clientRef.current !== client) return;
    archivedRequestId.current += 1;
    setArchivedLoading(false);
    setArchivedError(undefined);
    setArchivedSessions((current) =>
      current.filter((item) => item.sessionId !== session.sessionId),
    );
    void refreshArchivedSessions();
  }, [refreshArchivedSessions]);

  const previewFileRewind = useCallback(async (row: Row) => {
    const client = clientRef.current;
    if (!client) throw new Error("客户端未连接");
    return client.previewFileRewind(row);
  }, []);

  const applyFileRewind = useCallback(async (row: Row) => {
    const client = clientRef.current;
    if (!client) throw new Error("客户端未连接");
    return client.applyFileRewind(row);
  }, []);

  const refreshProviderSettings = useCallback(async () => {
    if (!clientRef.current) return;
    setProviderSettingsLoading(true);
    setProviderSettingsError(undefined);
    try {
      const view = await clientRef.current.loadProviderSettings();
      if ((view?.providerTemplates?.length ?? 0) === 0) {
        // 冷启动时内置 Provider 模板可能还没写入 Registry；稍后重试一次，不要求用户手动刷新。
        await new Promise((resolve) => setTimeout(resolve, 1200));
        setProviderSettings(await clientRef.current.loadProviderSettings());
      } else {
        setProviderSettings(view);
      }
    } catch (cause) {
      setProviderSettingsError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setProviderSettingsLoading(false);
    }
  }, []);

  const createProvider = useCallback(
    async (input: {
      templateId?: string;
      providerName?: string;
      initialConfig: Record<string, any>;
    }) => {
      const client = clientRef.current;
      if (!client) throw new Error("客户端未连接");
      const result = await client.createProvider(input);
      setProviderSettings(result.view);
      // The first Provider changes the app from "no model" to usable; retry
      // the session in place instead of asking the user to reload.
      await client.ensureSession();
      return { providerId: result.providerId };
    },
    [],
  );

  const createCustomProvider = useCallback(
    async (input: {
      providerName?: string;
      initialConfig: Record<string, any>;
      models: Array<{ modelId: string; config: Record<string, any> }>;
    }) => {
      const client = clientRef.current;
      if (!client) throw new Error("客户端未连接");
      const result = await client.createCustomProvider(input);
      setProviderSettings(result.view);
      // At least one model made it in: the Provider may already be usable, so
      // let the session bootstrap decide instead of blocking on partial errors.
      if (result.modelErrors.length < input.models.length) await client.ensureSession();
      return { modelErrors: result.modelErrors };
    },
    [],
  );

  const addProviderModel = useCallback(
    async (providerId: string, modelId: string, config: Record<string, any>) => {
      const client = clientRef.current;
      if (!client) throw new Error("客户端未连接");
      setProviderSettings(await client.addProviderModel(providerId, modelId, config));
      await client.ensureSession();
    },
    [],
  );

  const saveProviderModel = useCallback(
    async (input: {
      providerId: string;
      originalModelId: string;
      nextModelId: string;
      config: Record<string, any>;
      basedOnRevision: number;
    }) => {
      const client = clientRef.current;
      if (!client) throw new Error("客户端未连接");
      setProviderSettings(await client.saveProviderModel(input));
    },
    [],
  );

  const deleteProviderModel = useCallback(async (providerId: string, modelId: string) => {
    const client = clientRef.current;
    if (!client) throw new Error("客户端未连接");
    setProviderSettings(await client.deleteProviderModel(providerId, modelId));
  }, []);

  const setProviderModelEnabled = useCallback(
    async (providerId: string, modelId: string, enabled: boolean) => {
      const client = clientRef.current;
      if (!client) throw new Error("客户端未连接");
      setProviderSettings(await client.setProviderModelEnabled(providerId, modelId, enabled));
    },
    [],
  );

  const deleteProvider = useCallback(async (providerId: string) => {
    const client = clientRef.current;
    if (!client) throw new Error("客户端未连接");
    setProviderSettings(await client.deleteProvider(providerId));
  }, []);

  const testProviderModel = useCallback(async (providerId: string, modelId: string) => {
    const client = clientRef.current;
    if (!client) throw new Error("客户端未连接");
    return client.testProviderModel(providerId, modelId);
  }, []);

  const saveProvider = useCallback(
    async (
      providerId: string,
      config: Record<string, any>,
      metadata?: { providerName?: string; templateId?: string; enabled?: boolean },
    ) => {
      const client = clientRef.current;
      if (!client) throw new Error("客户端未连接");
      setProviderSettings(await client.saveProvider(providerId, config, metadata));
      await client.ensureSession();
    },
    [],
  );

  return {
    view,
    status,
    error,
    reconnect,
    osUser,
    workspaces: registry.entries,
    workspacePath: registry.activePath,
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
    agentsLoading,
    agentsError,
    workspaceSlashCommands,
    composerCatalogLoading: skillsLoading || commandsLoading || agentsLoading,
    refreshComposerCatalogs,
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
  };
}
