import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BrandMark } from "./BrandMark";
import { Icon } from "./Icon";
import type { IconName } from "./Icon";

describe("BrandMark", () => {
  it("renders the accessible inline brand artwork", () => {
    const html = renderToStaticMarkup(<BrandMark />);

    expect(html).toMatch(/^<svg\b/);
    expect(html).toContain('viewBox="0 0 64 64"');
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="dcode"');
    expect(html).toContain('fill="currentColor"');
    expect(html).toContain('fill-rule="evenodd"');
    expect(html).toContain("M44 4H55V37A23 23 0 1 1 44 17.38Z");
    expect(html).toContain("M27 31L30 28L40 37L30 46L27 43L34 37Z");
    expect(html).not.toContain("<image");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("href=");
  });

  it("defaults to 32 pixels and accepts a responsive size override", () => {
    const defaultMarkup = renderToStaticMarkup(<BrandMark />);
    const largeMarkup = renderToStaticMarkup(<BrandMark size={88} />);

    expect(defaultMarkup).toContain('width="32"');
    expect(defaultMarkup).toContain('height="32"');
    expect(largeMarkup).toContain('width="88"');
    expect(largeMarkup).toContain('height="88"');
  });

  it("keeps the shared public SVG artwork in the brand color", () => {
    const svg = readFileSync(new URL("../../public/dcode-mark.svg", import.meta.url), "utf8");

    expect(svg).toContain('viewBox="0 0 64 64"');
    expect(svg).toContain('fill="#AD9BFF"');
    expect(svg).toContain("M44 4H55V37A23 23 0 1 1 44 17.38Z");
    expect(svg).toContain("M27 31L30 28L40 37L30 46L27 43L34 37Z");
  });
});

describe("Icon", () => {
  const cases: Array<[IconName, string]> = [
    ["chat", "M2.5 3.5h11v8h-6l-3.5 2.5v-2.5h-1.5z"],
    ["work", '<rect x="2" y="4.5" width="12" height="8" rx="1.5"'],
    ["branch", '<circle cx="4" cy="3.5" r="1.5"'],
    ["command", "M6 6H4.5a2.5 2.5 0 1 1 2.5-2.5V6Z"],
    ["panel-right", '<rect x="2.5" y="3" width="11" height="10" rx="1.5"'],
    ["window-minimize", "M3.5 11.5h9"],
    ["window-maximize", '<rect x="3" y="3" width="10" height="10" rx="1"'],
    ["window-close", "m4 4 8 8M12 4l-8 8"],
    ["code", "m5.5 4-4 4 4 4"],
    ["layers", "m8 2 6 3.5L8 9 2 5.5z"],
    ["review", '<circle cx="4" cy="3.5" r="1.5"'],
    ["bug", "M5 6h6v5a3 3 0 0 1-6 0z"],
    ["user", '<circle cx="8" cy="5" r="2.5"'],
  ];

  it.each(cases)("renders the %s linear icon in the shared style", (name, fragment) => {
    const html = renderToStaticMarkup(<Icon name={name} />);

    expect(html).toContain('viewBox="0 0 16 16"');
    expect(html).toContain('stroke="currentColor"');
    expect(html).toContain('stroke-width="1.75"');
    expect(html).toContain(fragment);
  });
});
