import { BrandMark } from "../components/BrandMark";
import { Icon } from "../components/Icon";
import type { Mode as AppMode } from "./modeState";

const MODES: Array<{ id: AppMode; label: string; icon: "code" | "chat" | "work"; shortcut: string }> = [
  { id: "code", label: "Code", icon: "code", shortcut: "Ctrl 1" },
  { id: "chat", label: "对话", icon: "chat", shortcut: "Ctrl 2" },
  { id: "work", label: "工作", icon: "work", shortcut: "Ctrl 3" },
];

export function ModeRail({
  mode,
  running = false,
  pending = false,
  onChange,
  onOpenPlugins,
  onOpenSettings,
  userName,
  activeView,
}: {
  mode: AppMode;
  running?: boolean;
  pending?: boolean;
  onChange: (mode: AppMode) => void;
  onOpenPlugins: () => void;
  onOpenSettings: () => void;
  userName?: string;
  activeView?: "plugins" | "settings";
}) {
  const userInitial = userName ? Array.from(userName)[0]?.toUpperCase() : undefined;

  return (
    <nav className="mode-rail" aria-label="应用模式">
      <button type="button" className="mode-rail-brand" aria-label="dcode Code 首页" onClick={() => onChange("code")}>
        <BrandMark size={28} />
      </button>
      <div className="mode-rail-modes">
        {MODES.map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`mode-rail-item${active ? " active" : ""}`}
              aria-label={`${item.label}模式`}
              aria-pressed={active}
              title={`${item.label} · ${item.shortcut}`}
              onClick={() => onChange(item.id)}
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
              {item.id === "code" && (running || pending) ? (
                <span
                  className={`mode-rail-state${pending ? " pending" : ""}`}
                  aria-label={pending ? (running ? "Code 运行中 · 待确认" : "Code 待确认") : "Code 运行中"}
                  title={pending ? (running ? "Code 运行中 · 待确认" : "Code 待确认") : "Code 运行中"}
                />
              ) : null}
            </button>
          );
        })}
      </div>
      <div className="mode-rail-footer">
        <button type="button" className={`mode-rail-footer-button${activeView === "plugins" ? " active" : ""}`} aria-label="插件" title="插件" aria-pressed={activeView === "plugins"} onClick={onOpenPlugins}>
          <Icon name="plug" size={16} />
        </button>
        <button type="button" className={`mode-rail-footer-button${activeView === "settings" ? " active" : ""}`} aria-label="设置" title="设置" aria-pressed={activeView === "settings"} onClick={onOpenSettings}>
          <Icon name="settings" size={16} />
        </button>
        <div
          className="mode-rail-avatar"
          role="img"
          aria-label={userName ? `本地用户 ${userName}` : "本地用户"}
          title={userName || "本地用户"}
          data-user-avatar={userInitial ? "initial" : "fallback"}
        >
          {userInitial ? <span aria-hidden="true">{userInitial}</span> : <Icon name="user" size={16} />}
        </div>
      </div>
    </nav>
  );
}
