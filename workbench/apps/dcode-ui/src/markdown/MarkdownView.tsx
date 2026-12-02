import { useMemo, type ReactNode } from "react";
import { parseMarkdown, type Align, type Block, type Inline } from "./parse";

function renderInline(nodes: Inline[]): ReactNode[] {
  return nodes.map((node, index) => {
    switch (node.type) {
      case "text":
        return node.text;
      case "break":
        return <br key={`br-${index}`} />;
      case "strong":
        return <strong key={`strong-${index}`}>{renderInline(node.children)}</strong>;
      case "em":
        return <em key={`em-${index}`}>{renderInline(node.children)}</em>;
      case "del":
        return <del key={`del-${index}`}>{renderInline(node.children)}</del>;
      case "code":
        return (
          <code key={`code-${index}`} className="inline-code">
            {node.text}
          </code>
        );
      case "link":
        return (
          <a
            key={`link-${index}`}
            href={node.href}
            target="_blank"
            rel="noreferrer noopener"
          >
            {renderInline(node.children)}
          </a>
        );
    }
  });
}

function alignStyle(align: Align): { textAlign?: "left" | "center" | "right" } {
  return align ? { textAlign: align } : {};
}

function renderBlock(block: Block, index: number): ReactNode {
  switch (block.type) {
    case "heading": {
      const Tag = `h${Math.min(block.level, 6)}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
      return (
        <Tag key={`heading-${index}`} className={`md-heading md-h${block.level}`}>
          {renderInline(block.children)}
        </Tag>
      );
    }
    case "paragraph":
      return <p key={`p-${index}`}>{renderInline(block.children)}</p>;
    case "code":
      return (
        <pre key={`code-${index}`} className="md-code" data-lang={block.lang || undefined}>
          <code>{block.text}</code>
        </pre>
      );
    case "list": {
      const items = block.items.map((item, itemIndex) => {
        const singleParagraph =
          item.blocks.length === 1 && item.blocks[0].type === "paragraph"
            ? item.blocks[0]
            : undefined;
        return (
          <li key={`item-${itemIndex}`}>
            {singleParagraph
              ? renderInline(singleParagraph.children)
              : item.blocks.map((child, childIndex) => renderBlock(child, childIndex))}
          </li>
        );
      });
      return block.ordered ? (
        <ol key={`list-${index}`} start={block.start}>
          {items}
        </ol>
      ) : (
        <ul key={`list-${index}`}>{items}</ul>
      );
    }
    case "blockquote":
      return (
        <blockquote key={`quote-${index}`}>
          {block.children.map((child, childIndex) => renderBlock(child, childIndex))}
        </blockquote>
      );
    case "hr":
      return <hr key={`hr-${index}`} />;
    case "table":
      return (
        <div key={`table-${index}`} className="md-table-wrap">
          <table>
            <thead>
              <tr>
                {block.header.map((cell, cellIndex) => (
                  <th key={`th-${cellIndex}`} style={alignStyle(block.align[cellIndex] ?? null)}>
                    {renderInline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={`tr-${rowIndex}`}>
                  {row.map((cell, cellIndex) => (
                    <td key={`td-${cellIndex}`} style={alignStyle(block.align[cellIndex] ?? null)}>
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export function MarkdownView({ source }: { source: string }) {
  const blocks = useMemo(() => parseMarkdown(source), [source]);
  return <div className="markdown">{blocks.map((block, index) => renderBlock(block, index))}</div>;
}
