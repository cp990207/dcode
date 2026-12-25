import { connectViaWebSocket } from "@zcode/client";
import {
  V4_WIRE_PROTOCOL_VERSION,
  calibrateLocalTtftClock,
  localTtftNow,
  type BackgroundBashOutputResult,
  type ClientHello,
  type ModelRequestMetricsFact,
} from "@zcode/shared/zcode-protocol-v4";
import {
  applyDeltas,
  applySessionsDelta,
  applySnapshot,
  emptyView,
  type Row,
  type ServerClockView,
  type SessionView,
} from "./rows";
import { ConversationSnapshotBarrier } from "./conversationSnapshotBarrier";
import { directoryListing, type DirectoryListing } from "./directories";
import { normalizeMcpStatuses, type McpServerItem } from "./mcp";
import { normalizeArchivedTasks, type ArchivedSession } from "./sessions";
import {
  normalizeAgents,
  normalizeCommands,
  normalizeSkills,
  normalizeWorkspaceSlashCommands,
  type AgentItem,
  type CommandItem,
  type SkillItem,
  type WorkspaceSlashCommandItem,
} from "./capabilities";
import {
  normalizeFileRewindPreview,
  type FileRewindPreview,
} from "./rewind";
import {
  DEFAULT_RECONNECT_POLICY,
  nextReconnectDelay,
  type ReconnectPolicy,
  type ReconnectState,
} from "./reconnect";
import { isStaleAck, staleWatermark, type CasWatermark } from "./cas";
import type { ProviderSettingsView } from "@zcode/services";
import {
  convertToZCodeAgentMcpServer,
  type GitRepositorySummary,
  type WorkspaceFileEntry,
  type ZCodeAgentMcpServer,
} from "@zcode/shared";
import { uiStorage } from "./storage";
import { normalizeSessionInsights, type SessionInsights } from "./sessionInsights";
import type { InteractionAnswer } from "./interaction";
import { normalizeWorkspaceReference } from "./workspacePaths";

export type ConnectionStatus = "connecting" | "connected" | "reconnecting" | "error" | "closed";

class StaleTransportError extends Error {
  constructor() {
    super("连接已变化，请重试");
    this.name = "StaleTransportError";
  }
}

export interface ZCodeSessionOptions {
  onView: (view: SessionView) => void;
  onStatus: (status: ConnectionStatus, error?: string, reconnect?: ReconnectState) => void;
  onWorkspaceSlashCommands?: (commands: WorkspaceSlashCommandItem[]) => void;
  onSessionError?: (error: string | undefined) => void;
  onSessionBootstrapState?: (state: "loading" | "ready" | "error") => void;
  onArchiveMembershipChanged?: () => void;
  onModelRequestMetrics?: (fact: ModelRequestMetricsFact) => void;
  workspacePath?: string;
  wsUrl?: string;
  reconnectPolicy?: Partial<ReconnectPolicy>;
}

const CLIENT_ID_KEY = "dcode-v4-client-id:v1";

function getClientId(): string {
  try {
    const existing = uiStorage.getItem(CLIENT_ID_KEY);
    if (existing) return existing;
    const created = `dcode-${crypto.randomUUID()}`;
    uiStorage.setItem(CLIENT_ID_KEY, created);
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
  private workspaceConfigSubscriptionId = "";
  private clientId = getClientId();
  private disposers: Array<() => void> = [];
  private view: SessionView = emptyView();
  private closed = false;
  private connecting = false;
  private connectedOnce = false;
  private reconnectAttempt = 0;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private readonly reconnectPolicy: ReconnectPolicy;
  private workspacePath?: string;
  private socket?: WebSocket;
  private serverInfo?: any;
  private systemInfoCache?: { homedir: string; platform: string };
  private sessionBootstrapError?: string;
  private sessionBootstrapPromise?: Promise<boolean>;
  private transportEpoch = 0;
  private readonly snapshotBarrier = new ConversationSnapshotBarrier();
  private serverClock?: ServerClockView;
  private clockCalibrationFlight?: Promise<void>;
  private clockCalibratedAt = 0;
  private nextClockCalibrationAt = 0;

  constructor(options: ZCodeSessionOptions) {
    this.options = options;
    this.workspacePath = options.workspacePath?.trim() || undefined;
    this.reconnectPolicy = { ...DEFAULT_RECONNECT_POLICY, ...(options.reconnectPolicy ?? {}) };
  }

  private isCurrentTransport(epoch: number, agent: any): boolean {
    return !this.closed && epoch === this.transportEpoch && Boolean(agent) && agent === this.agent;
  }

  private assertCurrentTransport(epoch: number, agent: any): void {
    if (!this.isCurrentTransport(epoch, agent)) throw new StaleTransportError();
  }

  private assertOpenEpoch(epoch: number): void {
    if (this.closed || epoch !== this.transportEpoch) throw new StaleTransportError();
  }

  private async waitForSnapshot(): Promise<void> {
    const wait = this.snapshotBarrier.current;
    if (wait) await wait.promise;
    if (!this.sessionId || this.view.sessionId !== this.sessionId || !this.view.logEpoch) {
      throw new Error("会话快照尚未就绪，请稍后重试");
    }
  }

  private isCurrentConversationFrame(topic: unknown, subscriptionId: unknown): boolean {
    return Boolean(
      this.sessionId &&
        this.subscriptionId &&
        topic === `conversation/${this.sessionId}` &&
        subscriptionId === this.subscriptionId,
    );
  }

  private applyConversationSnapshot(snapshot: any, sessionId = this.sessionId): void {
    this.view = applySnapshot(snapshot, {
      sessions: this.view.sessions,
      providers: this.view.providers,
      sessionId,
      serverClock: this.serverClock,
    });
    this.options.onView(this.view);
  }

  async connect(): Promise<void> {
    this.closed = false;
    this.reconnectAttempt = 0;
    this.connectedOnce = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    await this.attemptConnect(false);
  }

  private async attemptConnect(isReconnect: boolean, allowReconnect = true): Promise<void> {
    if (this.closed) return;
    this.connecting = true;
    this.options.onStatus(
      isReconnect ? "reconnecting" : "connecting",
      undefined,
      isReconnect
        ? { attempt: this.reconnectAttempt, maxAttempts: this.reconnectPolicy.maxAttempts }
        : undefined,
    );
    try {
      const epoch = await this.open();
      this.assertOpenEpoch(epoch);
      this.connecting = false;
      this.connectedOnce = true;
      this.reconnectAttempt = 0;
      this.options.onStatus("connected");
    } catch (error) {
      this.connecting = false;
      if (this.closed || error instanceof StaleTransportError) return;
      const message = error instanceof Error ? error.message : String(error);
      if (!isReconnect) this.options.onStatus("error", message);
      if (allowReconnect) {
        this.scheduleReconnect(message);
      } else if (isReconnect) {
        this.options.onStatus("error", message);
      }
      if (!isReconnect) throw error;
    }
  }

  private async open(): Promise<number> {
    this.teardownTransport();
    const epoch = this.transportEpoch;
    const serverInfo = await fetch("/api/server-info", { cache: "no-store" }).then((response) =>
      response.ok ? response.json() : Promise.reject(new Error(`server-info ${response.status}`)),
    );
    this.assertOpenEpoch(epoch);
    this.serverInfo = serverInfo;
    const workspacePath =
      this.workspacePath ?? serverInfo?.workspaces?.[0]?.path;
    if (!workspacePath) throw new Error("server-info 未返回 workspace");
    this.workspacePath = workspacePath;

    const wsUrl =
      this.options.wsUrl ??
      `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
    const services = await connectViaWebSocket(wsUrl, {
      onClose: (event) => {
        if (epoch === this.transportEpoch) this.onTransportClose(event);
      },
      onOpenSocket: (socket) => {
        if (this.closed || epoch !== this.transportEpoch) {
          try {
            socket.close();
          } catch {
            /* stale socket */
          }
          return;
        }
        this.socket = socket;
      },
    });
    this.assertOpenEpoch(epoch);
    this.services = services;
    this.agent = services.zcodeAgentService;

    const hello = await this.agent.helloConversationV4();
    this.assertOpenEpoch(epoch);
    const clientHello: ClientHello = {
      kind: "clientHello",
      protocolVersion: V4_WIRE_PROTOCOL_VERSION,
      clientId: this.clientId,
      clientKind: "web",
      appVersion: `dcode-ui/${__APP_VERSION__}`,
      capabilities: {},
    };
    await this.agent.initializeConversationV4(clientHello);
    this.assertOpenEpoch(epoch);
    void hello;

    const project = await this.ensureProject(workspacePath);
    this.assertOpenEpoch(epoch);
    this.projectRoot = project.roots?.[0]?.rootPath ?? workspacePath;
    this.projectId = project.id;
    void this.calibrateServerClock();

    const dispose = this.agent.onDynamicConversationFrame({
      workspacePath: this.projectRoot,
    })((frame: any) => {
      if (epoch === this.transportEpoch) this.onFrame(frame);
    });
    this.disposers.push(() => dispose?.dispose?.());

    // Model request metrics are an existing independent notification. Unlike
    // raw telemetry, the public service method is available to replayable Web
    // clients; older Hosts simply do not expose it.
    if (typeof this.agent.onDynamicModelRequestMetrics === "function") {
      try {
        const dispose = this.agent.onDynamicModelRequestMetrics({
          workspacePath: this.projectRoot,
        })((fact: ModelRequestMetricsFact) => {
          if (epoch !== this.transportEpoch || fact.sessionId !== this.sessionId) return;
          this.options.onModelRequestMetrics?.(fact);
        });
        this.disposers.push(() => dispose?.dispose?.());
      } catch {
        /* Old Host/CLI: keep the status bar on row-derived estimates. */
      }
    }

    const disposeConfig = this.agent.onDynamicWorkspaceConfigFrame({
      workspacePath: this.projectRoot,
    })((frame: any) => {
      if (epoch === this.transportEpoch) this.onWorkspaceConfigFrame(frame);
    });
    this.disposers.push(() => disposeConfig?.dispose?.());

    const disposeIndex = this.agent.onDynamicSessionsIndexFrame({
      workspacePath: this.projectRoot,
    })((frame: any) => {
      if (epoch === this.transportEpoch) this.onSessionsFrame(frame);
    });
    this.disposers.push(() => disposeIndex?.dispose?.());
    this.subscribeArchiveMembership(epoch);
    // The sessions index is a background projection. Awaiting it here delays
    // transport readiness by the Agent cold start even though the conversation
    // itself does not depend on the index.
    void this.subscribeSessionsIndex();

    // A session that cannot be created (for example when no Provider is
    // configured yet) must not turn the whole connection into a reconnect
    // loop: settings and capabilities stay usable without a session. Start it
    // in the background so transport readiness is not blocked by Agent cold
    // startup; ensureSession() deduplicates callers while this promise is live.
    void this.bootstrapSession();

    // Auxiliary catalogs must not delay the "connected" signal: the session is
    // usable now, and the model/command menus fill in as their RPCs settle.
    void this.loadModels();
    void this.subscribeWorkspaceConfig();
    void this.loadWorkspacePresentationCommands();
    return epoch;
  }

  private bootstrapSession(): Promise<boolean> {
    if (this.sessionBootstrapPromise) return this.sessionBootstrapPromise;
    const epoch = this.transportEpoch;
    this.options.onSessionBootstrapState?.("loading");
    const promise = this.runSessionBootstrap(epoch).finally(() => {
      if (this.transportEpoch === epoch) this.sessionBootstrapPromise = undefined;
    });
    this.sessionBootstrapPromise = promise;
    return promise;
  }

  private async runSessionBootstrap(epoch: number): Promise<boolean> {
    try {
      if (this.closed || epoch !== this.transportEpoch) return false;
      if (!(await this.restoreSession(epoch))) {
        if (this.closed || epoch !== this.transportEpoch) return false;
        await this.createSession(epoch);
      }
      if (this.closed || epoch !== this.transportEpoch) return false;
      this.setSessionBootstrapError(undefined);
      this.options.onSessionBootstrapState?.("ready");
      return true;
    } catch (error) {
      if (this.closed || epoch !== this.transportEpoch) return false;
      this.rollbackSession();
      this.setSessionBootstrapError(error instanceof Error ? error.message : String(error));
      this.options.onSessionBootstrapState?.("error");
      return false;
    }
  }

  /**
   * Try to restore or create a session without tearing down the transport.
   * Used after the user adds a Provider so the app can leave the "no model"
   * state without a reload. Returns whether a subscribed session exists.
   */
  async ensureSession(): Promise<boolean> {
    if (this.sessionBootstrapPromise) return this.sessionBootstrapPromise;
    if (this.sessionId && this.subscriptionId) {
      await this.waitForSnapshot();
      return true;
    }
    return this.bootstrapSession();
  }

  private rollbackSession(): void {
    this.snapshotBarrier.cancelAll(new StaleTransportError());
    this.sessionId = "";
    this.subscriptionId = "";
    this.removeStoredSessionId();
    this.view = {
      ...emptyView(),
      sessions: this.view.sessions,
      providers: this.view.providers,
      serverClock: this.serverClock,
    };
    this.options.onView(this.view);
  }

  private setSessionBootstrapError(message: string | undefined): void {
    if (this.sessionBootstrapError === message) return;
    this.sessionBootstrapError = message;
    this.options.onSessionError?.(message);
  }

  private teardownTransport(): void {
    this.transportEpoch += 1;
    this.serverClock = undefined;
    this.clockCalibrationFlight = undefined;
    this.clockCalibratedAt = 0;
    this.nextClockCalibrationAt = 0;
    this.sessionBootstrapPromise = undefined;
    this.snapshotBarrier.cancelAll(new StaleTransportError());
    for (const dispose of this.disposers.splice(0)) {
      try {
        dispose();
      } catch {
        /* 旧连接可能已关闭。 */
      }
    }
    this.subscriptionId = "";
    this.sessionsSubscriptionId = "";
    this.workspaceConfigSubscriptionId = "";
    this.agent = undefined;
    this.services = undefined;
    this.closeSocket();
  }

  /**
   * Calibrate the display clock through the existing read-only V4 query. The
   * protocol rejects high-error samples; those keep the UI on observed time.
   */
  private calibrateServerClock(): void {
    const agent = this.agent;
    if (!agent || !this.projectRoot || typeof agent.queryConversationCommandsV4 !== "function") return;
    if (this.clockCalibrationFlight) return;
    if (localTtftNow() < this.nextClockCalibrationAt) return;
    if (this.serverClock && localTtftNow() < this.serverClock.expiresAt) return;
    const epoch = this.transportEpoch;
    const startedAt = localTtftNow();
    this.clockCalibrationFlight = (async () => {
      try {
        const result = await agent.queryConversationCommandsV4({
          workspacePath: this.projectRoot,
          commands: [{ sessionId: null, commandId: `dcode-clock-${crypto.randomUUID()}` }],
          clock: true,
        });
        const calibration = result.clock
          ? calibrateLocalTtftClock(startedAt, localTtftNow(), result.clock)
          : undefined;
        if (!this.isCurrentTransport(epoch, agent)) return;
        if (!calibration) {
          this.nextClockCalibrationAt = localTtftNow() + 60_000;
          if (this.serverClock) {
            this.serverClock = undefined;
            this.clockCalibratedAt = 0;
            this.view = { ...this.view, serverClock: undefined };
            if (this.view.sessionId) this.options.onView(this.view);
          }
          return;
        }
        this.serverClock = {
          offsetMs: calibration.offsetMs,
          errorMs: calibration.errorMs,
          measuredAt: calibration.measuredAt,
          expiresAt: calibration.measuredAt + 60_000,
        };
        this.clockCalibratedAt = calibration.measuredAt;
        this.nextClockCalibrationAt = 0;
        this.view = { ...this.view, serverClock: this.serverClock };
        if (this.view.sessionId) this.options.onView(this.view);
      } catch {
        if (this.isCurrentTransport(epoch, agent)) {
          this.nextClockCalibrationAt = localTtftNow() + 60_000;
          if (this.serverClock) {
            this.serverClock = undefined;
            this.clockCalibratedAt = 0;
            this.view = { ...this.view, serverClock: undefined };
            if (this.view.sessionId) this.options.onView(this.view);
          }
        }
      }
    })().finally(() => {
      if (epoch === this.transportEpoch) this.clockCalibrationFlight = undefined;
    });
  }

  private closeSocket(): void {
    const socket = this.socket;
    this.socket = undefined;
    try {
      socket?.close();
    } catch {
      /* 已关闭的 socket 无需处理。 */
    }
  }

  private onTransportClose(event: { code: number; reason?: string }): void {
    if (this.closed || this.connecting || !this.connectedOnce) return;
    this.connectedOnce = false;
    const reason = event.reason ? `: ${event.reason}` : "";
    this.scheduleReconnect(`连接已断开（code ${event.code}${reason}）`);
  }

  private scheduleReconnect(message: string): void {
    if (this.closed || this.reconnectTimer) return;
    this.reconnectAttempt += 1;
    if (this.reconnectAttempt > this.reconnectPolicy.maxAttempts) {
      this.options.onStatus(
        "error",
        `${message}；已重试 ${this.reconnectPolicy.maxAttempts} 次`,
      );
      return;
    }
    const delayMs = nextReconnectDelay(this.reconnectAttempt, this.reconnectPolicy);
    this.options.onStatus("reconnecting", message, {
      attempt: this.reconnectAttempt,
      maxAttempts: this.reconnectPolicy.maxAttempts,
      delayMs,
    });
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      void this.attemptConnect(true);
    }, delayMs);
  }

  private async ensureProject(workspacePath: string): Promise<any> {
    return this.findOrCreateProject(workspacePath);
  }

  /**
   * List directories for the workspace picker through the existing project RPC.
   * `readDirectory` rejects relative paths and returns the server-normalized
   * path, so the picker and `saveProject` agree on what can be added.
   */
  async listDirectory(path: string, includeHidden = false): Promise<DirectoryListing> {
    const requested = String(path ?? "").trim();
    if (!requested) throw new Error("目录路径为空");
    const projectService = this.services?.projectService;
    if (projectService?.readDirectory) {
      const listing = await projectService.readDirectory({ path: requested, includeHidden });
      return directoryListing(String(listing?.path ?? requested), listing?.entries ?? []);
    }
    // Legacy server fallback: no absolute-path guard on the wire, so enforce it here.
    const fileService = this.services?.fileService;
    if (!fileService?.readdir) throw new Error("连接未就绪，无法浏览目录");
    const entries = await fileService.readdir({ path: requested, includeHidden });
    return directoryListing(requested, entries ?? []);
  }

  /** Host home and platform power the picker's quick-access roots. */
  async getSystemInfo(): Promise<{ homedir: string; platform: string }> {
    if (this.systemInfoCache) return this.systemInfoCache;
    const systemService = this.services?.systemService;
    if (!systemService?.info) throw new Error("连接未就绪，无法读取系统信息");
    const info = await systemService.info();
    const result = {
      homedir: String(info?.homedir ?? ""),
      platform: String(info?.platform ?? ""),
    };
    this.systemInfoCache = result;
    return result;
  }

  /**
   * Validate a directory and make it addressable as a workspace without
   * switching the current connection. `saveProject` performs the Server-side
   * directory check, so an invalid path fails here instead of after a switch.
   */
  async ensureWorkspace(path: string): Promise<{ path: string; name: string }> {
    if (!this.services?.projectService) throw new Error("连接未就绪，无法校验工作区");
    const requested = String(path ?? "").trim();
    if (!requested) throw new Error("工作区路径为空");
    const project = await this.findOrCreateProject(requested);
    return {
      path: project?.roots?.[0]?.rootPath ?? requested,
      name: project?.name ?? baseName(requested),
    };
  }

  private async findOrCreateProject(workspacePath: string): Promise<any> {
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

  getWorkspacePath(): string {
    return this.projectRoot || this.workspacePath || "";
  }

  /** workspacePath 只是请求参数；只有 project 与 agent transport 就绪才能读取 workspace 数据。 */
  isWorkspaceReady(): boolean {
    return !this.closed && Boolean(this.projectRoot && this.agent);
  }

  getServerInfo(): any {
    return this.serverInfo;
  }

  async createSession(epoch = this.transportEpoch): Promise<void> {
    const agent = this.agent;
    this.assertCurrentTransport(epoch, agent);
    const projectRoot = this.projectRoot;
    const projectId = this.projectId;
    let ownedSessionId = "";
    try {
      if (this.subscriptionId) {
        const subscriptionId = this.subscriptionId;
        await agent
          .unsubscribeConversationV4({
            workspacePath: projectRoot,
            subscriptionId,
          })
          .catch(() => undefined);
        this.assertCurrentTransport(epoch, agent);
        if (this.subscriptionId === subscriptionId) this.subscriptionId = "";
      }

      this.assertCurrentTransport(epoch, agent);
      this.removeStoredSessionId();
      const sessionId = `sess_${crypto.randomUUID()}`;
      ownedSessionId = sessionId;
      this.sessionId = sessionId;
      this.view = {
        ...emptyView(),
        sessions: this.view.sessions,
        providers: this.view.providers,
        sessionId,
        serverClock: this.serverClock,
      };
      this.options.onView(this.view);

      const createAck = await agent.sendConversationCommandV4({
        workspacePath: projectRoot,
        projectId,
        envelope: this.envelope("createSession", null, {
          workspaceId: projectRoot,
          sessionId,
        }),
      });
      this.assertCurrentTransport(epoch, agent);
      if (createAck?.status !== "accepted") {
        throw new Error(`createSession 失败：${createAck?.status ?? "unknown"}`);
      }
      const nextSessionId = createAck?.result?.sessionId || sessionId;
      ownedSessionId = nextSessionId;
      this.sessionId = nextSessionId;
      this.view = { ...this.view, sessionId: nextSessionId };
      this.options.onView(this.view);

      await this.subscribeSession(epoch, agent, nextSessionId);
      this.assertCurrentTransport(epoch, agent);
      this.storeSessionId(nextSessionId);
      this.setSessionBootstrapError(undefined);
    } catch (error) {
      if (!this.isCurrentTransport(epoch, agent)) throw new StaleTransportError();
      if (this.sessionId !== ownedSessionId) throw new StaleTransportError();
      this.rollbackSession();
      this.setSessionBootstrapError(error instanceof Error ? error.message : String(error));
      throw error;
    }
  }

  private async subscribeSession(
    epoch = this.transportEpoch,
    agent = this.agent,
    sessionId = this.sessionId,
  ): Promise<void> {
    this.assertCurrentTransport(epoch, agent);
    this.snapshotBarrier.cancelAll(new StaleTransportError());
    const wait = this.snapshotBarrier.begin(sessionId);
    try {
      const subscribeAck = await agent.subscribeConversationV4({
        workspacePath: this.projectRoot,
        sessionId,
      });
      this.assertCurrentTransport(epoch, agent);
      const subscriptionId = subscribeAck?.ack?.subscriptionId ?? "";
      if (!subscriptionId) throw new Error("会话订阅未返回 subscriptionId");
      this.subscriptionId = subscriptionId;
      const staged = this.snapshotBarrier.bind(wait, subscriptionId);
      if (staged.snapshot) {
        this.applyConversationSnapshot(staged.snapshot, wait.sessionId);
        this.snapshotBarrier.resolve(wait);
      }
      await wait.promise;
      this.assertCurrentTransport(epoch, agent);
      if (this.sessionId !== sessionId || this.subscriptionId !== subscriptionId) {
        throw new StaleTransportError();
      }
      if (!this.view.logEpoch) throw new Error("会话快照尚未就绪，请稍后重试");
    } catch (error) {
      this.snapshotBarrier.cancel(wait, error);
      throw error;
    }
  }

  private subscribeArchiveMembership(epoch = this.transportEpoch): void {
    const agent = this.agent;
    const service = this.services?.zcodeTaskService;
    if (!agent || !service?.onDynamicWorkspaceEvent) return;
    try {
      const subscription = service.onDynamicWorkspaceEvent({ workspacePath: this.projectRoot })(
        (event: any) => {
          if (!this.isCurrentTransport(epoch, agent)) return;
          if (event?.type !== "workspace_task_list_changed") return;
          if (!["task_archived", "task_unarchived", "task_deleted"].includes(event.reason)) return;
          this.options.onArchiveMembershipChanged?.();
        },
      );
      this.disposers.push(() => subscription?.dispose?.());
    } catch {
      /* 事件订阅失败时仍由连接成功后的主动读取兜底。 */
    }
  }

  private async subscribeSessionsIndex(): Promise<void> {
    const epoch = this.transportEpoch;
    const agent = this.agent;
    if (!agent) return;
    try {
      const ack = await agent.subscribeSessionsIndexV4({
        workspacePath: this.projectRoot,
      });
      if (!this.isCurrentTransport(epoch, agent)) return;
      this.sessionsSubscriptionId = ack?.ack?.subscriptionId ?? "";
    } catch {
      /* 列表订阅失败不阻塞会话。 */
    }
  }

  /**
   * Workspace-config carries the builtin slash-command catalog. A missing
   * subscription only narrows the palette to user/plugin commands, so this
   * never blocks the session.
   */
  private async subscribeWorkspaceConfig(): Promise<void> {
    const epoch = this.transportEpoch;
    const agent = this.agent;
    if (!agent) return;
    try {
      const ack = await agent.subscribeWorkspaceConfigV4({
        workspacePath: this.projectRoot,
      });
      if (!this.isCurrentTransport(epoch, agent)) return;
      this.workspaceConfigSubscriptionId = ack?.ack?.subscriptionId ?? "";
    } catch {
      /* 命令目录订阅失败不阻塞会话。 */
    }
  }

  private async loadModels(): Promise<void> {
    const epoch = this.transportEpoch;
    const services = this.services;
    if (!services?.modelSelectionService) return;
    try {
      const view = await services.modelSelectionService.getView({ selection: null });
      if (this.closed || epoch !== this.transportEpoch || services !== this.services) return;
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
    // `.agents/mcp.json` 等目录 fallback 只存在于 UI 的解析结果里；Agent 的
    // mcp/list 不会自动重读它们，必须像上游设置页一样显式下发，否则能力页会漏项。
    const directory = service.loadMcpFromUserDirectory
      ? await service.loadMcpFromUserDirectory({ workspacePath: this.projectRoot })
      : undefined;
    const candidates = new Map<string, ZCodeAgentMcpServer>();
    for (const record of directory?.servers ?? []) {
      if (record.enabled === false) continue;
      const converted = convertToZCodeAgentMcpServer(
        record.name,
        record.config,
        record.scope === "workspace" ? "workspace" : "user",
      );
      if (!converted) continue;
      const existing = candidates.get(record.name);
      if (!existing || record.scope === "workspace") candidates.set(record.name, converted);
    }
    const result = await service.listWorkspaceMcpServerStatuses({
      workspacePath: this.projectRoot,
      mode: "connect",
      ...(candidates.size > 0 ? { mcpServers: [...candidates.values()] } : {}),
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

  async loadSubagents(): Promise<AgentItem[]> {
    if (!this.projectRoot) throw new Error("工作区未初始化");
    const service = this.services?.subagentsService;
    if (!service?.list) throw new Error("Subagents 服务不可用");
    return normalizeAgents(await service.list({ workspacePath: this.projectRoot }));
  }

  /**
   * Read the persisted session view for the insight panel. Existing-only reads
   * must never start an Agent merely because the reader opened a dashboard.
   */
  async loadSessionInsights(messageLimit = 200): Promise<SessionInsights | null> {
    const epoch = this.transportEpoch;
    const agent = this.agent;
    const sessionId = this.sessionId;
    if (!agent || !this.projectRoot || !sessionId) return null;
    const target = { workspacePath: this.projectRoot, sessionId };
    const read = await agent.readSession({
      ...target,
      messageLimit,
      runtimePolicy: "existing-only",
      contentProfile: "full",
    }).then(
      (value: unknown) => ({ status: "fulfilled" as const, value }),
      (reason: unknown) => ({ status: "rejected" as const, reason }),
    );
    if (!this.isCurrentTransport(epoch, agent) || sessionId !== this.sessionId) return null;
    if (read.status === "rejected") {
      throw read.reason instanceof Error ? read.reason : new Error(String(read.reason));
    }
    const [composition, subagents] = await Promise.allSettled([
      agent.getContextComposition?.(target),
      agent.listSessionSubagents?.({ ...target, endedLimit: 100 }),
    ]);
    if (!this.isCurrentTransport(epoch, agent) || sessionId !== this.sessionId) return null;
    const insights = normalizeSessionInsights(
      read.value,
      composition.status === "fulfilled" ? composition.value : null,
      sessionId,
      messageLimit,
    );
    if (subagents.status === "fulfilled") insights.subagentSnapshot = subagents.value;
    return insights;
  }

  /**
   * The workspace-config topic can be seeded empty when early background
   * subscribers create the publisher before any session exists. The legacy
   * workspace presentation always materializes the builtin catalog from the
   * live session, so use it as the primary source and keep the topic as a
   * best-effort live update.
   */
  private async loadWorkspacePresentationCommands(): Promise<void> {
    const epoch = this.transportEpoch;
    const agent = this.agent;
    if (!agent?.readWorkspacePresentation) return;
    try {
      const presentation = await agent.readWorkspacePresentation({
        workspacePath: this.projectRoot,
      });
      if (!this.isCurrentTransport(epoch, agent)) return;
      const commands = normalizeWorkspaceSlashCommands({
        slashCommands: presentation?.slashCommands,
      });
      if (commands.length > 0) this.options.onWorkspaceSlashCommands?.(commands);
    } catch {
      /* 命令目录失败不阻塞会话；面板只显示用户/插件命令。 */
    }
  }

  async searchWorkspaceFiles(query: string): Promise<WorkspaceFileEntry[]> {
    const service = this.services?.fileService;
    if (!service?.searchWorkspaceFiles) throw new Error("工作区文件搜索服务不可用");
    return service.searchWorkspaceFiles({
      rootPath: this.projectRoot,
      query: query.trim(),
      limit: 20,
    });
  }

  async checkWorkspaceFiles(paths: string[]): Promise<Array<{ path: string; exists: boolean }>> {
    const service = this.services?.fileService;
    if (!service?.checkFilesExist) throw new Error("工作区文件校验服务不可用");
    const root = this.projectRoot.replace(/[\\/]+$/u, "");
    const absolutePaths = paths.map((path) => {
      const normalized = normalizeWorkspaceReference(path);
      if (!normalized) throw new Error(`引用路径超出工作区或无效：${path}`);
      return `${root}/${normalized}`;
    });
    return service.checkFilesExist({ paths: absolutePaths });
  }

  async getWorkspaceGitSummary(): Promise<GitRepositorySummary | undefined> {
    const service = this.services?.gitService;
    if (!service?.getRepositorySummary || !this.projectRoot) return undefined;
    try {
      return await service.getRepositorySummary({ workspacePath: this.projectRoot });
    } catch {
      // A missing repository is a normal state for scratch workspaces. The home
      // view hides the branch instead of inventing one or blocking the session.
      return undefined;
    }
  }

  async loadProviderSettings(): Promise<ProviderSettingsView> {
    const service = this.services?.providerSettingsService;
    if (!service?.getView) throw new Error("Provider 设置服务不可用");
    return service.getView();
  }

  /**
   * 模板 Provider 创建后要拿到 providerId：套餐新模型必须写进同一个 Provider，
   * 而核心返回的 providerId 可能因同名模板已被占用而与 templateId 不同。
   */
  async createProvider(input: {
    templateId?: string;
    providerName?: string;
    initialConfig: Record<string, any>;
  }): Promise<{ view: ProviderSettingsView; providerId: string }> {
    const service = this.services?.providerSettingsService;
    if (!service?.createPersonalProvider) throw new Error("Provider 设置服务不可用");
    const result = await service.createPersonalProvider({
      ...(input.templateId ? { templateId: input.templateId } : {}),
      ...(input.providerName ? { providerName: input.providerName } : {}),
      initialConfig: input.initialConfig,
    });
    await this.loadModels();
    const view = result?.view ?? (await this.loadProviderSettings());
    return { view, providerId: String(result?.providerId ?? input.templateId ?? "") };
  }

  /**
   * Template-less create plus model upsert. Models are added one by one so a
   * single bad model ID does not roll back the whole Provider; the caller gets
   * the per-model errors and can keep editing.
   */
  async createCustomProvider(input: {
    providerName?: string;
    initialConfig: Record<string, any>;
    models: Array<{ modelId: string; config: Record<string, any> }>;
  }): Promise<{
    view: ProviderSettingsView;
    providerId: string;
    modelErrors: Array<{ modelId: string; error: string }>;
  }> {
    const service = this.services?.providerSettingsService;
    if (!service?.createPersonalProvider || !service.addPersonalModel) {
      throw new Error("Provider 设置服务不可用");
    }
    const created = await service.createPersonalProvider({
      ...(input.providerName ? { providerName: input.providerName } : {}),
      initialConfig: input.initialConfig,
    });
    let view: ProviderSettingsView = created.view;
    const modelErrors: Array<{ modelId: string; error: string }> = [];
    for (const model of input.models) {
      try {
        view = await service.addPersonalModel(created.providerId, model.modelId, model.config, true);
      } catch (error) {
        modelErrors.push({
          modelId: model.modelId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    await this.loadModels();
    return { view, providerId: created.providerId, modelErrors };
  }

  async addProviderModel(
    providerId: string,
    modelId: string,
    config: Record<string, any>,
  ): Promise<ProviderSettingsView> {
    const service = this.services?.providerSettingsService;
    if (!service?.addPersonalModel) throw new Error("Provider 设置服务不可用");
    const view = await service.addPersonalModel(providerId, modelId, config, true);
    await this.loadModels();
    return view;
  }

  async saveProviderModel(input: {
    providerId: string;
    originalModelId: string;
    nextModelId: string;
    config: Record<string, any>;
    basedOnRevision: number;
  }): Promise<ProviderSettingsView> {
    const service = this.services?.providerSettingsService;
    if (!service?.savePersonalModelDraft) throw new Error("Provider 设置服务不可用");
    const view = await service.savePersonalModelDraft({
      providerId: input.providerId,
      originalModelId: input.originalModelId,
      nextModelId: input.nextModelId,
      personalConfig: input.config,
      useRecommendedConfig: true,
      basedOnRevision: input.basedOnRevision,
    });
    await this.loadModels();
    return view;
  }

  async deleteProviderModel(providerId: string, modelId: string): Promise<ProviderSettingsView> {
    const service = this.services?.providerSettingsService;
    if (!service?.deletePersonalModel) throw new Error("Provider 设置服务不可用");
    const view = await service.deletePersonalModel(providerId, modelId);
    await this.loadModels();
    return view;
  }

  async setProviderModelEnabled(
    providerId: string,
    modelId: string,
    enabled: boolean,
  ): Promise<ProviderSettingsView> {
    const service = this.services?.providerSettingsService;
    if (!service?.setPersonalModelEnabled) throw new Error("Provider 设置服务不可用");
    const view = await service.setPersonalModelEnabled(providerId, modelId, enabled);
    await this.loadModels();
    return view;
  }

  async deleteProvider(providerId: string): Promise<ProviderSettingsView> {
    const service = this.services?.providerSettingsService;
    if (!service?.deletePersonalProvider) throw new Error("Provider 设置服务不可用");
    const view = await service.deletePersonalProvider(providerId);
    await this.loadModels();
    return view;
  }

  async refreshModels(): Promise<void> {
    await this.loadModels();
  }

  async testProviderModel(
    providerId: string,
    modelId: string,
  ): Promise<{ success: boolean; message?: string }> {
    const service = this.services?.providerSettingsService;
    if (!service?.testModelConnectivity) throw new Error("连接测试服务不可用");
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<{ success: false; message: string }>((resolve) => {
      timer = setTimeout(
        () => resolve({ success: false, message: "连接测试超时（30 秒）" }),
        30_000,
      );
    });
    const request = service
      .testModelConnectivity({
        workspacePath: this.projectRoot,
        providerId,
        modelId,
      })
      .then((result: any) =>
        result?.success
          ? { success: true as const }
          : { success: false as const, message: result?.error?.message ?? "连接失败" },
      );
    try {
      return await Promise.race([request, timeout]);
    } finally {
      if (timer) clearTimeout(timer);
    }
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

  async archiveSession(sessionId: string): Promise<ArchivedSession> {
    if (!this.projectRoot) throw new Error("工作区未初始化");
    const service = this.services?.zcodeTaskService;
    if (!service?.archiveTask) throw new Error("会话归档服务不可用");
    const task = await service.archiveTask({ taskId: sessionId, workspacePath: this.projectRoot });
    const archived = normalizeArchivedTasks([task])[0];
    if (!archived) throw new Error("会话归档结果缺少 taskId");
    this.view = {
      ...this.view,
      sessions: this.view.sessions.filter((session: any) => session.sessionId !== sessionId),
    };
    this.options.onView(this.view);
    return archived;
  }

  async unarchiveSession(sessionId: string): Promise<ArchivedSession> {
    if (!this.projectRoot) throw new Error("工作区未初始化");
    const service = this.services?.zcodeTaskService;
    if (!service?.unarchiveTask) throw new Error("会话归档服务不可用");
    const task = await service.unarchiveTask({ taskId: sessionId, workspacePath: this.projectRoot });
    const restored = normalizeArchivedTasks([task])[0];
    if (!restored) throw new Error("会话恢复结果缺少 taskId");
    this.view = {
      ...this.view,
      sessions: applySessionsDelta(this.view.sessions, [
        {
          op: "session.upserted",
          session: {
            sessionId: restored.sessionId,
            title: restored.title,
            lastActivityAt: restored.updatedAt,
          },
        },
      ]),
    };
    this.options.onView(this.view);
    return restored;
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
    await this.waitForSnapshot();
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
    await this.waitForSnapshot();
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

  async switchModel(providerId: string, modelId: string, thought = ""): Promise<void> {
    if (!this.sessionId) throw new Error("会话未创建");
    await this.waitForSnapshot();
    const ack = await this.agent.sendConversationCommandV4({
      workspacePath: this.projectRoot,
      projectId: this.projectId,
      envelope: this.envelope(
        "switchModelConfig",
        this.sessionId,
        {
          provider: providerId,
          model: modelId,
          // Empty means "let the core choose the target model's default level";
          // an explicit value is a reasoning-level switch on the same model.
          thought,
        },
        true,
      ),
    });
    if (ack?.status !== "accepted") {
      const detail =
        [ack?.reasonCode, ack?.message].filter(Boolean).join("：") || ack?.status || "unknown";
      throw new Error(`switchModelConfig 失败：${detail}`);
    }
  }

  /**
   * Switch the session collaboration mode. V4 treats this as a CAS command:
   * a concurrent turn can make our watermark stale, so converge once on the
   * revision reported by the ACK before surfacing an error.
   */
  async switchCollaborationMode(
    mode: "plan" | "build" | "guarded" | "yolo",
  ): Promise<void> {
    if (!this.sessionId) throw new Error("会话未创建");
    await this.waitForSnapshot();
    // 核心可能已在创建时继承项目权限模式；快照是权威值，同值不再发送冗余 CAS。
    if (this.view.config?.mode === mode) return;
    let watermark: CasWatermark = this.casWatermark();
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const ack = await this.agent.sendConversationCommandV4({
        workspacePath: this.projectRoot,
        projectId: this.projectId,
        envelope: this.envelope(
          "switchCollaborationMode",
          this.sessionId,
          { mode },
          watermark,
        ),
      });
      if (isStaleAck(ack)) {
        const next = staleWatermark(ack, watermark);
        if (next && attempt === 0) {
          watermark = next;
          continue;
        }
        throw new Error("switchCollaborationMode 失败：会话状态已变化，请重试");
      }
      if (!["accepted", "noop", "duplicate"].includes(String(ack?.status))) {
        const detail =
          [ack?.reasonCode, ack?.message].filter(Boolean).join("：") ||
          ack?.status ||
          "unknown";
        throw new Error(`switchCollaborationMode 失败：${detail}`);
      }
      return;
    }
  }


  async openSession(sessionId: string): Promise<void> {
    if (!sessionId) return;
    if (sessionId === this.sessionId) {
      await this.waitForSnapshot();
      return;
    }
    const epoch = this.transportEpoch;
    const agent = this.agent;
    this.assertCurrentTransport(epoch, agent);
    if (this.sessionBootstrapPromise) await this.sessionBootstrapPromise;
    this.assertCurrentTransport(epoch, agent);
    if (this.subscriptionId) {
      const subscriptionId = this.subscriptionId;
      await agent
        .unsubscribeConversationV4({
          workspacePath: this.projectRoot,
          subscriptionId,
        })
        .catch(() => undefined);
      this.assertCurrentTransport(epoch, agent);
      if (this.subscriptionId === subscriptionId) this.subscriptionId = "";
    }
    this.assertCurrentTransport(epoch, agent);
    this.sessionId = sessionId;
    this.view = {
      ...emptyView(),
      sessions: this.view.sessions,
      providers: this.view.providers,
      sessionId,
      serverClock: this.serverClock,
    };
    this.options.onView(this.view);
    await this.subscribeSession(epoch, agent, sessionId);
    this.assertCurrentTransport(epoch, agent);
    this.storeSessionId(sessionId);
  }

  private async restoreSession(epoch = this.transportEpoch): Promise<boolean> {
    const agent = this.agent;
    this.assertCurrentTransport(epoch, agent);
    const saved = this.readStoredSessionId();
    if (!saved) return false;
    this.sessionId = saved;
    this.view = {
      ...emptyView(),
      sessions: this.view.sessions,
      providers: this.view.providers,
      sessionId: saved,
      serverClock: this.serverClock,
    };
    this.options.onView(this.view);
    try {
      await this.subscribeSession(epoch, agent, saved);
      return true;
    } catch {
      if (!this.isCurrentTransport(epoch, agent)) throw new StaleTransportError();
      if (this.sessionId !== saved) throw new StaleTransportError();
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
      return uiStorage.getItem(this.sessionStorageKey()) ?? undefined;
    } catch {
      return undefined;
    }
  }

  private storeSessionId(sessionId: string): void {
    try {
      uiStorage.setItem(this.sessionStorageKey(), sessionId);
    } catch {
      /* localStorage 不可用时仅失去恢复能力。 */
    }
  }

  private removeStoredSessionId(): void {
    try {
      uiStorage.removeItem(this.sessionStorageKey());
    } catch {
      /* ignore */
    }
  }

  async send(text: string): Promise<void> {
    if (!this.sessionId) throw new Error("会话未创建");
    if (!this.agent) throw new Error("连接未就绪，请等待重连完成");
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
    if (!this.sessionId || !this.agent) return;
    const ack = await this.agent.sendConversationCommandV4({
      workspacePath: this.projectRoot,
      projectId: this.projectId,
      envelope: this.envelope("stop", this.sessionId, {}),
    });
    if (ack?.status !== "accepted" && ack?.status !== "duplicate" && ack?.status !== "noop") {
      throw new Error(ack?.message || `停止本轮失败：${ack?.reasonCode ?? ack?.status ?? "unknown"}`);
    }
  }

  /** Cancel one authoritative background task through the existing V4 command. */
  async cancelBackgroundWork(workId: string): Promise<void> {
    if (!this.sessionId || !this.agent) throw new Error("连接未就绪，无法停止后台任务");
    const ack = await this.agent.sendConversationCommandV4({
      workspacePath: this.projectRoot,
      projectId: this.projectId,
      envelope: this.envelope("cancelBackgroundWork", this.sessionId, { workId }),
    });
    if (ack?.status !== "accepted" && ack?.status !== "duplicate" && ack?.status !== "noop") {
      throw new Error(
        ack?.message || `停止后台任务失败：${ack?.reasonCode ?? ack?.status ?? "unknown"}`,
      );
    }
  }

  /** Read one bounded background Bash output snapshot without starting a runtime. */
  async readBackgroundBashOutput(workId: string): Promise<BackgroundBashOutputResult> {
    if (!this.sessionId || !this.agent) throw new Error("连接未就绪，无法读取后台输出");
    if (typeof this.agent.backgroundBashOutputV4 !== "function") {
      return { kind: "unsupported", workId };
    }
    return this.agent.backgroundBashOutputV4({
      workspacePath: this.projectRoot,
      sessionId: this.sessionId,
      workId,
    });
  }

  async resolveInteraction(interactionId: string, answer: InteractionAnswer): Promise<void> {
    if (!this.sessionId) throw new Error("会话未创建");
    if (!this.agent) throw new Error("连接未就绪，请等待重连完成");
    const ack = await this.agent.sendConversationCommandV4({
      workspacePath: this.projectRoot,
      projectId: this.projectId,
      envelope: this.envelope("resolveInteraction", this.sessionId, {
        interactionId,
        answer,
      }),
    });
    if (ack?.status !== "accepted") {
      throw new Error(`resolveInteraction 失败：${ack?.status ?? "unknown"}`);
    }
  }

  close(): void {
    this.closed = true;
    this.transportEpoch += 1;
    this.sessionBootstrapPromise = undefined;
    this.snapshotBarrier.cancelAll(new StaleTransportError());
    this.connecting = false;
    this.connectedOnce = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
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
    if (this.workspaceConfigSubscriptionId) {
      void this.agent
        ?.unsubscribeWorkspaceConfigV4({
          workspacePath: this.projectRoot,
          subscriptionId: this.workspaceConfigSubscriptionId,
        })
        .catch(() => undefined);
    }
    for (const dispose of this.disposers.splice(0)) dispose();
    this.closeSocket();
    this.options.onStatus("closed");
  }

  private envelope(
    type: string,
    sessionId: string | null,
    payload: unknown,
    withCas: boolean | CasWatermark = false,
  ) {
    return {
      commandId: crypto.randomUUID(),
      clientId: this.clientId,
      sessionId,
      type,
      payload,
      issuedAt: Date.now(),
      ...(withCas ? (typeof withCas === "object" ? withCas : this.casWatermark()) : {}),
    };
  }

  private onFrame(frame: any): void {
    if (this.closed) return;
    if (!this.serverClock || localTtftNow() - this.clockCalibratedAt >= 60_000) {
      this.calibrateServerClock();
    }
    const payload = frame?.frame?.payload;
    if (!payload) return;
    const topic = frame?.topic;
    const subscriptionId = frame?.subscriptionId;
    if (payload.kind === "snapshot" && payload.snapshot) {
      if (this.snapshotBarrier.current) {
        const accepted = this.snapshotBarrier.accept(topic, subscriptionId, payload.snapshot);
        if (accepted.kind !== "ready") return;
        this.applyConversationSnapshot(accepted.snapshot, accepted.wait.sessionId);
        this.snapshotBarrier.resolve(accepted.wait);
        return;
      }
      if (!this.isCurrentConversationFrame(topic, subscriptionId)) return;
      this.applyConversationSnapshot(payload.snapshot);
      return;
    }
    if (payload.kind === "deltas" && Array.isArray(payload.deltas)) {
      if (!this.isCurrentConversationFrame(topic, subscriptionId)) return;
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

  private onWorkspaceConfigFrame(frame: any): void {
    if (this.closed) return;
    const payload = frame?.frame?.payload;
    if (!payload) return;
    if (payload.kind === "snapshot" && payload.snapshot) {
      this.emitWorkspaceSlashCommands(payload.snapshot.config);
      return;
    }
    if (payload.kind === "deltas" && Array.isArray(payload.deltas)) {
      const updated = [...payload.deltas]
        .reverse()
        .find((delta: any) => delta?.op === "config.updated" && delta.config);
      if (updated) this.emitWorkspaceSlashCommands(updated.config);
    }
  }

  private emitWorkspaceSlashCommands(config: any): void {
    const commands = normalizeWorkspaceSlashCommands(config);
    // An empty topic snapshot is a known seed state (no live session yet); it
    // must not wipe the catalog loaded from the workspace presentation.
    if (commands.length === 0) return;
    this.options.onWorkspaceSlashCommands?.(commands);
  }
}
