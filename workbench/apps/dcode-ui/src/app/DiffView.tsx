import { useState } from "react";
import { buildSideBySide, diffGuard, parseDiffLines, type FileDiffDisplay } from "./diff";

type DiffMode = "unified" | "split";

export function DiffView({
  display,
  initialMode = "unified",
}: {
  display: FileDiffDisplay;
  initialMode?: DiffMode;
}) {
  const [mode, setMode] = useState<DiffMode>(initialMode);
  const [expanded, setExpanded] = useState(false);
  const lines = parseDiffLines(display);
  const guard = diffGuard(lines);
  const visibleLines = guard.truncated && !expanded ? lines.slice(0, guard.visibleLimit) : lines;
  const splitRows = mode === "split" ? buildSideBySide(visibleLines) : [];

  return (
    <div className="diff">
      <div className="diff-head">
        <span className="diff-path" title={display.filePath}>
          {display.filePath}
        </span>
        <span className="diff-stat add">+{display.additions}</span>
        <span className="diff-stat del">-{display.deletions}</span>
        <span className="diff-spacer" />
        {display.truncated ? <span className="diff-truncated">已截断</span> : null}
        <div className="diff-mode" role="group" aria-label="Diff 视图">
          <button
            type="button"
            className={mode === "unified" ? "active" : undefined}
            aria-pressed={mode === "unified"}
            onClick={() => setMode("unified")}
          >
            统一
          </button>
          <button
            type="button"
            className={mode === "split" ? "active" : undefined}
            aria-pressed={mode === "split"}
            onClick={() => setMode("split")}
          >
            并排
          </button>
        </div>
      </div>

      {mode === "unified" ? (
        <pre className="diff-body">
          {visibleLines.map((line, index) => (
            <div key={`${line.type}-${index}`} className={`diff-line ${line.type}`}>
              <span className="diff-sign">
                {line.type === "add" ? "+" : line.type === "del" ? "-" : " "}
              </span>
              <span className="diff-text">{line.text}</span>
            </div>
          ))}
        </pre>
      ) : (
        <div className="diff-split-body">
          <div className="diff-split">
            {splitRows.map((row, index) => {
              if (row.type === "hunk") {
                return (
                  <div key={`hunk-${index}`} className="diff-split-hunk">
                    {row.text}
                  </div>
                );
              }
              if (row.type === "context") {
                return (
                  <div key={`context-${index}`} className="diff-split-row">
                    <div className="diff-cell context">
                      <span className="diff-sign"> </span>
                      <span className="diff-text">{row.text}</span>
                    </div>
                    <div className="diff-cell context">
                      <span className="diff-sign"> </span>
                      <span className="diff-text">{row.text}</span>
                    </div>
                  </div>
                );
              }
              return (
                <div key={`change-${index}`} className="diff-split-row">
                  <div className={`diff-cell ${row.left !== undefined ? "del" : "empty"}`}>
                    <span className="diff-sign">{row.left !== undefined ? "-" : " "}</span>
                    <span className="diff-text">{row.left ?? ""}</span>
                  </div>
                  <div className={`diff-cell ${row.right !== undefined ? "add" : "empty"}`}>
                    <span className="diff-sign">{row.right !== undefined ? "+" : " "}</span>
                    <span className="diff-text">{row.right ?? ""}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {guard.truncated ? (
        <div className="diff-guard">
          <span className="diff-guard-reason">
            {guard.reason === "lines"
              ? `大 diff（${guard.totalLines} 行）`
              : `大 diff（${Math.round(guard.totalChars / 1024)}KB）`}
            {expanded ? " · 已展开全部" : ` · 已显示前 ${guard.visibleLimit} 行`}
          </span>
          <span className="diff-spacer" />
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded
              ? "收起大 diff"
              : guard.hiddenLines > 0
                ? `展开全部（剩余 ${guard.hiddenLines} 行）`
                : "展开全部"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
