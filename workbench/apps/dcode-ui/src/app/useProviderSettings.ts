import { useCallback, useEffect, useRef, useState } from "react";
import type { ProviderSettingsView } from "@zcode/services";
import type { ProviderFormCallbacks } from "./ProviderForms";
import {
  isStaleProviderSettingsError,
  ProviderSettingsClient,
  type CustomProviderCreateInput,
  type ProviderCreateInput,
  type SaveProviderModelInput,
} from "../zcode/settingsClient";

export interface ProviderSettingsState {
  providerSettings?: ProviderSettingsView;
  providerSettingsLoading: boolean;
  providerSettingsError?: string;
  refreshProviderSettings: () => Promise<void>;
  createProvider: ProviderFormCallbacks["onCreate"];
  createCustomProvider: ProviderFormCallbacks["onCreateCustom"];
  addProviderModel: ProviderFormCallbacks["onAddModel"];
  saveProviderModel: ProviderFormCallbacks["onSaveModel"];
  deleteProviderModel: ProviderFormCallbacks["onDeleteModel"];
  setProviderModelEnabled: ProviderFormCallbacks["onSetModelEnabled"];
  deleteProvider: ProviderFormCallbacks["onDeleteProvider"];
  saveProvider: ProviderFormCallbacks["onSave"];
}

function errorText(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

/**
 * Provider settings live on their own transport lifecycle. The full view is
 * intended for SettingsPanel only; chat UI must consume the separate ChatClient
 * model catalog and never receive Provider configuration or secrets.
 */
export function useProviderSettings(): ProviderSettingsState {
  const [providerSettings, setProviderSettings] = useState<ProviderSettingsView>();
  const [providerSettingsLoading, setProviderSettingsLoading] = useState(false);
  const [providerSettingsError, setProviderSettingsError] = useState<string>();
  const clientRef = useRef<ProviderSettingsClient | undefined>(undefined);
  const mountedRef = useRef(false);
  const requestIdRef = useRef(0);
  const resetRevisionRef = useRef(false);

  const applyView = useCallback((view: ProviderSettingsView) => {
    const resetRevision = resetRevisionRef.current;
    resetRevisionRef.current = false;
    setProviderSettings((current) =>
      resetRevision || !current || view.revision >= current.revision ? view : current,
    );
    setProviderSettingsError(undefined);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const client = new ProviderSettingsClient({
      onView: (view) => {
        if (mountedRef.current) applyView(view);
      },
      onStatus: (status, message) => {
        if (!mountedRef.current) return;
        if (status === "connected") {
          resetRevisionRef.current = true;
          setProviderSettingsError(undefined);
        }
        if (status === "reconnecting" || status === "error") {
          setProviderSettingsError(message ?? "Provider 设置连接不可用");
        }
      },
      onError: (message) => {
        if (mountedRef.current) setProviderSettingsError(message);
      },
    });
    clientRef.current = client;
    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
      client.dispose();
      if (clientRef.current === client) clientRef.current = undefined;
    };
  }, [applyView]);

  const runOperation = useCallback(
    async <T,>(
      operation: (client: ProviderSettingsClient) => Promise<{
        view: ProviderSettingsView;
        value: T;
      }>,
    ): Promise<T> => {
      const client = clientRef.current;
      if (!client) throw new Error("Provider 设置客户端尚未就绪");
      const requestId = ++requestIdRef.current;
      setProviderSettingsLoading(true);
      setProviderSettingsError(undefined);
      try {
        const result = await operation(client);
        if (mountedRef.current && requestId === requestIdRef.current) applyView(result.view);
        return result.value;
      } catch (cause) {
        if (
          mountedRef.current &&
          requestId === requestIdRef.current &&
          !isStaleProviderSettingsError(cause)
        ) {
          setProviderSettingsError(errorText(cause));
        }
        throw cause;
      } finally {
        if (mountedRef.current && requestId === requestIdRef.current) {
          setProviderSettingsLoading(false);
        }
      }
    },
    [applyView],
  );

  const refreshProviderSettings = useCallback(async () => {
    try {
      await runOperation(async (client) => {
        const view = await client.getView();
        return { view, value: undefined };
      });
    } catch (cause) {
      // Refresh is also called from effects without a rejection handler. The
      // client/hook already surface actionable errors; stale transports are
      // expected during reconnect and must not replace the current view.
      if (!isStaleProviderSettingsError(cause) && !clientRef.current) {
        setProviderSettingsError(errorText(cause));
      }
    }
  }, [runOperation]);

  const createProvider = useCallback(
    async (input: ProviderCreateInput) =>
      runOperation(async (client) => {
        const result = await client.createProvider(input);
        return { view: result.view, value: { providerId: result.providerId } };
      }),
    [runOperation],
  );

  const createCustomProvider = useCallback(
    async (input: CustomProviderCreateInput) =>
      runOperation(async (client) => {
        const result = await client.createCustomProvider(input);
        return { view: result.view, value: { modelErrors: result.modelErrors } };
      }),
    [runOperation],
  );

  const addProviderModel = useCallback(
    async (providerId: string, modelId: string, config: Record<string, any>) =>
      runOperation(async (client) => {
        const view = await client.addProviderModel(providerId, modelId, config);
        return { view, value: undefined };
      }),
    [runOperation],
  );

  const saveProviderModel = useCallback(
    async (input: SaveProviderModelInput) =>
      runOperation(async (client) => {
        const view = await client.saveProviderModel(input);
        return { view, value: undefined };
      }),
    [runOperation],
  );

  const deleteProviderModel = useCallback(
    async (providerId: string, modelId: string) =>
      runOperation(async (client) => {
        const view = await client.deleteProviderModel(providerId, modelId);
        return { view, value: undefined };
      }),
    [runOperation],
  );

  const setProviderModelEnabled = useCallback(
    async (providerId: string, modelId: string, enabled: boolean) =>
      runOperation(async (client) => {
        const view = await client.setProviderModelEnabled(providerId, modelId, enabled);
        return { view, value: undefined };
      }),
    [runOperation],
  );

  const deleteProvider = useCallback(
    async (providerId: string) =>
      runOperation(async (client) => {
        const view = await client.deleteProvider(providerId);
        return { view, value: undefined };
      }),
    [runOperation],
  );

  const saveProvider = useCallback(
    async (
      providerId: string,
      config: Record<string, any>,
      metadata?: { providerName?: string; templateId?: string; enabled?: boolean },
    ) =>
      runOperation(async (client) => {
        const view = await client.saveProvider(providerId, config, metadata);
        return { view, value: undefined };
      }),
    [runOperation],
  );

  return {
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
  };
}
