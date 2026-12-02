export type LayoutView = "chat" | "trace" | "mcp" | "settings";

export interface LayoutState {
  collapsed: boolean;
  tab: LayoutView;
  showContext: boolean;
}

const VIEWS: LayoutView[] = ["chat", "trace", "mcp", "settings"];

export const DEFAULT_LAYOUT: LayoutState = {
  collapsed: false,
  tab: "chat",
  showContext: false,
};

export function loadLayout(storage?: Pick<Storage, "getItem">): LayoutState {
  if (!storage) return { ...DEFAULT_LAYOUT };
  try {
    const parsed = JSON.parse(storage.getItem("dcode-layout") ?? "null");
    if (!parsed || typeof parsed !== "object") return { ...DEFAULT_LAYOUT };
    const tab = VIEWS.includes(parsed.tab) ? parsed.tab : DEFAULT_LAYOUT.tab;
    return {
      collapsed: parsed.collapsed === true,
      tab,
      showContext: parsed.showContext === true,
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
