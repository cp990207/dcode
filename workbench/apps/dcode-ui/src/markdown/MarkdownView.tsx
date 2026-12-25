import { Fragment, useMemo, type ReactNode } from "react";
import { CodeBlock } from "./CodeBlock";
import { parseMarkdown, type Align, type Block, type Inline } from "./parse";

export interface MarkdownLinkNode {
  href: string;
  children: Inline[];
}

export interface MarkdownRenderers {
  /** Text nodes only: code and links never call this renderer. */
  renderText?: (text: string, key: string) => ReactNode;
  /** Receives the parsed link so chat can render model-written links inert. */
  renderLink?: (node: MarkdownLinkNode, key: string) => ReactNode;
}

function renderInline(
  nodes: Inline[],
  renderers?: MarkdownRenderers,
  keyPrefix = "",
): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}${node.type}-${index}`;
    switch (node.type) {
      case "text":
        return renderers?.renderText ? (
          <Fragment key={key}>{renderers.renderText(node.text, key)}</Fragment>
        ) : (
          node.text
        );
      case "break":
        return <br key={key} />;
      case "strong":
        return <strong key={key}>{renderInline(node.children, renderers, `${key}-`)}</strong>;
      case "em":
        return <em key={key}>{renderInline(node.children, renderers, `${key}-`)}</em>;
      case "del":
        return <del key={key}>{renderInline(node.children, renderers, `${key}-`)}</del>;
      case "code":
        return (
          <code key={key} className="inline-code">
            {node.text}
          </code>
        );
      case "link": {
        const linkNode: MarkdownLinkNode = { href: node.href, children: node.children };
        if (renderers?.renderLink) return renderers.renderLink(linkNode, key);
        return (
          <a key={key} href={node.href} target="_blank" rel="noreferrer noopener">
            {renderInline(node.children)}
          </a>
        );
      }
    }
  });
}

function alignStyle(align: Align): { textAlign?: "left" | "center" | "right" } {
  return align ? { textAlign: align } : {};
}

function renderBlock(
  block: Block,
  index: number,
  renderers?: MarkdownRenderers,
  keyPrefix = "",
): ReactNode {
  const key = `${keyPrefix}${block.type}-${index}`;
  switch (block.type) {
    case "heading": {
      const Tag = `h${Math.min(block.level, 6)}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
      return (
        <Tag key={key} className={`md-heading md-h${block.level}`}>
          {renderInline(block.children, renderers, `${key}-`)}
        </Tag>
      );
    }
    case "paragraph":
      return <p key={key}>{renderInline(block.children, renderers, `${key}-`)}</p>;
    case "code":
      return <CodeBlock key={key} block={block} />;
    case "list": {
      const items = block.items.map((item, itemIndex) => {
        const singleParagraph =
          item.blocks.length === 1 && item.blocks[0].type === "paragraph"
            ? item.blocks[0]
            : undefined;
        return (
          <li key={`${key}-item-${itemIndex}`}>
            {singleParagraph
              ? renderInline(singleParagraph.children, renderers, `${key}-item-${itemIndex}-`)
              : item.blocks.map((child, childIndex) =>
                  renderBlock(child, childIndex, renderers, `${key}-item-${itemIndex}-`),
                )}
          </li>
        );
      });
      return block.ordered ? (
        <ol key={key} start={block.start}>
          {items}
        </ol>
      ) : (
        <ul key={key}>{items}</ul>
      );
    }
    case "blockquote":
      return (
        <blockquote key={key}>
          {block.children.map((child, childIndex) =>
            renderBlock(child, childIndex, renderers, `${key}-`),
          )}
        </blockquote>
      );
    case "hr":
      return <hr key={key} />;
    case "table":
      return (
        <div key={key} className="md-table-wrap">
          <table>
            <thead>
              <tr>
                {block.header.map((cell, cellIndex) => (
                  <th
                    key={`${key}-th-${cellIndex}`}
                    style={alignStyle(block.align[cellIndex] ?? null)}
                  >
                    {renderInline(cell, renderers, `${key}-th-${cellIndex}-`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={`${key}-tr-${rowIndex}`}>
                  {row.map((cell, cellIndex) => (
                    <td
                      key={`${key}-td-${rowIndex}-${cellIndex}`}
                      style={alignStyle(block.align[cellIndex] ?? null)}
                    >
                      {renderInline(cell, renderers, `${key}-td-${rowIndex}-${cellIndex}-`)}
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

export function MarkdownView({
  source,
  renderers,
}: {
  source: string;
  renderers?: MarkdownRenderers;
}) {
  const blocks = useMemo(() => parseMarkdown(source), [source]);
  return (
    <div className="markdown">
      {blocks.map((block, index) => renderBlock(block, index, renderers))}
    </div>
  );
}
