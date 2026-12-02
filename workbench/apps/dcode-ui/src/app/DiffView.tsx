import { parseDiffLines, type FileDiffDisplay } from "./diff";

export function DiffView({ display }: { display: FileDiffDisplay }) {
  const lines = parseDiffLines(display);
  return (
    <div className="diff">
      <div className="diff-head">
        <span className="diff-path">{display.filePath}</span>
        <span className="diff-stat add">+{display.additions}</span>
        <span className="diff-stat del">-{display.deletions}</span>
        {display.truncated ? <span className="diff-truncated">已截断</span> : null}
      </div>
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
    </div>
  );
}
