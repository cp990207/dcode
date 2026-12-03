export interface BuildInfo {
  app: string;
  version: string;
  phase?: string;
  gitCommit: string;
  gitBranch: string;
  gitDirty: boolean;
  builtAt: string;
  coreVersion: string;
  coreCommit: string;
  coreSource: string;
  nodeVersion: string;
}

export interface ServerVersionInfo {
  version?: string;
  protocolVersion?: string;
}

export interface RuntimeInfo {
  build?: BuildInfo;
  server?: ServerVersionInfo;
}

export interface InfoRow {
  label: string;
  value: string;
  title?: string;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function parseBuildInfo(value: unknown): BuildInfo | undefined {
  if (!value || typeof value !== "object") return undefined;
  const record = value as Record<string, unknown>;
  const app = text(record.app);
  const version = text(record.version);
  const gitCommit = text(record.gitCommit);
  if (!app || !version || !gitCommit) return undefined;
  const phase = text(record.phase);
  return {
    app,
    version,
    ...(phase ? { phase } : {}),
    gitCommit,
    gitBranch: text(record.gitBranch) ?? "unknown",
    gitDirty: record.gitDirty === true,
    builtAt: text(record.builtAt) ?? "",
    coreVersion: text(record.coreVersion) ?? "unknown",
    coreCommit: text(record.coreCommit) ?? "unknown",
    coreSource: text(record.coreSource) ?? "unknown",
    nodeVersion: text(record.nodeVersion) ?? "unknown",
  };
}

export function parseServerVersion(value: unknown): ServerVersionInfo | undefined {
  if (!value || typeof value !== "object") return undefined;
  const record = value as Record<string, unknown>;
  const version = text(record.version);
  const protocolVersion = text(record.protocolVersion);
  if (!version && !protocolVersion) return undefined;
  return { version, protocolVersion };
}

export function shortCommit(commit: string): string {
  const value = commit.trim();
  if (!value || value === "unknown") return "unknown";
  return value.slice(0, 12);
}

export function formatBuiltAt(value: string): string {
  if (!value) return "未知";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function buildInfoRows(info: RuntimeInfo | undefined): InfoRow[] {
  const build = info?.build;
  const server = info?.server;
  if (!build) {
    return [
      { label: "dcode UI", value: "开发模式（未找到 version.json）" },
      {
        label: "ZCode 核心",
        value: server?.version ? `v${server.version}` : "未连接",
      },
      { label: "协议版本", value: server?.protocolVersion ?? "未连接" },
    ];
  }

  const rows: InfoRow[] = [
    {
      label: "dcode UI",
      value: `v${build.version}${build.gitDirty ? " · 工作区有未提交改动" : ""}`,
    },
    ...(build.phase ? [{ label: "产品阶段", value: build.phase }] : []),
    {
      label: "构建来源",
      value: `${build.gitBranch} @ ${shortCommit(build.gitCommit)}`,
      title: build.gitCommit,
    },
    { label: "构建时间", value: formatBuiltAt(build.builtAt) },
    {
      label: "ZCode 核心",
      value: `v${build.coreVersion} @ ${shortCommit(build.coreCommit)}`,
      title: `${build.coreSource} ${build.coreCommit}`,
    },
    { label: "协议版本", value: server?.protocolVersion ?? "未连接" },
    { label: "运行环境", value: `Node ${build.nodeVersion}` },
  ];
  if (server?.version && server.version !== build.coreVersion) {
    rows.push({ label: "服务端版本", value: `v${server.version}` });
  }
  return rows;
}

async function loadJson(url: string, fetcher: typeof fetch): Promise<unknown> {
  try {
    const response = await fetcher(url, { cache: "no-store" });
    if (!response.ok) return undefined;
    return await response.json();
  } catch {
    return undefined;
  }
}

export async function loadRuntimeInfo(fetcher: typeof fetch = fetch): Promise<RuntimeInfo> {
  const [buildValue, serverValue] = await Promise.all([
    loadJson("/version.json", fetcher),
    loadJson("/api/server-info", fetcher),
  ]);
  return {
    build: parseBuildInfo(buildValue),
    server: parseServerVersion(serverValue),
  };
}
