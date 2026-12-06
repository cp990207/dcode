import { useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import { copyText } from "../lib/clipboard";
import { clearEvents, collectDiagnostics, readEvents, type DiagnosticEvent } from "./diagnostics";
import { loadRuntimeInfo } from "./version";

function eventTime(event: DiagnosticEvent): string {
  const date = new Date(event.at);
  if (Number.isNaN(date.getTime())) return event.at;
  return date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function DiagnosticsPanel() {
  const [events, setEvents] = useState<DiagnosticEvent[]>(() => readEvents());
  const [notice, setNotice] = useState<string>();

  const refresh = () => setEvents(readEvents());
  useEffect(refresh, []);

  const exportReport = async () => {
    const info = await loadRuntimeInfo();
    return JSON.stringify(
      collectDiagnostics({
        build: info.build,
        server: info.server,
        events: readEvents(),
        location: window.location.href,
        userAgent: navigator.userAgent,
      }),
      null,
      2,
    );
  };

  const copy = async () => {
    try {
      const copied = await copyText(await exportReport());
      setNotice(copied ? "诊断信息已复制" : "复制失败");
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const download = async () => {
    try {
      const text = await exportReport();
      const blob = new Blob([text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `dcode-diagnostics-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setNotice("诊断文件已下载");
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const clear = () => {
    clearEvents();
    refresh();
    setNotice("已清空本机诊断事件");
  };

  return (
    <div className="settings-pane">
      <div className="settings-section-head">
        <div>
          <h2>诊断</h2>
          <p>{events.length} 条连接/错误事件 · 只保存在本机</p>
        </div>
      </div>
      <div className="settings-card">
        <p className="settings-hint">
          诊断信息包含版本、浏览器、连接历史与最近错误；消息正文与 Key 不会写入。事件保存在本机
          稳定存储（桌面端为 dcode 用户目录）。
        </p>
        <div className="diagnostics-actions">
          <button type="button" className="button" onClick={() => void copy()}>
            <Icon name="copy" size={14} /> 复制诊断
          </button>
          <button type="button" className="button" onClick={() => void download()}>
            <Icon name="download" size={14} /> 下载 JSON
          </button>
          <button
            type="button"
            className="button danger"
            onClick={clear}
            disabled={events.length === 0}
          >
            <Icon name="trash" size={14} /> 清空
          </button>
          {notice ? <span className="diagnostics-notice">{notice}</span> : null}
        </div>
        {events.length === 0 ? (
          <div className="settings-empty">还没有诊断事件。</div>
        ) : (
          <ul className="diagnostics-events">
            {events.slice(0, 12).map((event, index) => (
              <li key={`${event.at}-${index}`}>
                <span className="diagnostics-time">{eventTime(event)}</span>
                <span className={`diagnostics-kind ${event.kind}`}>{event.kind}</span>
                <span className="diagnostics-message">{event.message}</span>
                {event.detail ? <span className="diagnostics-detail">{event.detail}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
