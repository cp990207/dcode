import { connectViaWebSocket } from "@zcode/client";
import {
  V4_WIRE_PROTOCOL_VERSION,
  type ClientHello,
} from "@zcode/shared/zcode-protocol-v4";
import { applyDeltas, applySessionsDelta, applySnapshot, emptyView, type Row, type SessionView } from "./rows";
import { normalizeMcpStatuses, type McpServerItem } from "./mcp";
import { normalizeArchivedTasks, type ArchivedSession } from "./sessions";
import {
  normalizeCommands,
  normalizeSkills,
  type CommandItem,
  type SkillItem,
} from "./capabilities";
import {
  normalizeFileRewindPreview,
  type FileRewindPreview,
} from "./rewind";
import type { ProviderSettingsView } from "@zcode/services";

export type ConnectionStatus = "connecting" | "connected" | "error" | "closed";

export interface ZCodeSessionOptions {
  onView: (view: SessionView) => void;
  onStatus: (status: ConnectionStatus, error?: string) => void;
  workspacePath?: string;
  wsUrl?: string;
}

const CLIENT_ID_KEY = "dcode-v4-client-id:v1";

function getClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing) return existing;
    const created = `dcode-${crypto.randomUUID()}`;
    localStorage.setItem(CLIENT_ID_KEY, created);
    return created;
  } catch {
    return `dcode-${crypto.randomUUID()}`;
  }
}

function normalizePath(path: string): string {
  return path.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}

function baseName(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean);
  return parts.at(-1) ?? "workspace";
}

export class ZCodeSessionClient {
  private readonly options: ZCodeSessionOptions;
  private services: any;
  private agent: any;
  private projectRoot = "";
  private projectId = "";
  private sessionId = "";
  private subscriptionId = "";
  private sessionsSubscriptionId = "";
  private clientId = getClientId();
  private disposers: Array<() => void> = [];
  private view: SessionView = emptyView();
  private closed = false;

  constructor(options: ZCodeSessionOptions) {
    this.options = options;
  }

  async connect(): Promise<void> {
    this.options.onStatus("connecting");
    try {
      const serverInfo = await fetch("/api/server-info", { cache: "no-store" }).then((response) =>
        response.ok ? response.json() : Promise.reject(new Error(`server-info ${response.status}`)),
      );
      const workspacePath =
        this.options.workspacePath ?? serverInfo?.workspaces?.[0]?.path;
      if (!workspacePath) throw new Error("server-info 未返回 workspace");

      const wsUrl =
        this.options.wsUrl ??
        `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
      this.services = await connectViaWebSocket(wsUrl);
      this.agent = this.services.zcodeAgentService;

      const hello = await this.agent.helloConversationV4();
      const clientHello: ClientHello = {
        kind: "clientHello",
        protocolVersion: V4_WIRE_PROTOCOL_VERSION,
        clientId: this.clientId,
        clientKind: "web",
        appVersion: `dcode-ui/${__APP_VERSION__}`,
        capabilities: {},
      };
      await this.agent.initializeConversationV4(clientHello);
      void hello;

      const project = await this.ensureProject(workspacePath);
      this.projectRoot = project.roots?.[0]?.rootPath ?? workspacePath;
      this.projectId = project.id;
      await this.loadModels();

      const dispose = this.agent.onDynamicConversationFrame({
        workspacePath: this.projectRoot,
      })((frame: any) => this.onFrame(frame));
      this.disposers.push(() => dispose?.dispose?.());

      const disposeIndex = this.agent.onDynamicSessionsIndexFrame({
        workspacePath: this.projectRoot,
      })((frame: any) => this.onSessionsFrame(frame));
      this.disposers.push(() => disposeIndex?.dispose?.());
      await this.subscribeSessionsIndex();

      if (!(await this.restoreSession())) {
        await this.createSession();
      }
      this.options.onStatus("connected");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.options.onStatus("error", message);
      throw error;
    }
  }

  private async ensureProject(workspacePath: string): Promise<any> {
    const projectService = this.services.projectService;
    if (!projectService) throw new Error("projectService 不可用");
    const projects = await projectService.readProjects();
    const existing = (projects ?? []).find(
      (project: any) =>
        !project.deleted &&
        (project.roots ?? []).some(
          (root: any) => normalizePath(root.rootPath) === normalizePath(workspacePath),
        ),
    );
    if (existing) return existing;
    return projectService.saveProject({
      name: baseName(workspacePath),
      roots: [workspacePath],
    });
  }

  async createSession(): Promise<void> {
    if (this.subscriptionId) {
      await this.agent
        .unsubscribeConversationV4({
          workspacePath: this.projectRoot,
          subscriptionId: this.subscriptionId,
        })
        .catch(() => undefined);
      this.subscriptionId = "";
    }

    this.removeStoredSessionId();
    this.sessionId = `sess_${crypto.randomUUID()}`;
    this.view = {
      ...emptyView(),
      sessions: this.view.sessions,
      providers: this.view.providers,
      sessionId: this.sessionId,
    };
    this.options.onView(this.view);

    const createAck = await this.agent.sendConversationCommandV4({
      workspacePath: this.projectRoot,
      projectId: this.projectId,
      envelope: this.envelope("createSession", null, {
        workspaceId: this.projectRoot,
        sessionId: this.sessionId,
      }),
    });
    if (createAck?.status !== "accepted") {
      throw new Error(`createSession 失败：${createAck?.status ?? "unknown"}`);
    }
    const createdId = createAck?.result?.sessionId;
    if (createdId) this.sessionId = createdId;

    await this.subscribeSession();
    this.storeSessionId(this.sessionId);
  }

  private async subscribeSession(): Promise<void> {
    const subscribeAck = await this.agent.subscribeConversationV4({
      workspacePath: this.projectRoot,
      sessionId: this.sessionId,
    });
    this.subscriptionId = subscribeAck?.ack?.subscriptionId ?? "";
  }

  private async subscribeSessionsIndex(): Promise<void> {
    try {
      const ack = await this.agent.subscribeSessionsIndexV4({
        workspacePath: this.projectRoot,
      });
      this.sessionsSubscriptionId = ack?.ack?.subscriptionId ?? "";
    } catch {
      /* 列表订阅失败不阻塞会话。 */
    }
  }

  private async loadModels(): Promise<void> {
    try {
      const view = await this.services.modelSelectionService.getView({ selection: null });
      this.view = { ...this.view, providers: view?.providers ?? [] };
      this.options.onView(this.view);
    } catch {
      /* 模型列表失败时保留当前模型显示。 */
    }
  }

  async loadMcpServers(): Promise<McpServerItem[]> {
    if (!this.projectRoot) throw new Error("工作区未初始化");
    const service = this.services?.mcpSyncService;
    if (!service?.listWorkspaceMcpServerStatuses) throw new Error("MCP 服务不可用");
    const result = await service.listWorkspaceMcpServerStatuses({
      workspacePath: this.projectRoot,
      mode: "connect",
    });
    return normalizeMcpStatuses(result);
  }

  async loadSkills(): Promise<SkillItem[]> {
    if (!this.projectRoot) throw new Error("工作区未初始化");
    const service = this.services?.skillsService;
    if (!service?.list) throw new Error("Skills 服务不可用");
    return normalizeSkills(await service.list({ workspacePath: this.projectRoot }));
  }

  async loadCommands(): Promise<CommandItem[]> {
    if (!this.projectRoot) throw new Error("工作区未初始化");
    const service = this.services?.commandsService;
    if (!service?.list) throw new Error("Commands 服务不可用");
    return normalizeCommands(await service.list({ workspacePath: this.projectRoot }));
  }

  async loadProviderSettings(): Promise<ProviderSettingsView> {
    const service = this.services?.providerSettingsService;
    if (!service?.getView) throw new Error("Provider 设置服务不可用");
    return service.getView();
  }

  async createProvider(input: {
    templateId: string;
    providerName?: string;
    initialConfig: Record<string, any>;
  }): Promise<ProviderSettingsView> {
    const service = this.services?.providerSettingsService;
    if (!service?.createPersonalProvider) throw new Error("Provider 设置服务不可用");
    const result = await service.createPersonalProvider(input);
    await this.loadModels();
    return result?.view ?? this.loadProviderSettings();
  }

  async saveProvider(
    providerId: string,
    config: Record<string, any>,
    metadata?: { providerName?: string; templateId?: string; enabled?: boolean },
  ): Promise<ProviderSettingsView> {
    const service = this.services?.providerSettingsService;
    if (!service?.savePersonalProviderOverlay) throw new Error("Provider 设置服务不可用");
    const view = await service.savePersonalProviderOverlay(providerId, config, metadata);
    await this.loadModels();
    return view;
  }

  async renameSession(sessionId: string, title: string): Promise<void> {
    if (!this.projectRoot) throw new Error("工作区未初始化");
    const ack = await this.agent.sendConversationCommandV4({
      workspacePath: this.projectRoot,
      projectId: this.projectId,
      envelope: this.envelope("renameSession", sessionId, { title }),
    });
    if (ack?.status !== "accepted") {
      throw new Error(`renameSession 失败：${ack?.status ?? "unknown"}`);
    }
  }

  async archiveSession(sessionId: string): Promise<void> {
    if (!this.projectRoot) throw new Error("工作区未初始化");
    const service = this.services?.zcodeTaskService;
    if (!service?.archiveTask) throw new Error("会话归档服务不可用");
    await service.archiveTask({ taskId: sessionId, workspacePath: this.projectRoot });
  }

  async unarchiveSession(sessionId: string): Promise<void> {
    if (!this.projectRoot) throw new Error("工作区未初始化");
    const service = this.services?.zcodeTaskService;
    if (!service?.unarchiveTask) throw new Error("会话归档服务不可用");
    await service.unarchiveTask({ taskId: sessionId, workspacePath: this.projectRoot });
  }

  async loadArchivedSessions(): Promise<ArchivedSession[]> {
    if (!this.projectRoot) throw new Error("工作区未初始化");
    const service = this.services?.zcodeTaskService;
    if (!service?.listArchivedTasks) throw new Error("会话归档服务不可用");
    const tasks = await service.listArchivedTasks({ workspacePath: this.projectRoot });
    return normalizeArchivedTasks(tasks);
  }

  private rowTarget(row: Row): { rowId: number; entityId: string } {
    if (typeof row?.rowId !== "number" || !row?.entityId) {
      throw new Error("该轮缺少回滚定位信息");
    }
    return { rowId: row.rowId, entityId: String(row.entityId) };
  }

  private casWatermark(): { baseRevision: number; baseLogEpoch: string } {
    if (typeof this.view.revision !== "number" || !this.view.logEpoch) {
      throw new Error("会话快照尚未就绪，请稍后重试");
    }
    return { baseRevision: this.view.revision, baseLogEpoch: this.view.logEpoch };
  }

  async previewFileRewind(row: Row): Promise<FileRewindPreview> {
    if (!this.sessionId) throw new Error("会话未创建");
    if (!this.agent?.conversationFileRewindPreviewV4) {
      throw new Error("当前客户端不支持文件回滚预览");
    }
    const target = this.rowTarget(row);
    const result = await this.agent.conversationFileRewindPreviewV4({
      workspacePath: this.projectRoot,
      sessionId: this.sessionId,
      target,
      ...this.casWatermark(),
    });
    return normalizeFileRewindPreview(result);
  }

  async applyFileRewind(row: Row): Promise<{
    applied: boolean;
    response: string;
    preview: FileRewindPreview;
  }> {
    if (!this.sessionId) throw new Error("会话未创建");
    const target = this.rowTarget(row);
    const ack = await this.agent.sendConversationCommandV4({
      workspacePath: this.projectRoot,
      projectId: this.projectId,
      envelope: this.envelope("applyFileRewind", this.sessionId, { target }, true),
    });
    if (ack?.status !== "accepted") {
      const detail = ack?.reasonCode ?? ack?.message ?? ack?.status ?? "unknown";
      throw new Error(`applyFileRewind 失败：${detail}`);
    }
    const result = ack?.result;
    if (result?.type !== "applyFileRewind") {
      throw new Error("applyFileRewind 返回类型不符");
    }
    return {
      applied: result.applied === true,
      response: String(result.response ?? ""),
      preview: normalizeFileRewindPreview(result.preview),
    };
  }

  async switchModel(providerId: string, modelId: string): Promise<void> {
    if (!this.sessionId) throw new Error("会话未创建");
    const ack = await this.agent.sendConversationCommandV4({
      workspacePath: this.projectRoot,
      projectId: this.projectId,
      envelope: this.envelope("switchModelConfig", this.sessionId, {
        provider: providerId,
        model: modelId,
        thought: this.view.config?.thought ?? "enabled",
      }),
    });
    if (ack?.status !== "accepted") {
      throw new Error(`switchModelConfig 失败：${ack?.status ?? "unknown"}`);
    }
  }

  async openSession(sessionId: string): Promise<void> {
    if (!sessionId || sessionId === this.sessionId) return;
    if (this.subscriptionId) {
      await this.agent
        .unsubscribeConversationV4({
          workspacePath: this.projectRoot,
          subscriptionId: this.subscriptionId,
        })
        .catch(() => undefined);
      this.subscriptionId = "";
    }
    this.sessionId = sessionId;
    this.view = {
      ...emptyView(),
      sessions: this.view.sessions,
      providers: this.view.providers,
      sessionId,
    };
    this.options.onView(this.view);
    await this.subscribeSession();
    this.storeSessionId(sessionId);
  }

  private async restoreSession(): Promise<boolean> {
    const saved = this.readStoredSessionId();
    if (!saved) return false;
    this.sessionId = saved;
    this.view = {
      ...emptyView(),
      sessions: this.view.sessions,
      providers: this.view.providers,
      sessionId: saved,
    };
    this.options.onView(this.view);
    try {
      await this.subscribeSession();
      return true;
    } catch {
      this.sessionId = "";
      this.subscriptionId = "";
      this.removeStoredSessionId();
      return false;
    }
  }

  private sessionStorageKey(): string {
    return `dcode-session-id:${normalizePath(this.projectRoot)}`;
  }

  private readStoredSessionId(): string | undefined {
    try {
      return localStorage.getItem(this.sessionStorageKey()) ?? undefined;
    } catch {
      return undefined;
    }
  }

  private storeSessionId(sessionId: string): void {
    try {
      localStorage.setItem(this.sessionStorageKey(), sessionId);
    } catch {
      /* localStorage 不可用时仅失去恢复能力。 */
    }
  }

  private removeStoredSessionId(): void {
    try {
      localStorage.removeItem(this.sessionStorageKey());
    } catch {
      /* ignore */
    }
  }

  async send(text: string): Promise<void> {
    if (!this.sessionId) throw new Error("会话未创建");
    const ack = await this.agent.sendConversationCommandV4({
      workspacePath: this.projectRoot,
      projectId: this.projectId,
      envelope: this.envelope("sendText", this.sessionId, { text }),
    });
    if (ack?.status !== "accepted") {
      throw new Error(`sendText 失败：${ack?.status ?? "unknown"}`);
    }
  }

  async stop(): Promise<void> {
    if (!this.sessionId) return;
    await this.agent
      .sendConversationCommandV4({
        workspacePath: this.projectRoot,
        projectId: this.projectId,
        envelope: this.envelope("stop", this.sessionId, {}),
      })
      .catch(() => undefined);
  }

  async resolveInteraction(interactionId: string, optionId: string): Promise<void> {
    if (!this.sessionId) throw new Error("会话未创建");
    const ack = await this.agent.sendConversationCommandV4({
      workspacePath: this.projectRoot,
      projectId: this.projectId,
      envelope: this.envelope("resolveInteraction", this.sessionId, {
        interactionId,
        answer: { optionId },
      }),
    });
    if (ack?.status !== "accepted") {
      throw new Error(`resolveInteraction 失败：${ack?.status ?? "unknown"}`);
    }
  }

  close(): void {
    this.closed = true;
    if (this.subscriptionId) {
      void this.agent
        ?.unsubscribeConversationV4({
          workspacePath: this.projectRoot,
          subscriptionId: this.subscriptionId,
        })
        .catch(() => undefined);
    }
    if (this.sessionsSubscriptionId) {
      void this.agent
        ?.unsubscribeSessionsIndexV4({
          workspacePath: this.projectRoot,
          subscriptionId: this.sessionsSubscriptionId,
        })
        .catch(() => undefined);
    }
    for (const dispose of this.disposers.splice(0)) dispose();
    this.options.onStatus("closed");
  }

  private envelope(
    type: string,
    sessionId: string | null,
    payload: unknown,
    withCas = false,
  ) {
    return {
      commandId: crypto.randomUUID(),
      clientId: this.clientId,
      sessionId,
      type,
      payload,
      issuedAt: Date.now(),
      ...(withCas ? this.casWatermark() : {}),
    };
  }

  private onFrame(frame: any): void {
    if (this.closed) return;
    const payload = frame?.frame?.payload;
    if (!payload) return;
    if (payload.kind === "snapshot" && payload.snapshot) {
      this.view = applySnapshot(payload.snapshot, {
        sessions: this.view.sessions,
        providers: this.view.providers,
        sessionId: this.sessionId,
      });
      this.options.onView(this.view);
      return;
    }
    if (payload.kind === "deltas" && Array.isArray(payload.deltas)) {
      this.view = applyDeltas(this.view, payload.deltas);
      this.options.onView(this.view);
    }
  }

  private onSessionsFrame(frame: any): void {
    if (this.closed) return;
    const payload = frame?.frame?.payload;
    if (!payload) return;
    if (payload.kind === "snapshot" && payload.snapshot) {
      this.view = { ...this.view, sessions: payload.snapshot.sessions ?? [] };
      this.options.onView(this.view);
      return;
    }
    if (payload.kind === "deltas" && Array.isArray(payload.deltas)) {
      this.view = {
        ...this.view,
        sessions: applySessionsDelta(this.view.sessions, payload.deltas),
      };
      this.options.onView(this.view);
    }
  }
}
