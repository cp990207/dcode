import type { ConnectionStatus } from "./connection";
import { reconnectLabel, type ReconnectState } from "./reconnect";

export type ConnectionStatusTone = "connected" | "info" | "warning" | "danger" | "muted";

export interface ConnectionStatusView {
  label: string;
  tone: ConnectionStatusTone;
  connected: boolean;
}

/**
 * Decide what the chrome should say about the transport. A healthy connection
 * is a quiet dot; the initial handshake stays invisible for a moment so a
 * normal startup never flashes "connecting".
 */
export function connectionStatusView(
  status: ConnectionStatus,
  options: { reconnect?: ReconnectState; initialConnectingVisible: boolean },
): ConnectionStatusView | null {
  switch (status) {
    case "connected":
      return { label: "已连接", tone: "connected", connected: true };
    case "connecting":
      return options.initialConnectingVisible
        ? { label: "连接中", tone: "info", connected: false }
        : null;
    case "reconnecting":
      return { label: reconnectLabel(options.reconnect), tone: "warning", connected: false };
    case "error":
      return { label: "连接失败", tone: "danger", connected: false };
    case "closed":
      return { label: "已关闭", tone: "muted", connected: false };
    default:
      return null;
  }
}
