import { connectViaWebSocket } from "@zcode/client";
import type {
  ChatModel,
  ChatModelCatalog,
  ModelProtocol,
  ModelSelection,
  SearchCredentialOption,
  SearchServiceId,
} from "./types";

export interface ResolvedModelConfig {
  providerId: string;
  modelId: string;
  protocol: ModelProtocol;
  baseUrl: string;
  apiKey: string;
  headers: Record<string, string>;
  maxOutputTokens?: number;
  contextWindow?: number;
}

export interface ProviderSettingsBridgeOptions {
  serverOrigin: string;
  token: string;
  onDidChange?: (catalog: ChatModelCatalog) => void;
}

type ServiceAccessor = Awaited<ReturnType<typeof connectViaWebSocket>>;
type ProviderSettingsService = ServiceAccessor["providerSettingsService"];
type ProviderSettingsView = Awaited<ReturnType<ProviderSettingsService["getView"]>>;
type ProviderView = ProviderSettingsView["providers"][number];
type ModelView = ProviderView["models"][number];
type Disposable = { dispose(): void };

const RECONNECT_BASE_DELAY_MS = 250;
const RECONNECT_MAX_DELAY_MS = 5_000;

class BridgeDisposedError extends Error {
  constructor() {
    super("模型设置连接已关闭");
    this.name = "BridgeDisposedError";
  }
}

function isModelProtocol(value: unknown): value is ModelProtocol {
  return (
    value === "openai-chat-completions" ||
    value === "openai-responses" ||
    value === "anthropic-messages"
  );
}

function positiveInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : undefined;
}

function apiKeyOf(provider: ProviderView): string | undefined {
  const access = provider.effectiveConfig?.access;
  if (
    (access?.type !== "api-key" && access?.type !== "zhipu-coding-plan-api-key") ||
    typeof access.apiKey !== "string"
  ) {
    return undefined;
  }
  const apiKey = access.apiKey.trim();
  return apiKey || undefined;
}

function providerDisplayName(provider: ProviderView): string {
  return typeof provider.providerName === "string" && provider.providerName.trim()
    ? provider.providerName
    : provider.providerId;
}

function isEligibleProvider(provider: ProviderView): boolean {
  return (
    provider.enabled === true &&
    provider.executable === true &&
    provider.effectiveConfig?.visibility !== "hidden" &&
    apiKeyOf(provider) !== undefined
  );
}

export function isTextModel(model: ModelView): boolean {
  const properties = model.effectiveConfig?.properties;
  // Executable model configs carry complete capability metadata. Be conservative
  // when an older host omits it, but never advertise an explicitly non-text model.
  return (
    model.enabled === true &&
    model.executable === true &&
    model.selectable === true &&
    properties?.inputFormat?.supportsText !== false &&
    properties?.outputFormat?.supportsText !== false
  );
}

function hasUsableModelEndpoint(provider: ProviderView): boolean {
  const api = provider.effectiveConfig?.api;
  if (!api || !isModelProtocol(api.type) || typeof api.baseUrl !== "string") return false;
  try {
    const url = new URL(api.baseUrl);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.username === "" &&
      url.password === ""
    );
  } catch {
    return false;
  }
}

export function buildChatModelCatalog(view: ProviderSettingsView): ChatModelCatalog {
  const models: ChatModel[] = [];
  const seen = new Set<string>();
  for (const provider of view.providers) {
    if (!isEligibleProvider(provider) || !hasUsableModelEndpoint(provider)) continue;
    const protocol = provider.effectiveConfig.api?.type;
    if (!isModelProtocol(protocol)) continue;
    for (const model of provider.models) {
      if (!isTextModel(model)) continue;
      const key = `${provider.providerId}\u0000${model.modelId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const properties = model.effectiveConfig?.properties;
      const maxOutputTokens = positiveInteger(
        model.effectiveConfig?.optionSpecs?.maxOutputTokens?.max,
      );
      const contextWindow = positiveInteger(properties?.contextWindow);
      models.push({
        providerId: provider.providerId,
        modelId: model.modelId,
        providerName: providerDisplayName(provider),
        protocol,
        ...(contextWindow ? { contextWindow } : {}),
        ...(maxOutputTokens ? { maxOutputTokens } : {}),
      });
    }
  }
  return { revision: view.revision, models };
}

function publicVendorService(baseUrl: string): SearchServiceId | undefined {
  try {
    const url = new URL(baseUrl);
    if (
      url.protocol !== "https:" ||
      url.username !== "" ||
      url.password !== "" ||
      (url.port !== "" && url.port !== "443")
    ) {
      return undefined;
    }
    const hostname = url.hostname.toLowerCase();
    if (hostname === "api.deepseek.com") return "deepseek";
    if (hostname === "open.bigmodel.cn") return "zhipu";
  } catch {
    // Invalid or non-public vendor endpoints are not eligible for search auth.
  }
  return undefined;
}

export function searchServiceForProviderBaseUrl(
  baseUrl: string | null | undefined,
): SearchServiceId | undefined {
  return typeof baseUrl === "string" ? publicVendorService(baseUrl) : undefined;
}

function searchCredentialView(
  view: ProviderSettingsView,
): Array<{ option: SearchCredentialOption; revision: number; apiKey: string }> {
  const credentials: Array<{
    option: SearchCredentialOption;
    revision: number;
    apiKey: string;
  }> = [];
  for (const provider of view.providers) {
    // Independent search is a pay-per-use API; coding-plan credentials are not
    // forwarded to it even when they share the same vendor host.
    if (!isEligibleProvider(provider) || provider.effectiveConfig.access?.type !== "api-key") {
      continue;
    }
    const service = searchServiceForProviderBaseUrl(provider.effectiveConfig.api?.baseUrl);
    const apiKey = apiKeyOf(provider);
    if (!service || !apiKey) continue;
    credentials.push({
      option: {
        providerId: provider.providerId,
        providerName: providerDisplayName(provider),
        service,
      },
      revision: view.revision,
      apiKey,
    });
  }
  return credentials;
}

function serverWebSocketOrigin(serverOrigin: string, token: string): string {
  let url: URL;
  try {
    url = new URL(serverOrigin);
  } catch {
    throw new Error("本地 ZCode Server 地址无效");
  }
  if (url.username || url.password || !url.hostname) {
    throw new Error("本地 ZCode Server 地址不能包含凭据");
  }
  if (
    url.protocol !== "http:" &&
    url.protocol !== "https:" &&
    url.protocol !== "ws:" &&
    url.protocol !== "wss:"
  ) {
    throw new Error("本地 ZCode Server 地址协议无效");
  }
  if (!token) throw new Error("本地 ZCode Server 令牌缺失");
  const protocol = url.protocol === "https:" || url.protocol === "wss:" ? "wss:" : "ws:";
  return `${protocol}//${url.host}/ws?token=${encodeURIComponent(token)}`;
}

export class ProviderSettingsBridge {
  private readonly wsUrl: string;
  private readonly token: string;
  private readonly listeners = new Set<(catalog: ChatModelCatalog) => void>();
  private services?: ServiceAccessor;
  private socket?: WebSocket;
  private settingsSubscription?: Disposable;
  private connectPromise?: Promise<ServiceAccessor>;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private reconnectAttempt = 0;
  private epoch = 0;
  private settingsEpoch = 0;
  private disposed = false;

  constructor(options: ProviderSettingsBridgeOptions) {
    this.wsUrl = serverWebSocketOrigin(options.serverOrigin, options.token);
    this.token = options.token;
    if (options.onDidChange) this.listeners.add(options.onDidChange);
  }

  onDidChange(listener: (catalog: ChatModelCatalog) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async getCatalog(): Promise<ChatModelCatalog> {
    return this.withSettingsView((_service, view) => buildChatModelCatalog(view));
  }

  async resolveModel(selection: ModelSelection): Promise<ResolvedModelConfig> {
    if (
      !selection ||
      typeof selection.providerId !== "string" ||
      typeof selection.modelId !== "string" ||
      !selection.providerId ||
      !selection.modelId
    ) {
      throw new Error("模型选择无效");
    }
    return this.withSettingsView((_service, view) => {
      const provider = view.providers.find(
        (candidate) =>
          candidate.providerId === selection.providerId && isEligibleProvider(candidate),
      );
      const model = provider?.models.find(
        (candidate) => candidate.modelId === selection.modelId && isTextModel(candidate),
      );
      const api = provider?.effectiveConfig.api;
      const apiKey = provider ? apiKeyOf(provider) : undefined;
      if (
        !provider ||
        !model ||
        !api ||
        typeof api.baseUrl !== "string" ||
        !api.baseUrl ||
        !isModelProtocol(api.type) ||
        !hasUsableModelEndpoint(provider) ||
        !apiKey
      ) {
        throw new Error("所选模型当前不可用，请重新选择");
      }
      const headers: Record<string, string> = {};
      for (const [name, value] of Object.entries(api.headers ?? {})) {
        if (
          typeof name !== "string" ||
          typeof value !== "string" ||
          !name ||
          /[\r\n]/.test(name) ||
          /[\r\n]/.test(value)
        ) {
          throw new Error("所选 Provider 的请求头配置无效");
        }
        headers[name] = value;
      }
      const maxOutputTokens = positiveInteger(
        model.effectiveConfig?.optionSpecs?.maxOutputTokens?.max,
      );
      const contextWindow = positiveInteger(model.effectiveConfig?.properties?.contextWindow);
      return {
        providerId: provider.providerId,
        modelId: model.modelId,
        protocol: api.type,
        baseUrl: api.baseUrl,
        apiKey,
        headers,
        ...(maxOutputTokens ? { maxOutputTokens } : {}),
        ...(contextWindow ? { contextWindow } : {}),
      };
    });
  }

  async getSearchCredentials(): Promise<SearchCredentialOption[]> {
    const view = await this.withSettingsView((_service, current) => current);
    return searchCredentialView(view).map(({ option }) => ({ ...option }));
  }

  /** Main-process-only: the returned key must never cross IPC or the model catalog. */
  async resolveSearchCredential(
    providerId: string,
    service: SearchServiceId,
  ): Promise<{ apiKey: string; revision: number }> {
    if ((service !== "deepseek" && service !== "zhipu") || !providerId) {
      throw new Error("搜索凭据选择无效");
    }
    return this.withSettingsView((_settings, view) => {
      const credential = searchCredentialView(view).find(
        (candidate) =>
          candidate.option.providerId === providerId && candidate.option.service === service,
      );
      if (!credential) throw new Error("所选搜索凭据当前不可用，请重新配置");
      return { apiKey: credential.apiKey, revision: credential.revision };
    });
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.epoch += 1;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    this.listeners.clear();
    this.disposeSettingsSubscription();
    this.services = undefined;
    this.connectPromise = undefined;
    const socket = this.socket;
    this.socket = undefined;
    try {
      socket?.close();
    } catch {
      // The transport may already be closed.
    }
  }

  private async withSettingsView<T>(
    read: (service: ProviderSettingsService, view: ProviderSettingsView) => T | Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      this.assertActive();
      const services = await this.ensureServices();
      const epoch = this.epoch;
      const settingsEpoch = this.settingsEpoch;
      const service = services.providerSettingsService;
      let view: ProviderSettingsView;
      try {
        view = await service.getView();
      } catch (error) {
        if (this.disposed) throw new BridgeDisposedError();
        if (!this.isCurrent(epoch, services) || settingsEpoch !== this.settingsEpoch) continue;
        throw this.safeError(error);
      }
      if (!this.isCurrent(epoch, services) || settingsEpoch !== this.settingsEpoch) continue;
      const result = await read(service, view);
      if (!this.isCurrent(epoch, services) || settingsEpoch !== this.settingsEpoch) continue;
      return result;
    }
    this.assertActive();
    throw new Error("模型设置已变化，请重试");
  }

  private ensureServices(): Promise<ServiceAccessor> {
    this.assertActive();
    if (this.services) return Promise.resolve(this.services);
    if (this.connectPromise) return this.connectPromise;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    const epoch = this.epoch;
    const pending = this.open(epoch);
    this.connectPromise = pending;
    const clear = (): void => {
      if (this.connectPromise === pending) this.connectPromise = undefined;
    };
    void pending.then(clear, clear);
    return pending;
  }

  private async open(epoch: number): Promise<ServiceAccessor> {
    let services: ServiceAccessor;
    try {
      services = await connectViaWebSocket(this.wsUrl, {
        onOpenSocket: (socket) => {
          if (!this.isCurrent(epoch)) {
            try {
              socket.close();
            } catch {
              // Stale socket.
            }
            return;
          }
          this.socket = socket;
        },
        onClose: () => this.handleTransportClose(epoch),
      });
    } catch (error) {
      if (this.disposed || epoch !== this.epoch) throw new BridgeDisposedError();
      this.scheduleReconnect();
      throw this.safeError(error);
    }
    if (!this.isCurrent(epoch)) {
      try {
        this.socket?.close();
      } catch {
        // Stale socket.
      }
      throw new BridgeDisposedError();
    }
    const service = services.providerSettingsService;
    if (!service?.getView || !service.onDidChange) {
      try {
        this.socket?.close();
      } catch {
        // Ignore close failures.
      }
      throw new Error("本地 ZCode Server 未提供模型设置服务");
    }
    this.services = services;
    let subscription: Disposable;
    try {
      subscription = service.onDidChange((view) => {
        if (!this.isCurrent(epoch, services)) return;
        this.settingsEpoch += 1;
        try {
          this.emit(buildChatModelCatalog(view));
        } catch {
          // A settings notification must not tear down the RPC connection.
        }
      });
    } catch (error) {
      this.services = undefined;
      try {
        this.socket?.close();
      } catch {
        // Ignore close failures.
      }
      throw this.safeError(error);
    }
    if (!this.isCurrent(epoch, services)) {
      try {
        subscription.dispose();
      } catch {
        // Stale subscription.
      }
      throw new BridgeDisposedError();
    }
    this.settingsSubscription = subscription;
    this.reconnectAttempt = 0;
    return services;
  }

  private handleTransportClose(epoch: number): void {
    if (this.disposed || epoch !== this.epoch) return;
    this.epoch += 1;
    this.disposeSettingsSubscription();
    this.services = undefined;
    this.socket = undefined;
    this.connectPromise = undefined;
    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer) return;
    const delay = Math.min(
      RECONNECT_MAX_DELAY_MS,
      RECONNECT_BASE_DELAY_MS * 2 ** this.reconnectAttempt,
    );
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      void this.ensureServices().catch(() => undefined);
    }, delay);
    this.reconnectTimer.unref?.();
  }

  private disposeSettingsSubscription(): void {
    const subscription = this.settingsSubscription;
    this.settingsSubscription = undefined;
    try {
      subscription?.dispose();
    } catch {
      // The old transport may already have disposed its subscriptions.
    }
  }

  private emit(catalog: ChatModelCatalog): void {
    if (this.disposed) return;
    for (const listener of this.listeners) {
      try {
        listener(catalog);
      } catch {
        // Consumer failures are isolated from settings transport lifecycle.
      }
    }
  }

  private isCurrent(epoch: number, services?: ServiceAccessor): boolean {
    return !this.disposed && epoch === this.epoch && (!services || this.services === services);
  }

  private assertActive(): void {
    if (this.disposed) throw new BridgeDisposedError();
  }

  private safeError(error: unknown): Error {
    if (error instanceof BridgeDisposedError) return error;
    const raw = error instanceof Error ? error.message : String(error);
    const redacted = raw
      .split(this.token)
      .join("[redacted]")
      .split(encodeURIComponent(this.token))
      .join("[redacted]");
    return new Error(redacted || "本地 ZCode Server 暂不可用");
  }
}
