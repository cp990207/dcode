import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Row } from "../zcode/rows";
import { ReasoningMessage } from "./ReasoningMessage";

function row(extra: Record<string, unknown> = {}): Row {
  return { rowId: 1, kind: "reasoning", ...extra } as Row;
}

describe("ReasoningMessage", () => {
  it("opens an empty streaming row with an honest pending state", () => {
    const html = renderToStaticMarkup(
      <ReasoningMessage row={row({ state: "streaming", text: "" })} />,
    );

    expect(html).toContain('data-state="streaming"');
    expect(html).toContain('data-expanded="true"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("思考中…");
    expect(html).toContain("正在组织思路…");
    expect(html).toContain("reasoning-stream-caret");
    expect(html).toContain('data-text-length="0"');
    expect(html).toContain('data-open="true"');
    expect(html).toContain('role="region"');
    expect(html).toContain('tabindex="0"');
  });

  it("keeps settled reasoning collapsed with a stable preview", () => {
    const html = renderToStaticMarkup(
      <ReasoningMessage
        row={row({ state: "complete", text: "**First line**\n\nDetails" })}
      />,
    );

    expect(html).toContain('data-state="complete"');
    expect(html).toContain('data-expanded="false"');
    expect(html).toContain("First line");
    expect(html).toContain("思考完成");
    expect(html).not.toContain("animated-disclosure");
    expect(html).not.toContain("reasoning-body");
    expect(html).not.toContain("reasoning-stream-caret");
  });

  it("marks interrupted reasoning without inventing a failure reason", () => {
    const html = renderToStaticMarkup(
      <ReasoningMessage row={row({ state: "interrupted", text: "Partial thought" })} />,
    );

    expect(html).toContain('data-state="interrupted"');
    expect(html).toContain("已中断");
    expect(html).not.toContain("失败");
  });

  it("uses a supplied duration when available", () => {
    const html = renderToStaticMarkup(
      <ReasoningMessage
        row={row({ state: "complete", text: "Done", durationMs: 1_500 })}
      />,
    );

    expect(html).toContain("已思考 1.5s");
  });

  it("does not render an empty settled shell", () => {
    const html = renderToStaticMarkup(
      <ReasoningMessage row={row({ state: "complete", text: " \n\t" })} />,
    );

    expect(html).toBe("");
  });
});
