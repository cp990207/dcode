import type { ReactNode } from "react";
import { Icon } from "../components/Icon";

export type DetailTab = "chat" | "trace" | "context" | "mcp";

const TABS: Array<{ id: DetailTab; label: string }> = [
  { id: "chat", label: "对话" },
  { id: "trace", label: "轨迹" },
  { id: "context", label: "上下文" },
  { id: "mcp", label: "能力" },
];

export function DetailPanel({
  activeTab,
  onTabChange,
  onClose,
  children,
}: {
  activeTab: DetailTab;
  onTabChange: (tab: DetailTab) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <aside className="detail-panel" aria-label="会话详情">
      <header className="detail-panel-header">
        <div className="view-tabs" role="tablist" aria-label="会话视图" data-active-index={TABS.findIndex((tab) => tab.id === activeTab)}>
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={activeTab === tab.id ? "view-tab active" : "view-tab"}
              onClick={() => onTabChange(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <button type="button" className="icon-button" aria-label="关闭详情面板" title="关闭详情面板" onClick={onClose}>
          <Icon name="close" size={17} />
        </button>
      </header>
      <div className="detail-panel-body" role="tabpanel">
        {children}
      </div>
    </aside>
  );
}
