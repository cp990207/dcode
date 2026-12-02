import { useCallback, useEffect, useRef, useState } from "react";
import { ZCodeSessionClient, type ConnectionStatus } from "../zcode/connection";
import { emptyView, type SessionView } from "../zcode/rows";
import type { McpServerItem } from "../zcode/mcp";

export interface ZCodeSessionState {
  view: SessionView;
  status: ConnectionStatus;
  error?: string;
  send: (text: string) => Promise<void>;
  stop: () => void;
  newSession: () => void;
  openSession: (sessionId: string) => void;
  switchModel: (providerId: string, modelId: string) => Promise<void>;
  resolveInteraction: (interactionId: string, optionId: string) => Promise<void>;
  mcpServers: McpServerItem[];
  mcpLoading: boolean;
  mcpError?: string;
  refreshMcp: () => Promise<void>;
}

export function useZCodeSession(): ZCodeSessionState {
  const [view, setView] = useState<SessionView>(emptyView);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [error, setError] = useState<string>();
  const [mcpServers, setMcpServers] = useState<McpServerItem[]>([]);
  const [mcpLoading, setMcpLoading] = useState(false);
  const [mcpError, setMcpError] = useState<string>();
  const clientRef = useRef<ZCodeSessionClient | null>(null);

  useEffect(() => {
    const client = new ZCodeSessionClient({
      onView: setView,
      onStatus: (next, message) => {
        setStatus(next);
        setError(message);
      },
    });
    clientRef.current = client;
    void client.connect().catch(() => undefined);
    return () => {
      client.close();
      clientRef.current = null;
    };
  }, []);

  const send = useCallback(async (text: string) => {
    await clientRef.current?.send(text);
  }, []);

  const stop = useCallback(() => {
    void clientRef.current?.stop();
  }, []);

  const newSession = useCallback(() => {
    void clientRef.current?.createSession().catch(() => undefined);
  }, []);

  const openSession = useCallback((sessionId: string) => {
    void clientRef.current?.openSession(sessionId).catch(() => undefined);
  }, []);

  const switchModel = useCallback(async (providerId: string, modelId: string) => {
    await clientRef.current?.switchModel(providerId, modelId);
  }, []);

  const resolveInteraction = useCallback(async (interactionId: string, optionId: string) => {
    await clientRef.current?.resolveInteraction(interactionId, optionId);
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

  return {
    view,
    status,
    error,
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
  };
}
