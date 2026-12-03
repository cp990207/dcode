import { formatPercent, formatTokens } from "../lib/format";
import { Icon } from "../components/Icon";
import type { ContextInfo } from "../zcode/context";

export function ContextPanel({ info, onClose }: { info: ContextInfo; onClose: () => void }) {
  const cacheTokens =
    (info.cache?.inputTokens ?? 0) +
    (info.cache?.cacheReadTokens ?? 0) +
    (info.cache?.cacheWriteTokens ?? 0);
  const empty =
    info.max === 0 &&
    info.used === 0 &&
    cacheTokens === 0 &&
    info.breakdown.length === 0 &&
    info.cumulative.inputTokens === 0 &&
    info.cumulative.outputTokens === 0;

  return (
    <section className="context-panel" aria-label="上下文用量">
      <div className="context-head">
        <span className="context-title">上下文用量</span>
        <span className="context-ratio">
          {formatTokens(info.used)} / {info.max > 0 ? formatTokens(info.max) : "—"}
        </span>
        <button
          type="button"
          className="context-close"
          aria-label="关闭上下文面板"
          onClick={onClose}
        >
          <Icon name="close" size={14} />
        </button>
      </div>

      {empty ? (
        <div className="panel-empty">暂无上下文数据。发送一条消息后显示用量与组成。</div>
      ) : (
        <>
          <div className="context-bar">
            <span className="context-fill" style={{ width: `${Math.min(100, info.percent)}%` }} />
            {info.thresholdPercent !== undefined ? (
              <span
                className="context-threshold-line"
                style={{ left: `${info.thresholdPercent}%` }}
                title="自动压缩阈值"
              />
            ) : null}
          </div>
          <div className="context-scale">
            <span>已用 {info.max > 0 ? formatPercent(info.used, info.max) : "—"}</span>
            {info.threshold !== undefined ? (
              <span>自动压缩阈值 {formatTokens(info.threshold)}</span>
            ) : (
              <span>核心未返回自动压缩阈值</span>
            )}
          </div>

          {info.level !== "ok" ? (
            <div className={`context-alert ${info.level}`}>
              {info.level === "critical"
                ? "已达到自动压缩阈值，下一轮可能先压缩上下文。"
                : "接近自动压缩阈值（85% 预警线）。"}
            </div>
          ) : null}

          {info.cache && cacheTokens > 0 ? (
            <div className="context-section">
              <div className="context-section-title">缓存</div>
              <div className="context-grid">
                <span>命中率</span>
                <span>
                  {info.cache.hitRate !== undefined
                    ? `${Math.round(info.cache.hitRate * 100)}%`
                    : "—"}
                </span>
                <span>输入 / 缓存读 / 缓存写</span>
                <span>
                  {formatTokens(info.cache.inputTokens)} /{" "}
                  {formatTokens(info.cache.cacheReadTokens)} /{" "}
                  {formatTokens(info.cache.cacheWriteTokens)}
                </span>
              </div>
            </div>
          ) : null}

          <div className="context-section">
            <div className="context-section-title">上下文组成</div>
            {info.breakdown.length === 0 ? (
              <div className="context-empty">核心未返回上下文组成明细。</div>
            ) : (
              <ul className="context-breakdown">
                {info.breakdown.map((item) => (
                  <li key={item.source} className="context-breakdown-item">
                    <span className="context-source">{item.label}</span>
                    <span className="context-bar-mini">
                      <span style={{ width: `${Math.max(2, item.share * 100)}%` }} />
                    </span>
                    <span className="context-chars">
                      {formatTokens(item.chars)} 字符 · {Math.round(item.share * 100)}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="context-section">
            <div className="context-section-title">累计用量</div>
            <div className="context-grid">
              <span>输入</span>
              <span>{formatTokens(info.cumulative.inputTokens)}</span>
              <span>输出</span>
              <span>{formatTokens(info.cumulative.outputTokens)}</span>
              <span>缓存读 / 写</span>
              <span>
                {formatTokens(info.cumulative.cacheReadTokens)} /{" "}
                {formatTokens(info.cumulative.cacheWriteTokens)}
              </span>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
