import { useEffect, useState } from "react";
import { buildInfoRows, loadRuntimeInfo, type RuntimeInfo } from "./version";

export function AboutPanel() {
  const [info, setInfo] = useState<RuntimeInfo>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void loadRuntimeInfo().then((value) => {
      if (cancelled) return;
      setInfo(value);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = buildInfoRows(info);
  return (
    <div className="settings-section about-panel">
      <div className="settings-toolbar">
        <span className="settings-title">关于</span>
        <span className="settings-summary">运行版本与核心来源</span>
      </div>
      {loading ? (
        <div className="mcp-empty">正在读取版本信息…</div>
      ) : (
        <dl className="about-grid">
          {rows.map((row) => (
            <div className="about-row" key={row.label}>
              <dt>{row.label}</dt>
              <dd title={row.title}>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
