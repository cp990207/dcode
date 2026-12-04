import { describe, expect, it } from "vitest";
import { connectionStatusView } from "./connectionStatus";

describe("connectionStatusView", () => {
  it("keeps a healthy connection to a quiet dot", () => {
    expect(
      connectionStatusView("connected", { initialConnectingVisible: false }),
    ).toEqual({ label: "已连接", tone: "connected", connected: true });
  });

  it("hides the initial handshake until the delay elapses", () => {
    expect(
      connectionStatusView("connecting", { initialConnectingVisible: false }),
    ).toBeNull();
    expect(
      connectionStatusView("connecting", { initialConnectingVisible: true }),
    ).toEqual({ label: "连接中", tone: "info", connected: false });
  });

  it("shows reconnect attempts with their count", () => {
    expect(
      connectionStatusView("reconnecting", {
        initialConnectingVisible: false,
        reconnect: { attempt: 3, maxAttempts: 8 },
      }),
    ).toEqual({ label: "重连中 3/8", tone: "warning", connected: false });
  });

  it("shows terminal states immediately", () => {
    expect(
      connectionStatusView("error", { initialConnectingVisible: false }),
    ).toEqual({ label: "连接失败", tone: "danger", connected: false });
    expect(
      connectionStatusView("closed", { initialConnectingVisible: false }),
    ).toEqual({ label: "已关闭", tone: "muted", connected: false });
  });
});
