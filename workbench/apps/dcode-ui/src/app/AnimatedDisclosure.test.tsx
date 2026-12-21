import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AnimatedDisclosure } from "./AnimatedDisclosure";

describe("AnimatedDisclosure", () => {
  it("keeps closed content out of the initial DOM", () => {
    const html = renderToStaticMarkup(
      <AnimatedDisclosure open={false}>
        <div className="tool-body">hidden details</div>
      </AnimatedDisclosure>,
    );

    expect(html).toBe("");
  });

  it("renders open content with an accessible expanded state", () => {
    const html = renderToStaticMarkup(
      <AnimatedDisclosure open>
        <div className="tool-body">visible details</div>
      </AnimatedDisclosure>,
    );

    expect(html).toContain('class="animated-disclosure"');
    expect(html).toContain('data-open="true"');
    expect(html).toContain("visible details");
    expect(html).not.toContain("aria-hidden");
    expect(html).not.toContain("inert");
  });
});
