import { describe, expect, it } from "vitest";
import { friendlyMcpName, normalizeMcpStatuses, summarizeMcp } from "./mcp";

describe("mcp status normalization", () => {
  it("sorts connected before failed/disconnected and maps fields", () => {
    const items = normalizeMcpStatuses({
      statuses: {
        "plugin:zeta": { status: "disconnected", transport: "stdio", toolCount: 0 },
        "plugin:alpha": { status: "connected", transport: "http", toolCount: 4 },
        "plugin:beta": {
          status: "failed",
          transport: "stdio",
          toolCount: 0,
          error: "no permission",
          failureKind: "not_authenticated",
        },
      },
    });

    expect(items.map((item) => item.label)).toEqual(["alpha", "beta", "zeta"]);
    expect(items[0]).toMatchObject({ status: "connected", transport: "http", toolCount: 4 });
    expect(items[1]).toMatchObject({ status: "failed", error: "no permission" });
  });

  it("summarizes totals and tool count", () => {
    const items = normalizeMcpStatuses({
      statuses: {
        a: { status: "connected", transport: "stdio", toolCount: 15 },
        b: { status: "connected", transport: "stdio", toolCount: 3 },
        c: { status: "failed", transport: "http", toolCount: 0 },
      },
    });

    expect(summarizeMcp(items)).toEqual({ total: 3, connected: 2, failed: 1, tools: 18 });
  });

  it("keeps a friendly label for plugin-prefixed names", () => {
    expect(friendlyMcpName("plugin:documents:documents")).toBe("documents");
    expect(friendlyMcpName("plugin:image-search:image_search")).toBe("image_search");
    expect(friendlyMcpName("plain")).toBe("plain");
  });

  it("handles missing statuses", () => {
    expect(normalizeMcpStatuses(undefined)).toEqual([]);
    expect(summarizeMcp([])).toEqual({ total: 0, connected: 0, failed: 0, tools: 0 });
  });
});
