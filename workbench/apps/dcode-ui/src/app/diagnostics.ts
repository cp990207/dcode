import type { BuildInfo, ServerVersionInfo } from "./version";
import { hasUiStorage, uiStorage } from "../zcode/storage";

export const DIAGNOSTICS_KEY = "dcode-diagnostics:v1";
export const MAX_DIAGNOSTIC_EVENTS = 50;

export type DiagnosticKind = "connection" | "error" | "action";

export interface DiagnosticEvent {
  at: string;
  kind: DiagnosticKind;
  message: string;
  detail?: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface DiagnosticsReport {
  schemaVersion: 1;
  collectedAt: string;
  app: {
    uiVersion?: string;
    uiCommit?: string;
    coreVersion?: string;
    coreCommit?: string;
    protocolVersion?: string;
    serverVersion?: string;
  };
  page: {
    href: string;
    userAgent: string;
  };
  events: DiagnosticEvent[];
}

export interface CollectDiagnosticsInput {
  build?: BuildInfo;
  server?: ServerVersionInfo;
  events: DiagnosticEvent[];
  now?: Date;
  location?: string;
  userAgent?: string;
}

function defaultStorage(): StorageLike | undefined {
  return hasUiStorage() ? uiStorage : undefined;
}

export function redactSecrets(value: string): string {
  return value
    .replace(
      /((?:api[_-]?key|access[_-]?key|token|secret|password)"?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;}]+)/gi,
      "$1[redacted]",
    )
    .replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, "[redacted-key]");
}

function sanitize(value: unknown, max: number): string {
  return redactSecrets(String(value ?? "")).slice(0, max).trim();
}

export function normalizeEvent(value: unknown): DiagnosticEvent | undefined {
  if (!value || typeof value !== "object") return undefined;
  const record = value as Record<string, unknown>;
  const kind = record.kind;
  if (kind !== "connection" && kind !== "error" && kind !== "action") return undefined;
  const message = sanitize(record.message, 500);
  if (!message) return undefined;
  return {
    at: typeof record.at === "string" ? record.at : new Date().toISOString(),
    kind,
    message,
    ...(record.detail ? { detail: sanitize(record.detail, 1000) } : {}),
  };
}

export function readEvents(storage: StorageLike | undefined = defaultStorage()): DiagnosticEvent[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(DIAGNOSTICS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeEvent)
      .filter((event): event is DiagnosticEvent => Boolean(event))
      .slice(-MAX_DIAGNOSTIC_EVENTS);
  } catch {
    return [];
  }
}

export function recordEvent(
  event: Omit<DiagnosticEvent, "at"> & { at?: string },
  storage: StorageLike | undefined = defaultStorage(),
): DiagnosticEvent[] {
  if (!storage) return [];
  const normalized = normalizeEvent({
    ...event,
    at: event.at ?? new Date().toISOString(),
  });
  if (!normalized) return readEvents(storage);
  const next = [...readEvents(storage), normalized].slice(-MAX_DIAGNOSTIC_EVENTS);
  try {
    storage.setItem(DIAGNOSTICS_KEY, JSON.stringify(next));
  } catch {
    /* 存储失败不影响主流程。 */
  }
  return next;
}

export function clearEvents(storage: StorageLike | undefined = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(DIAGNOSTICS_KEY);
  } catch {
    /* ignore */
  }
}

export function collectDiagnostics(input: CollectDiagnosticsInput): DiagnosticsReport {
  const now = input.now ?? new Date();
  const build = input.build;
  const server = input.server;
  return {
    schemaVersion: 1,
    collectedAt: now.toISOString(),
    app: {
      ...(build?.version ? { uiVersion: build.version } : {}),
      ...(build?.gitCommit ? { uiCommit: build.gitCommit } : {}),
      ...(build?.coreVersion ? { coreVersion: build.coreVersion } : {}),
      ...(build?.coreCommit ? { coreCommit: build.coreCommit } : {}),
      ...(server?.protocolVersion ? { protocolVersion: server.protocolVersion } : {}),
      ...(server?.version ? { serverVersion: server.version } : {}),
    },
    page: {
      href: redactSecrets(input.location ?? "unknown"),
      userAgent: redactSecrets(input.userAgent ?? "unknown"),
    },
    events: input.events.slice(-MAX_DIAGNOSTIC_EVENTS).map((event) => normalizeEvent(event)).filter(
      (event): event is DiagnosticEvent => Boolean(event),
    ),
  };
}

export function buildCrashReport(
  error: unknown,
  events: DiagnosticEvent[],
  now: Date = new Date(),
): string {
  const record = error instanceof Error ? error : new Error(String(error));
  return JSON.stringify(
    {
      schemaVersion: 1,
      collectedAt: now.toISOString(),
      page: {
        href: typeof location !== "undefined" ? redactSecrets(location.href) : "unknown",
        userAgent:
          typeof navigator !== "undefined" ? redactSecrets(navigator.userAgent) : "unknown",
      },
      crash: {
        name: record.name,
        message: redactSecrets(record.message),
        stack: record.stack ? redactSecrets(record.stack).split("\n").slice(0, 20).join("\n") : "",
      },
      events,
    },
    null,
    2,
  );
}
