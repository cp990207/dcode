import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  insightDeltaSteps,
  type InsightDeltaStep,
  type InsightRequest,
} from "../zcode/sessionInsights";
import { ContextDeltaChart } from "./ContextDeltaChart";

function request(index: number, input = 1_000 + index * 10): InsightRequest {
  return {
    id: `request-${index}`,
    messageId: `message-${index}`,
    partId: `part-${index}`,
    at: 1_700_000_000_000 + index * 1_000,
    turn: 1,
    step: index + 1,
    input,
    output: 100,
    reasoning: 20,
    cacheRead: 200,
    cacheWrite: 50,
    total: input + 100,
    summary: `请求 ${index}`,
  };
}

describe("ContextDeltaChart", () => {
  it("renders twenty lanes and accessible request columns", () => {
    const steps = insightDeltaSteps(Array.from({ length: 21 }, (_, index) => request(index)));
    const html = renderToStaticMarkup(<ContextDeltaChart steps={steps} onOpenStep={() => undefined} />);

    expect(html.match(/data-delta-lane=/g)).toHaveLength(20);
    expect(html.match(/insights-delta-column/g)).toHaveLength(20);
    expect(html).toContain("最近 20 次模型请求的上下文增量");
    expect(html).toContain('aria-label="第 1 轮第 2 步，净增量 +10 tokens，打开时间线"');
    expect(html).toContain('data-delta-part="input"');
    expect(html).toContain("var(--chart-token-input)");
    expect(html).toContain("height:100%");
  });

  it("draws a red line for a net reduction without positive buckets", () => {
    const steps = insightDeltaSteps([request(0, 300), request(1, 200)]);
    const html = renderToStaticMarkup(<ContextDeltaChart steps={steps} />);

    expect(html).toContain('data-delta-net="-50"');
    expect(html).toContain('data-delta-down=""');
    expect(html).not.toContain('data-delta-part="input"');
  });

  it("keeps positive stacks and the net-loss line together for mixed deltas", () => {
    const step: InsightDeltaStep = {
      request: request(1),
      parts: [
        { key: "input", value: 20 },
        { key: "cacheRead", value: -50 },
      ],
      gross: 20,
      net: -30,
    };
    const html = renderToStaticMarkup(<ContextDeltaChart steps={[step]} />);

    expect(html).toContain('data-delta-part="input"');
    expect(html).toContain('data-delta-down=""');
    expect(html).toContain("净增量 -30 tokens");
  });

  it("renders an explicit empty state", () => {
    const html = renderToStaticMarkup(<ContextDeltaChart steps={[]} />);
    expect(html).toContain("暂无增量数据");
    expect(html).not.toContain("insights-delta-column");
  });

  it("renders twenty deterministic skeleton columns while loading", () => {
    const html = renderToStaticMarkup(<ContextDeltaChart steps={[]} loading />);
    expect(html.match(/data-delta-skeleton=/g)).toHaveLength(20);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("正在加载上下文增量");
  });
});
