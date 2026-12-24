import { useEffect, useRef, type RefObject } from "react";
import type { WorkspaceFileEntry } from "@zcode/shared";
import { Icon } from "../components/Icon";
import { usePopoverPosition } from "../components/usePopoverPosition";

export const COMPOSER_MENTION_MENU_ID = "composer-mention-menu";

export function ComposerMentionMenu({
  anchorRef,
  items,
  selectedIndex,
  loading,
  error,
  onHover,
  onSelect,
  onClose,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  items: WorkspaceFileEntry[];
  selectedIndex: number;
  loading: boolean;
  error?: string;
  onHover: (index: number) => void;
  onSelect: (index: number) => void;
  onClose: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const position = usePopoverPosition(anchorRef, "anchor", "left", 8);

  useEffect(() => {
    document.getElementById(`composer-mention-option-${selectedIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex, items]);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || anchorRef.current?.contains(target)) return;
      onClose();
    };
    document.addEventListener("pointerdown", closeOutside, true);
    return () => document.removeEventListener("pointerdown", closeOutside, true);
  }, [anchorRef, onClose]);

  return (
    <div
      ref={rootRef}
      id={COMPOSER_MENTION_MENU_ID}
      className="composer-command-menu composer-mention-menu"
      style={position}
      role="listbox"
      aria-label="引用工作区文件"
    >
      <div className="composer-command-scroll">
        {items.map((item, index) => (
          <button
            key={item.path}
            id={`composer-mention-option-${index}`}
            type="button"
            role="option"
            aria-selected={selectedIndex === index}
            className={selectedIndex === index ? "composer-command-item active" : "composer-command-item"}
            onMouseDown={(event) => {
              event.preventDefault();
              onSelect(index);
            }}
            onMouseMove={selectedIndex === index ? undefined : () => onHover(index)}
          >
            <Icon name={item.type === "directory" ? "folder" : "file"} size={15} />
            <span className="composer-command-name">{item.relativePath}</span>
          </button>
        ))}
        {loading ? <div className="composer-command-empty">正在搜索工作区文件…</div> : null}
        {!loading && items.length === 0 ? (
          <div className="composer-command-empty" role="status">
            {error ? `文件搜索不可用：${error}` : "没有匹配的文件"}
          </div>
        ) : null}
      </div>
      <div className="composer-command-hint">
        <Icon name="info" size={14} />
        <span>仅引用当前工作区内的文件</span>
        <span className="composer-command-hint-keys">↑↓ 选择 · Enter 填入 · Esc 关闭</span>
      </div>
    </div>
  );
}
