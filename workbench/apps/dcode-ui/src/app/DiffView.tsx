import { useState } from "react";
import { buildSideBySide, parseDiffLines, type FileDiffDisplay } from "./diff";

type DiffMode = "unified" | "split";

export function DiffView({
  display,
  initialMode = "unified",
}: {
  display: FileDiffDisplay;
  initialMode?: DiffMode;
}) {
  const [mode, setMode] = useState<DiffMode>(initialMode);
  const lines = parseDiffLines(display);
  const splitRows = mode === "split" ? buildSideBySide(lines) : [];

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
          {lines.map((line, index) => (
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
    </div>
  );
}
