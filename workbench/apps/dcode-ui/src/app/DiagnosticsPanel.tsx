import { useEffect, useState } from "react";
import { copyText } from "../lib/clipboard";
import { clearEvents, collectDiagnostics, readEvents } from "./diagnostics";
import { loadRuntimeInfo } from "./version";

export function DiagnosticsPanel() {
  const [count, setCount] = useState(0);
  const [notice, setNotice] = useState<string>();

  const refresh = () => setCount(readEvents().length);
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
    <div className="settings-section diagnostics-panel">
      <div className="settings-toolbar">
        <span className="settings-title">诊断</span>
        <span className="settings-summary">{count} 条连接/错误事件</span>
      </div>
      <div className="settings-note">
        诊断信息包含版本、浏览器、连接历史与最近错误；消息正文与 Key 不会写入。事件保存在本机
        localStorage。
      </div>
      <div className="diagnostics-actions">
        <button type="button" className="restore-button" onClick={() => void copy()}>
          复制诊断
        </button>
        <button type="button" className="restore-button" onClick={() => void download()}>
          下载 JSON
        </button>
        <button type="button" className="mcp-refresh" onClick={clear}>
          清空
        </button>
        {notice ? <span className="diagnostics-notice">{notice}</span> : null}
      </div>
    </div>
  );
}
