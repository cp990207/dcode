import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DetailPanel } from "./DetailPanel";

describe("DetailPanel", () => {
  it("renders the existing conversation detail tabs", () => {
    const html = renderToStaticMarkup(
      <DetailPanel activeTab="trace" onTabChange={vi.fn()} onClose={vi.fn()}>
        <div>轨迹内容</div>
      </DetailPanel>,
    );

    expect(html).toContain("对话");
    expect(html).toContain("轨迹");
    expect(html).toContain("上下文");
    expect(html).toContain("能力");
    expect(html).toContain("轨迹内容");
    expect(html).toContain("关闭详情面板");
  });
});
