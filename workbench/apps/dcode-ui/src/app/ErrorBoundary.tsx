import { Component, useState, type ErrorInfo, type ReactNode } from "react";
import { copyText } from "../lib/clipboard";
import { buildCrashReport, readEvents, recordEvent } from "./diagnostics";

interface ErrorBoundaryState {
  error?: Error;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = {};

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    recordEvent({
      kind: "error",
      message: `前端崩溃：${error.message}`,
      detail: info.componentStack ?? "",
    });
  }

  render() {
    if (this.state.error) {
      return <CrashFallback error={this.state.error} />;
    }
    return this.props.children;
  }
}

function CrashFallback({ error }: { error: Error }) {
  const [notice, setNotice] = useState<string>();

  const copy = async () => {
    const copied = await copyText(buildCrashReport(error, readEvents()));
    setNotice(copied ? "诊断信息已复制" : "复制失败");
  };

  return (
    <main className="crash-boundary" role="alert">
      <div className="crash-card">
        <h1>dcode 遇到了一个前端错误</h1>
        <p className="crash-hint">
          会话数据仍保存在本机。先复制诊断信息，再重新加载；如果重复出现，请把诊断内容带到
          `progress/dogfooding.md` 的问题记录里。
        </p>
        <pre className="crash-message">{error.message || "未知错误"}</pre>
        <div className="crash-actions">
          <button type="button" className="restore-button" onClick={() => void copy()}>
            复制诊断
          </button>
          <button type="button" className="mcp-refresh" onClick={() => window.location.reload()}>
            重新加载
          </button>
          {notice ? <span className="crash-notice">{notice}</span> : null}
        </div>
      </div>
    </main>
  );
}
