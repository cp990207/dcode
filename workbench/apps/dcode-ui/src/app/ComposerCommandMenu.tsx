import { useEffect, useRef, type RefObject } from "react";
import { Icon } from "../components/Icon";
import { usePopoverPosition } from "../components/usePopoverPosition";
import {
  flattenComposerCommands,
  type ComposerCommandGroup,
  type ComposerCommandItem,
} from "./composerCommands";

export const COMPOSER_COMMAND_MENU_ID = "composer-command-menu";

export function composerCommandOptionId(index: number): string {
  return `composer-command-option-${index}`;
}

export interface ComposerCommandMenuProps {
  anchorRef: RefObject<HTMLElement | null>;
  groups: ComposerCommandGroup[];
  selectedIndex: number;
  query: string;
  loading?: boolean;
  error?: string;
  onHover: (index: number) => void;
  onSelect: (index: number) => void;
  onClose: () => void;
}

/**
 * Bottom-anchored slash palette. Focus stays in the textarea (combobox
 * pattern): rows are picked on mousedown and the active row is exposed via
 * `aria-activedescendant` from the shell.
 */
export function ComposerCommandMenu({
  anchorRef,
  groups,
  selectedIndex,
  query,
  loading,
  error,
  onHover,
  onSelect,
  onClose,
}: ComposerCommandMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const position = usePopoverPosition(anchorRef, "anchor", "left", 8);
  const items = flattenComposerCommands(groups);
  const hasQuery = query.trim().length > 0;
  const showLoading = Boolean(loading) && items.length === 0;
  const showEmpty = !showLoading && items.length === 0;

  useEffect(() => {
    const active = document.getElementById(composerCommandOptionId(selectedIndex));
    active?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex, groups]);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onClose();
    };
    document.addEventListener("pointerdown", closeOutside, true);
    return () => document.removeEventListener("pointerdown", closeOutside, true);
  }, [anchorRef, onClose]);

  let index = -1;

  return (
    <div
      ref={rootRef}
      id={COMPOSER_COMMAND_MENU_ID}
      className="composer-command-menu"
      style={position}
      role="listbox"
      aria-label="命令与技能"
    >
      <div className="composer-command-scroll">
        {groups.map((group) => (
          <section key={group.id} className="composer-command-group" aria-label={group.title}>
            <div className="composer-command-group-title" role="presentation">
              {group.title}
            </div>
            {group.items.map((item: ComposerCommandItem) => {
              index += 1;
              const optionIndex = index;
              const active = optionIndex === selectedIndex;
              return (
                <button
                  key={item.id}
                  id={composerCommandOptionId(optionIndex)}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={active ? "composer-command-item active" : "composer-command-item"}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    onSelect(optionIndex);
                  }}
                  onMouseMove={active ? undefined : () => onHover(optionIndex)}
                >
                  <span className="composer-command-name">{item.insert}</span>
                  {item.description ? (
                    <span className="composer-command-desc">{item.description}</span>
                  ) : null}
                </button>
              );
            })}
          </section>
        ))}
        {showLoading ? <div className="composer-command-empty">正在加载命令目录…</div> : null}
        {showEmpty ? (
          <div className="composer-command-empty" role="status">
            {error ? `命令目录不可用：${error}` : hasQuery ? "没有匹配的命令" : "暂无可用命令"}
          </div>
        ) : null}
      </div>
      {!hasQuery && items.length > 0 ? (
        <div className="composer-command-hint">
          <Icon name="info" size={14} />
          <span>输入内容以搜索命令、技能或子智能体</span>
          <span className="composer-command-hint-keys">↑↓ 选择 · Enter 填入 · Esc 关闭</span>
        </div>
      ) : null}
    </div>
  );
}
