import type { IconName } from "../components/Icon";

/**
 * User-selectable collaboration modes exposed by the V4
 * `switchCollaborationMode` command. `edit` is intentionally not a menu
 * entry: ZCode keeps it for history compatibility only.
 */
export type AccessMode = "plan" | "build" | "guarded" | "yolo";

export interface AccessModeInfo {
  id: AccessMode;
  label: string;
  description: string;
  icon: IconName;
  /** Choosing this mode requires an explicit risk acknowledgement first. */
  confirm?: boolean;
}

export const ACCESS_MODES: readonly AccessModeInfo[] = [
  {
    id: "plan",
    label: "计划模式",
    description: "编辑前先出计划",
    icon: "plan",
  },
  {
    id: "build",
    label: "变更前确认",
    description: "改文件前先问我",
    icon: "shield",
  },
  {
    id: "guarded",
    label: "自主模式",
    description: "在有风险时询问",
    icon: "shield-check",
  },
  {
    id: "yolo",
    label: "完全访问",
    description: "减少确认次数",
    icon: "unlock",
    confirm: true,
  },
] as const;

const MODE_IDS = new Set<string>(ACCESS_MODES.map((mode) => mode.id));

/** Core values that are not menu entries still need a stable display mode. */
export function normalizeAccessMode(value: unknown): AccessMode {
  const raw = String(value ?? "").trim();
  if (MODE_IDS.has(raw)) return raw as AccessMode;
  switch (raw) {
    case "auto":
      return "guarded";
    case "bypassPermissions":
    case "agent-full-access":
    case "agent_full_access":
    case "full-access":
    case "full_access":
      return "yolo";
    // `edit`/`acceptEdits`/`default`/unknown all read as the safe default.
    default:
      return "build";
  }
}

export function accessModeInfo(mode: AccessMode): AccessModeInfo {
  return ACCESS_MODES.find((item) => item.id === mode) ?? ACCESS_MODES[1];
}

const STORAGE_PREFIX = "dcode-access-mode:v1:";

export interface StoredPreference {
  mode: AccessMode;
}

function storageKey(workspacePath: string | undefined): string {
  return `${STORAGE_PREFIX}${workspacePath?.trim() || "default"}`;
}

/**
 * Read the last mode the user accepted for this workspace. Corrupt or
 * unsupported values fall back to `undefined` so the core mode wins.
 */
export function readPreferredAccessMode(
  storage: Pick<Storage, "getItem"> | null | undefined,
  workspacePath: string | undefined,
): AccessMode | undefined {
  if (!storage) return undefined;
  try {
    const raw = storage.getItem(storageKey(workspacePath));
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    const value = typeof parsed === "string" ? parsed : parsed?.mode;
    if (typeof value !== "string") return undefined;
    const normalized = normalizeAccessMode(value);
    return normalized === value ? normalized : undefined;
  } catch {
    return undefined;
  }
}

export function savePreferredAccessMode(
  storage: Pick<Storage, "setItem"> | null | undefined,
  workspacePath: string | undefined,
  mode: AccessMode,
): void {
  if (!storage) return;
  try {
    storage.setItem(storageKey(workspacePath), JSON.stringify({ mode }));
  } catch {
    /* Preference storage is best effort; the session mode still works. */
  }
}
