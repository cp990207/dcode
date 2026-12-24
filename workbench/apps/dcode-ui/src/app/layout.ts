export type LayoutView = "chat" | "trace" | "context" | "mcp" | "settings";

export interface LayoutState {
  collapsed: boolean;
  tab: LayoutView;
}

const VIEWS: LayoutView[] = ["chat", "trace", "context", "mcp", "settings"];

export const DEFAULT_LAYOUT: LayoutState = {
  collapsed: false,
  tab: "chat",
};

export const DEFAULT_SIDEBAR_WIDTH = 240;
export const MIN_SIDEBAR_WIDTH = 200;
export const MAX_SIDEBAR_WIDTH = 360;
export const SIDEBAR_WIDTH_STORAGE_KEY = "dcode-sidebar-width";
const LEGACY_DEFAULT_SIDEBAR_WIDTH = 304;

export function normalizeSidebarWidth(value: unknown): number {
  if (value === null || value === undefined || (typeof value === "string" && !value.trim())) {
    return DEFAULT_SIDEBAR_WIDTH;
  }
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return DEFAULT_SIDEBAR_WIDTH;
  return Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, Math.round(numeric)));
}

export function loadSidebarWidth(storage?: Pick<Storage, "getItem">): number {
  if (!storage) return DEFAULT_SIDEBAR_WIDTH;
  try {
    const stored = storage.getItem(SIDEBAR_WIDTH_STORAGE_KEY);
    // Phase 26.2 shipped 304px as its default. Migrate that value to the new
    // 240px default while preserving widths the user explicitly resized to.
    if (stored === String(LEGACY_DEFAULT_SIDEBAR_WIDTH)) return DEFAULT_SIDEBAR_WIDTH;
    return normalizeSidebarWidth(stored);
  } catch {
    return DEFAULT_SIDEBAR_WIDTH;
  }
}

export function saveSidebarWidth(storage: Pick<Storage, "setItem"> | undefined, width: number): void {
  if (!storage) return;
  try {
    storage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(normalizeSidebarWidth(width)));
  } catch {
    /* ignore quota/security errors */
  }
}

export function normalizeLayoutTab(tab: LayoutView): LayoutView {
  return tab === "trace" || tab === "context" || tab === "mcp" ? "chat" : tab;
}

export function legacyDetailTab(tab: LayoutView): "trace" | "context" | "mcp" | undefined {
  return tab === "trace" || tab === "context" || tab === "mcp" ? tab : undefined;
}

export function loadLayout(storage?: Pick<Storage, "getItem">): LayoutState {
  if (!storage) return { ...DEFAULT_LAYOUT };
  try {
    const parsed = JSON.parse(storage.getItem("dcode-layout") ?? "null");
    if (!parsed || typeof parsed !== "object") return { ...DEFAULT_LAYOUT };
    const tab = VIEWS.includes(parsed.tab) ? parsed.tab : DEFAULT_LAYOUT.tab;
    return {
      collapsed: parsed.collapsed === true,
      tab,
    };
  } catch {
    return { ...DEFAULT_LAYOUT };
  }
}

export function saveLayout(storage: Pick<Storage, "setItem"> | undefined, state: LayoutState): void {
  if (!storage) return;
  try {
    storage.setItem("dcode-layout", JSON.stringify(state));
  } catch {
    /* ignore quota/security errors */
  }
}
