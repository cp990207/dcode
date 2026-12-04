import { describe, expect, it, vi } from "vitest";
import {
  buildInfoRows,
  formatBuiltAt,
  loadRuntimeInfo,
  parseBuildInfo,
  parseServerVersion,
  shortCommit,
} from "./version";

const build = {
  app: "dcode-ui",
  version: "0.10.0",
  phase: "Phase 11 · Provider 自由配置与桌面主题",
  gitCommit: "8dca1af1234567890",
  gitBranch: "phase/4-stability",
  gitDirty: false,
  builtAt: "2026-12-03T09:05:00",
  coreVersion: "4.0.0",
  coreCommit: "a4b4445141eb7d3b3e99eada9292775383bfc44e",
  coreSource: "zai-org/ZCode@main",
  nodeVersion: "v24.23.0",
};

describe("parseBuildInfo", () => {
  it("parses a complete build manifest", () => {
    expect(parseBuildInfo(build)).toEqual(build);
  });

  it("fills optional fields and keeps dirty flag", () => {
    const parsed = parseBuildInfo({
      app: "dcode-ui",
      version: "0.10.0",
      gitCommit: "abc",
      gitDirty: true,
    });
    expect(parsed?.gitDirty).toBe(true);
    expect(parsed?.gitBranch).toBe("unknown");
    expect(parsed?.coreCommit).toBe("unknown");
    expect(parsed?.phase).toBeUndefined();
  });

  it("rejects malformed values", () => {
    expect(parseBuildInfo(undefined)).toBeUndefined();
    expect(parseBuildInfo("0.4.0")).toBeUndefined();
    expect(parseBuildInfo({ app: "dcode-ui" })).toBeUndefined();
    expect(parseBuildInfo({ app: "dcode-ui", version: "0.4.0" })).toBeUndefined();
  });
});

describe("parseServerVersion", () => {
  it("parses server-info subset", () => {
    expect(parseServerVersion({ version: "4.0.0", protocolVersion: "v4" })).toEqual({
      version: "4.0.0",
      protocolVersion: "v4",
    });
  });

  it("returns undefined when neither field is present", () => {
    expect(parseServerVersion({})).toBeUndefined();
    expect(parseServerVersion(null)).toBeUndefined();
  });
});

describe("shortCommit", () => {
  it("truncates hashes and keeps unknown", () => {
    expect(shortCommit("a4b4445141eb7d3b3e99eada")).toBe("a4b4445141eb");
    expect(shortCommit("unknown")).toBe("unknown");
    expect(shortCommit("")).toBe("unknown");
  });
});

describe("formatBuiltAt", () => {
  it("formats a date and tolerates invalid input", () => {
    expect(formatBuiltAt("2026-12-03T09:05:00")).toMatch(/^2026-12-03 \d{2}:\d{2}$/);
    expect(formatBuiltAt("not-a-date")).toBe("not-a-date");
    expect(formatBuiltAt("")).toBe("未知");
  });
});

describe("buildInfoRows", () => {
  it("shows build, phase, core and protocol rows", () => {
    const rows = buildInfoRows({ build, server: { version: "4.0.0", protocolVersion: "4" } });
    const values = Object.fromEntries(rows.map((row) => [row.label, row.value]));
    expect(values["dcode UI"]).toBe("v0.10.0");
    expect(values["产品阶段"]).toBe("Phase 11 · Provider 自由配置与桌面主题");
    expect(values["构建来源"]).toBe("phase/4-stability @ 8dca1af12345");
    expect(values["ZCode 核心"]).toBe("v4.0.0 @ a4b4445141eb");
    expect(values["协议版本"]).toBe("4");
    expect(values["运行环境"]).toBe("Node v24.23.0");
    expect(rows.some((row) => row.label === "服务端版本")).toBe(false);
  });

  it("omits the phase row for legacy manifests", () => {
    const rows = buildInfoRows({ build: { ...build, phase: undefined } });
    expect(rows.some((row) => row.label === "产品阶段")).toBe(false);
  });

  it("marks dirty builds", () => {
    const rows = buildInfoRows({ build: { ...build, gitDirty: true } });
    expect(rows[0].value).toContain("未提交改动");
  });

  it("falls back to development mode without a manifest", () => {
    const rows = buildInfoRows({ server: { version: "4.0.0", protocolVersion: "4" } });
    expect(rows[0].value).toContain("开发模式");
    expect(rows[1].value).toBe("v4.0.0");
  });

  it("adds the server version when it differs from the core version", () => {
    const rows = buildInfoRows({ build, server: { version: "4.1.0" } });
    expect(rows.at(-1)).toEqual({ label: "服务端版本", value: "v4.1.0" });
  });
});

describe("loadRuntimeInfo", () => {
  it("loads both endpoints and tolerates failures", async () => {
    const fetcher = vi.fn(async (url: string) => {
      if (url === "/version.json") return new Response(JSON.stringify(build), { status: 200 });
      if (url === "/api/server-info") return new Response("missing", { status: 404 });
      return new Response("not found", { status: 404 });
    }) as unknown as typeof fetch;
    const info = await loadRuntimeInfo(fetcher);
    expect(info.build?.version).toBe("0.10.0");
    expect(info.build?.phase).toBe("Phase 11 · Provider 自由配置与桌面主题");
    expect(info.server).toBeUndefined();
  });

  it("returns empty info when both endpoints fail", async () => {
    const fetcher = vi.fn(async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    await expect(loadRuntimeInfo(fetcher)).resolves.toEqual({
      build: undefined,
      server: undefined,
    });
  });
});
