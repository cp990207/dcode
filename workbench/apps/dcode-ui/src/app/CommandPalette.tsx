import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { filterCommands, type CommandItem } from "./commands";

export function CommandPalette({
  commands,
  onRun,
  onClose,
}: {
  commands: CommandItem[];
  onRun: (id: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const filtered = useMemo(() => filterCommands(commands, query), [commands, query]);

  useEffect(() => {
    setIndex(0);
  }, [query]);

  useEffect(() => {
    if (index >= filtered.length) setIndex(Math.max(0, filtered.length - 1));
  }, [filtered.length, index]);

  const run = (command: CommandItem | undefined) => {
    if (command && command.available !== false) onRun(command.id);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setIndex((value) => Math.min(Math.max(0, filtered.length - 1), value + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setIndex((value) => Math.max(0, value - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      run(filtered[index]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section
        className="command-palette"
        role="dialog"
        aria-modal="true"
        aria-label="命令面板"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <input
          className="palette-input"
          autoFocus
          value={query}
          placeholder="搜索命令、会话或操作…"
          aria-label="搜索命令"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <ul className="palette-list" role="listbox" aria-label="命令列表">
          {filtered.map((command, itemIndex) => (
            <li key={command.id} role="option" aria-selected={itemIndex === index}>
              <button
                type="button"
                className={itemIndex === index ? "palette-item active" : "palette-item"}
                onMouseEnter={() => setIndex(itemIndex)}
                onClick={() => run(command)}
                disabled={command.available === false}
              >
                <span className="palette-label">{command.label}</span>
                <span className="palette-group-badge">{command.group}</span>
                {command.unavailableReason ? (
                  <span className="palette-unavailable-reason">{command.unavailableReason}</span>
                ) : null}
                {command.hint ? <kbd>{command.hint}</kbd> : null}
              </button>
            </li>
          ))}
          {filtered.length === 0 ? <li className="palette-empty">没有匹配的命令</li> : null}
        </ul>
        <div className="palette-hint">↑↓ 选择 · Enter 执行 · Esc 关闭</div>
      </section>
    </div>
  );
}
