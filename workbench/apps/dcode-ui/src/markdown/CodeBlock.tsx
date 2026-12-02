import { useMemo, useState } from "react";
import { CopyButton } from "../components/CopyButton";
import { codeBlockMeta } from "./codeMeta";
import { highlightCode } from "./highlight";
import type { Block } from "./parse";

export function CodeBlock({ block }: { block: Extract<Block, { type: "code" }> }) {
  const meta = codeBlockMeta(block.text, block.lang);
  const [expanded, setExpanded] = useState(false);

  const collapsible = block.closed && meta.long;
  const collapsed = collapsible && !expanded;
  const code = collapsed ? meta.preview : block.text;
  const tokens = useMemo(() => highlightCode(code, meta.language), [code, meta.language]);

  const summary =
    meta.lines > 1
      ? `${meta.lines} 行，当前显示 ${meta.lines - meta.hiddenLines} 行`
      : `${meta.chars} 字符`;

  return (
    <div className={`md-code${collapsed ? " is-collapsed" : ""}`}>
      <div className="md-code-banner">
        <span className="md-code-lang">{meta.language}</span>
        <span className="md-code-lines">{meta.lines} 行</span>
        {!block.closed ? <span className="md-code-streaming">生成中…</span> : null}
        <span className="md-code-spacer" />
        <CopyButton className="md-code-copy" text={block.text} disabled={!block.closed} />
      </div>
      <pre className="md-code-body">
        <code>
          {tokens.map((token, index) =>
            token.kind === "plain" ? (
              token.text
            ) : (
              <span key={`${token.kind}-${index}`} className={`tok-${token.kind}`}>
                {token.text}
              </span>
            ),
          )}
        </code>
      </pre>
      {collapsible ? (
        <button
          type="button"
          className="md-code-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "收起代码" : `展开全部（${summary}）`}
        </button>
      ) : null}
    </div>
  );
}
