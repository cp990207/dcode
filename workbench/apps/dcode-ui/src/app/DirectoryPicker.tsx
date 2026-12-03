import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "../components/Icon";
import { directoryError, type DirectoryEntry, type DirectoryListing } from "../zcode/directories";
import {
  breadcrumbs,
  isAbsolutePath,
  normalizePath,
  parentDirectory,
  shortenHomePath,
} from "../zcode/paths";

export interface DirectoryPickerProps {
  listDirectory: (path: string, includeHidden?: boolean) => Promise<DirectoryListing>;
  initialPath?: string;
  homePath?: string;
  currentWorkspace?: string;
  recentWorkspaces?: string[];
  onSelect: (path: string) => void;
  onCancel: () => void;
}

const MAX_ROWS = 500;

export function DirectoryPicker({
  listDirectory,
  initialPath,
  homePath,
  currentWorkspace,
  recentWorkspaces = [],
  onSelect,
  onCancel,
}: DirectoryPickerProps) {
  const startPath = normalizePath(initialPath ?? "") || homePath || currentWorkspace || "";
  const [path, setPath] = useState(startPath);
  const [entries, setEntries] = useState<DirectoryEntry[]>([]);
  const [totalDirectories, setTotalDirectories] = useState(0);
  const [truncated, setTruncated] = useState(false);
  const [selected, setSelected] = useState<string>();
  const [loading, setLoading] = useState(Boolean(startPath));
  const [error, setError] = useState<string>();
  const [showHidden, setShowHidden] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(startPath);
  const requestId = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLInputElement>(null);

  const load = async (target: string, hidden = showHidden) => {
    const next = normalizePath(target);
    if (!next) return;
    const id = requestId.current + 1;
    requestId.current = id;
    setPath(next);
    setSelected(undefined);
    setError(undefined);
    setLoading(true);
    try {
      const listing = await listDirectory(next, hidden);
      if (requestId.current !== id) return;
      setPath(listing.path || next);
      setEntries(listing.entries);
      setTotalDirectories(listing.totalDirectories);
      setTruncated(listing.truncated);
    } catch (cause) {
      if (requestId.current !== id) return;
      setEntries([]);
      setTotalDirectories(0);
      setTruncated(false);
      setError(directoryError(cause));
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  };

  useEffect(() => {
    if (startPath) void load(startPath);
    // The picker mounts per open; startPath is its initial location.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (editing) {
      editRef.current?.focus();
      editRef.current?.select();
    }
  }, [editing]);

  const parent = parentDirectory(path);
  const crumbs = breadcrumbs(path, homePath);
  const quickRoots = uniqueRoots([
    { label: "主目录", path: homePath },
    { label: "当前工作区", path: currentWorkspace },
    ...recentWorkspaces.map((entry) => ({ label: undefined, path: entry })),
  ]).filter((root) => root.path && root.path !== path);

  const navigate = (target: string) => {
    setEditing(false);
    void load(target);
  };

  const toggleHidden = () => {
    const next = !showHidden;
    setShowHidden(next);
    if (path) void load(path, next);
  };

  const submitDraft = () => {
    const value = draft.trim();
    if (!value) return;
    if (!isAbsolutePath(value)) {
      setError("请输入绝对路径，例如 D:/projects/demo");
      return;
    }
    navigate(value);
  };

  const handleRowKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    entry: DirectoryEntry,
  ) => {
    if (event.key === "Enter") {
      event.preventDefault();
      navigate(entry.path);
      return;
    }
    if (event.key === "Backspace" && parent) {
      event.preventDefault();
      navigate(parent);
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const rows = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>(".dp-row") ?? []);
    const index = rows.indexOf(event.currentTarget);
    const next = event.key === "ArrowDown" ? index + 1 : index - 1;
    rows[(next + rows.length) % rows.length]?.focus();
  };

  const choose = () => {
    const target = selected ?? path;
    if (target) onSelect(target);
  };

  const chooseNative = async () => {
    const bridge = typeof window !== "undefined" ? window.dcodeDesktop : undefined;
    if (!bridge) return;
    try {
      const picked = await bridge.pickDirectory();
      if (picked) onSelect(picked);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const renderRow = (entry: DirectoryEntry, parentRow = false) => (
    <button
      key={entry.path}
      type="button"
      role="option"
      aria-selected={!parentRow && selected === entry.path}
      className={[
        "dp-row",
        parentRow ? "parent" : "",
        !parentRow && selected === entry.path ? "selected" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      title={entry.path}
      onClick={() => (parentRow ? navigate(entry.path) : setSelected(entry.path))}
      onDoubleClick={() => navigate(entry.path)}
      onKeyDown={(event) => handleRowKeyDown(event, entry)}
    >
      <Icon name={parentRow ? "arrow-left" : "folder"} size={16} />
      <span className="dp-row-name">{parentRow ? "上一级" : entry.name}</span>
      {entry.isSymbolicLink ? <span className="dp-row-tag">链接</span> : null}
      {!parentRow ? <Icon name="chevron-right" size={12} className="dp-row-chevron" /> : null}
    </button>
  );

  return (
    <div className="directory-picker" onKeyDown={(event) => event.key === "Escape" && onCancel()}>
      <div className="dp-location">
        {editing ? (
          <div className="dp-edit">
            <input
              ref={editRef}
              value={draft}
              aria-label="目录路径"
              placeholder="D:/projects/demo"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  submitDraft();
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  setEditing(false);
                }
              }}
            />
            <button type="button" className="dp-edit-go" onClick={submitDraft}>
              前往
            </button>
          </div>
        ) : (
          <>
            <div className="dp-crumbs" aria-label="目录路径">
              {crumbs.map((crumb, index) => (
                <span key={`${crumb.path}-${index}`} className="dp-crumb-seat">
                  {index ? <Icon name="chevron-right" size={12} className="dp-crumb-sep" /> : null}
                  <button
                    type="button"
                    className="dp-crumb"
                    title={crumb.path}
                    onClick={() => navigate(crumb.path)}
                  >
                    {crumb.label}
                  </button>
                </span>
              ))}
            </div>
            <button
              type="button"
              className="dp-edit-trigger"
              aria-label="编辑路径"
              title="编辑路径"
              onClick={() => {
                setDraft(path);
                setEditing(true);
              }}
            >
              <Icon name="edit" size={14} />
            </button>
            {typeof window !== "undefined" && window.dcodeDesktop ? (
              <button
                type="button"
                className="dp-native-trigger"
                title="使用系统目录选择器"
                onClick={() => void chooseNative()}
              >
                系统选择
              </button>
            ) : null}
          </>
        )}
      </div>

      <div className="dp-quick" aria-label="快捷位置">
        {quickRoots.map((root) => (
          <button
            key={root.path}
            type="button"
            className="dp-quick-item"
            title={root.path}
            onClick={() => navigate(root.path)}
          >
            <Icon name="folder-open" size={14} />
            <span>{root.label ?? shortenHomePath(root.path, homePath)}</span>
          </button>
        ))}
        <button
          type="button"
          className={showHidden ? "dp-hidden-toggle active" : "dp-hidden-toggle"}
          aria-pressed={showHidden}
          onClick={toggleHidden}
        >
          <span className="dp-check">{showHidden ? <Icon name="check" size={11} /> : null}</span>
          显示隐藏目录
        </button>
      </div>

      <div className="dp-body">
        <div ref={listRef} className="dp-list" role="listbox" aria-label="目录" aria-busy={loading}>
          {loading ? (
            <div className="dp-status">
              <span className="dp-spinner" aria-hidden="true" />
              正在读取目录…
            </div>
          ) : error ? (
            <div className="dp-status error" role="alert">
              <Icon name="alert" size={15} />
              <div>
                <div>{error}</div>
                <button type="button" className="dp-retry" onClick={() => void load(path)}>
                  重试
                </button>
              </div>
            </div>
          ) : (
            <>
              {parent ? renderRow({ name: "上一级", path: parent, type: "directory" }, true) : null}
              {entries.length ? (
                entries.map((entry) => renderRow(entry))
              ) : (
                <div className="dp-status">此目录没有子目录</div>
              )}
              {truncated ? (
                <div className="dp-status subtle">
                  仅展示前 {MAX_ROWS} 个目录（共 {totalDirectories} 个），请用路径进一步定位
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      <div className="dp-footer">
        <div className="dp-selection" title={selected ?? path}>
          <span>选择：</span>
          <strong>{shortenHomePath(selected ?? path, homePath) || "未选择"}</strong>
        </div>
        <div className="dp-actions">
          <button type="button" className="button" onClick={onCancel}>
            取消
          </button>
          <button
            type="button"
            className="button primary"
            disabled={!path || loading || Boolean(error)}
            onClick={choose}
          >
            选择此目录
          </button>
        </div>
      </div>
    </div>
  );
}

function uniqueRoots(
  roots: Array<{ label?: string; path?: string }>,
): Array<{ label?: string; path: string }> {
  const seen = new Set<string>();
  const result: Array<{ label?: string; path: string }> = [];
  for (const root of roots) {
    if (!root.path) continue;
    const key = normalizePath(root.path).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ label: root.label, path: root.path });
  }
  return result;
}
