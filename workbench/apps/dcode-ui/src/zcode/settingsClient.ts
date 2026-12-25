import { connectViaWebSocket, type WebSocketConnectionCloseEvent } from "@zcode/client";
import type { IProviderSettingsService, ProviderSettingsView } from "@zcode/services";
import {
  DEFAULT_RECONNECT_POLICY,
  nextReconnectDelay,
  type ReconnectPolicy,
} from "./reconnect";

export type ProviderSettingsConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "error"
  | "closed";

export interface ProviderSettingsClientOptions {
  onView?: (view: ProviderSettingsView) => void;
  onStatus?: (status: ProviderSettingsConnectionStatus, message?: string) => void;
  onError?: (message: string) => void;
  reconnectPolicy?: Partial<ReconnectPolicy>;
}

export interface ProviderCreateInput {
  templateId?: string;
  providerName?: string;
  initialConfig: Record<string, any>;
}

export interface CustomProviderCreateInput {
  providerName?: string;
  initialConfig: Record<string, any>;
  models: Array<{ modelId: string; config: Record<string, any> }>;
}

export interface SaveProviderModelInput {
  providerId: string;
  originalModelId: string;
  nextModelId: string;
  config: Record<string, any>;
  basedOnRevision: number;
}

export interface ProviderMetadata {
  providerName?: string;
  templateId?: string;
  enabled?: boolean;
}

export class StaleProviderSettingsError extends Error {
  constructor() {
    super("Provider 设置连接已变化，请重试");
    this.name = "StaleProviderSettingsError";
  }
}

export function isStaleProviderSettingsError(cause: unknown): boolean {
  return (
    cause instanceof StaleProviderSettingsError ||
    (cause instanceof Error && cause.name === "StaleProviderSettingsError")
  );
}

function errorText(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

function settingsWebSocketUrl(): string {
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
}

function closeSocket(socket: WebSocket | undefined): void {
  try {
    socket?.close();
  } catch {
    /* 旧传输可能已经关闭。 */
  }
}

/**
 * Transport-only Provider settings access. This client deliberately never
 * resolves a workspace, initializes V4, or calls an Agent service: the
 * providerSettingsService remains the sole configuration writer.
 */
export class ProviderSettingsClient {
  private readonly options: ProviderSettingsClientOptions;
  private readonly reconnectPolicy: ReconnectPolicy;
  private service?: IProviderSettingsService;
  private socket?: WebSocket;
  private changeSubscription?: { dispose(): void };
  private connectionPromise?: Promise<void>;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private generation = 0;
  private reconnectAttempt = 0;
  private connectedOnce = false;
  private active = false;
  private disposed = false;

  constructor(options: ProviderSettingsClientOptions = {}) {
    this.options = options;
    this.reconnectPolicy = { ...DEFAULT_RECONNECT_POLICY, ...options.reconnectPolicy };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.active = false;
    this.generation += 1;
    this.clearReconnectTimer();
    this.connectionPromise = undefined;
    this.disposeChangeSubscription();
    this.service = undefined;
    closeSocket(this.socket);
    this.socket = undefined;
    this.setStatus("closed");
  }

  async getView(): Promise<ProviderSettingsView> {
    this.beginOperation();
    const { generation } = await this.ensureConnected();
    let view = await this.withService(generation, (service) => service.getView());
    if (view.providerTemplates.length === 0) {
      // Built-in templates can arrive just after the first Registry snapshot.
      await new Promise((resolve) => setTimeout(resolve, 1200));
      this.assertGeneration(generation);
      view = await this.withService(generation, (service) => service.getView());
    }
    return view;
  }

  async createProvider(input: ProviderCreateInput): Promise<{
    view: ProviderSettingsView;
    providerId: string;
  }> {
    this.beginOperation();
    const { generation } = await this.ensureConnected();
    const result = await this.withService(generation, (service) =>
      service.createPersonalProvider({
        ...(input.templateId ? { templateId: input.templateId } : {}),
        ...(input.providerName ? { providerName: input.providerName } : {}),
        initialConfig: input.initialConfig,
      }),
    );
    return {
      view: result.view ?? (await this.withService(generation, (service) => service.getView())),
      providerId: String(result.providerId ?? input.templateId ?? ""),
    };
  }

  async createCustomProvider(input: CustomProviderCreateInput): Promise<{
    view: ProviderSettingsView;
    providerId: string;
    modelErrors: Array<{ modelId: string; error: string }>;
  }> {
    this.beginOperation();
    const { generation } = await this.ensureConnected();
    const created = await this.withService(generation, (service) =>
      service.createPersonalProvider({
        ...(input.providerName ? { providerName: input.providerName } : {}),
        initialConfig: input.initialConfig,
      }),
    );
    let view =
      created.view ?? (await this.withService(generation, (service) => service.getView()));
    const modelErrors: Array<{ modelId: string; error: string }> = [];
    for (const model of input.models) {
      try {
        view = await this.withService(generation, (service) =>
          service.addPersonalModel(created.providerId, model.modelId, model.config, true),
        );
      } catch (cause) {
        if (isStaleProviderSettingsError(cause)) throw cause;
        modelErrors.push({ modelId: model.modelId, error: errorText(cause) });
      }
    }
    this.assertGeneration(generation);
    return { view, providerId: created.providerId, modelErrors };
  }

  async addProviderModel(
    providerId: string,
    modelId: string,
    config: Record<string, any>,
  ): Promise<ProviderSettingsView> {
    this.beginOperation();
    const { generation } = await this.ensureConnected();
    return this.withService(generation, (service) =>
      service.addPersonalModel(providerId, modelId, config, true),
    );
  }

  async saveProviderModel(input: SaveProviderModelInput): Promise<ProviderSettingsView> {
    this.beginOperation();
    const { generation } = await this.ensureConnected();
    return this.withService(generation, (service) =>
      service.savePersonalModelDraft({
        providerId: input.providerId,
        originalModelId: input.originalModelId,
        nextModelId: input.nextModelId,
        personalConfig: input.config,
        useRecommendedConfig: true,
        basedOnRevision: input.basedOnRevision,
      }),
    );
  }

  async deleteProviderModel(providerId: string, modelId: string): Promise<ProviderSettingsView> {
    this.beginOperation();
    const { generation } = await this.ensureConnected();
    return this.withService(generation, (service) =>
      service.deletePersonalModel(providerId, modelId),
    );
  }

  async setProviderModelEnabled(
    providerId: string,
    modelId: string,
    enabled: boolean,
  ): Promise<ProviderSettingsView> {
    this.beginOperation();
    const { generation } = await this.ensureConnected();
    return this.withService(generation, (service) =>
      service.setPersonalModelEnabled(providerId, modelId, enabled),
    );
  }

  async deleteProvider(providerId: string): Promise<ProviderSettingsView> {
    this.beginOperation();
    const { generation } = await this.ensureConnected();
    return this.withService(generation, (service) => service.deletePersonalProvider(providerId));
  }

  async saveProvider(
    providerId: string,
    config: Record<string, any>,
    metadata?: ProviderMetadata,
  ): Promise<ProviderSettingsView> {
    this.beginOperation();
    const { generation } = await this.ensureConnected();
    return this.withService(generation, (service) =>
      service.savePersonalProviderOverlay(providerId, config, metadata),
    );
  }

  private beginOperation(): void {
    if (this.disposed) throw new Error("Provider 设置客户端已关闭");
    this.active = true;
    this.reconnectAttempt = 0;
    this.clearReconnectTimer();
  }

  private async ensureConnected(): Promise<{ service: IProviderSettingsService; generation: number }> {
    if (this.disposed) throw new Error("Provider 设置客户端已关闭");
    if (this.service) return { service: this.service, generation: this.generation };
    this.active = true;
    this.clearReconnectTimer();
    if (this.connectionPromise) {
      await this.connectionPromise;
      return { service: this.requireService(), generation: this.generation };
    }

    const generation = ++this.generation;
    this.setStatus(this.connectedOnce ? "reconnecting" : "connecting");
    const promise = this.open(generation);
    this.connectionPromise = promise;
    try {
      await promise;
    } catch (cause) {
      if (this.isCurrentGeneration(generation)) {
        this.disposeChangeSubscription();
        this.service = undefined;
        closeSocket(this.socket);
        this.socket = undefined;
        this.setStatus("error", errorText(cause));
        this.reportError(cause);
        this.scheduleReconnect(cause);
      }
      throw cause;
    } finally {
      if (this.connectionPromise === promise) this.connectionPromise = undefined;
    }
    return { service: this.requireService(), generation };
  }

  private async open(generation: number): Promise<void> {
    const accessor = await connectViaWebSocket(settingsWebSocketUrl(), {
      onClose: (event) => this.handleClose(generation, event),
      onOpenSocket: (socket) => {
        if (!this.isCurrentGeneration(generation)) {
          closeSocket(socket);
          return;
        }
        this.socket = socket;
      },
    });
    this.assertGeneration(generation);
    const service = accessor.providerSettingsService;
    if (!service?.getView) throw new Error("Provider 设置服务不可用");
    this.service = service;
    this.connectedOnce = true;
    this.reconnectAttempt = 0;
    this.setStatus("connected");
    this.disposeChangeSubscription();
    if (typeof service.onDidChange === "function") {
      this.changeSubscription = service.onDidChange((view) => {
        if (!this.isCurrentGeneration(generation) || this.service !== service) return;
        this.options.onView?.(view);
      });
    }
  }

  private handleClose(generation: number, event: WebSocketConnectionCloseEvent): void {
    if (!this.isCurrentGeneration(generation)) return;
    this.generation += 1;
    this.connectionPromise = undefined;
    this.disposeChangeSubscription();
    this.service = undefined;
    this.socket = undefined;
    const detail = event.reason ? `：${event.reason}` : "";
    this.scheduleReconnect(new Error(`Provider 设置连接已断开（${event.code}）${detail}`));
  }

  private scheduleReconnect(cause?: unknown): void {
    if (!this.active || this.disposed || this.reconnectTimer) return;
    if (this.reconnectAttempt >= this.reconnectPolicy.maxAttempts) {
      const message = `Provider 设置连接失败${cause ? `：${errorText(cause)}` : ""}`;
      this.setStatus("error", message);
      this.reportError(message);
      return;
    }
    this.reconnectAttempt += 1;
    const delayMs = nextReconnectDelay(this.reconnectAttempt, this.reconnectPolicy);
    this.setStatus(
      "reconnecting",
      `Provider 设置连接恢复中（${this.reconnectAttempt}/${this.reconnectPolicy.maxAttempts}）`,
    );
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      if (!this.active || this.disposed) return;
      void this.ensureConnected()
        .then(async ({ generation }) => {
          const view = await this.getView();
          if (this.isCurrentGeneration(generation)) this.options.onView?.(view);
        })
        .catch((error: unknown) => {
          if (!isStaleProviderSettingsError(error)) this.reportError(error);
        });
    }, delayMs);
  }

  private async withService<T>(
    generation: number,
    operation: (service: IProviderSettingsService) => Promise<T>,
  ): Promise<T> {
    this.assertGeneration(generation);
    const service = this.requireService();
    let result: T;
    try {
      result = await operation(service);
    } catch (cause) {
      if (!this.isCurrentGeneration(generation) || this.service !== service) {
        throw new StaleProviderSettingsError();
      }
      throw cause;
    }
    this.assertGeneration(generation);
    if (this.service !== service) throw new StaleProviderSettingsError();
    return result;
  }

  private requireService(): IProviderSettingsService {
    this.assertGeneration(this.generation);
    if (!this.service) throw new StaleProviderSettingsError();
    return this.service;
  }

  private assertGeneration(generation: number): void {
    if (!this.isCurrentGeneration(generation)) throw new StaleProviderSettingsError();
  }

  private isCurrentGeneration(generation: number): boolean {
    return !this.disposed && generation === this.generation;
  }

  private disposeChangeSubscription(): void {
    const subscription = this.changeSubscription;
    this.changeSubscription = undefined;
    try {
      subscription?.dispose();
    } catch {
      /* 旧传输可能已经关闭。 */
    }
  }

  private clearReconnectTimer(): void {
    if (!this.reconnectTimer) return;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
  }

  private setStatus(status: ProviderSettingsConnectionStatus, message?: string): void {
    this.options.onStatus?.(status, message);
  }

  private reportError(cause: unknown): void {
    this.options.onError?.(errorText(cause));
  }
}
