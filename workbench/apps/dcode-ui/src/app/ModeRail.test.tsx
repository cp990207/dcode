import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ModeRail } from "./ModeRail";

describe("ModeRail", () => {
  it("renders all three modes and marks only the active mode", () => {
    const html = renderToStaticMarkup(
      <ModeRail
        mode="code"
        running
        pending
        onChange={vi.fn()}
        onOpenPlugins={vi.fn()}
        onOpenSettings={vi.fn()}
      />,
    );

    expect(html).toContain("Code");
    expect(html).toContain("对话");
    expect(html).toContain("工作");
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("运行");
    expect(html).toContain("待确认");
    expect(html).toContain("插件");
    expect(html).toContain("设置");
  });

  it("does not invent a user identity", () => {
    const html = renderToStaticMarkup(
      <ModeRail
        mode="chat"
        onChange={vi.fn()}
        onOpenPlugins={vi.fn()}
        onOpenSettings={vi.fn()}
      />,
    );

    expect(html).toContain('data-user-avatar="fallback"');
    expect(html).toContain("本地用户");
    expect(html).not.toContain(">CP<");
    expect(html).not.toContain(">本<");
  });

  it("uses the first character of a real server username", () => {
    const html = renderToStaticMarkup(
      <ModeRail
        mode="code"
        userName="caope"
        activeView="settings"
        onChange={vi.fn()}
        onOpenPlugins={vi.fn()}
        onOpenSettings={vi.fn()}
      />,
    );

    expect(html).toContain('data-user-avatar="initial"');
    expect(html).toContain(">C<");
    expect(html).toContain('aria-label="本地用户 caope"');
    expect(html).toContain('class="mode-rail-footer-button active"');
    expect(html).toContain('width="19"');
  });
});
