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
    <div className="settings-pane">
      <div className="settings-section-head">
        <div>
          <h2>关于</h2>
          <p>运行版本、产品阶段与核心来源</p>
        </div>
      </div>
      {loading ? (
        <div className="settings-empty">正在读取版本信息…</div>
      ) : (
        <div className="settings-card about-card">
          <dl className="about-grid">
            {rows.map((row) => (
              <div className="about-row" key={row.label}>
                <dt>{row.label}</dt>
                <dd title={row.title}>{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
