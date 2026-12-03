#!/usr/bin/env bash
# 查看 dcode 运行状态：运行清单 + 端口监听 + 健康检查。
# 用法：bash scripts/status-dcode.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN_FILE="${DCODE_RUN_FILE:-$ROOT/workbench/.work/run/dcode.json}"
RUN_HELPER="$ROOT/scripts/lib/run-manifest.mjs"
PORT_PID="$ROOT/scripts/lib/port-pid.mjs"

if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

if [ ! -f "$RUN_FILE" ]; then
  echo "dcode 未运行（无运行清单：$RUN_FILE）"
  exit 1
fi

manifest_json="$(node "$RUN_HELPER" read --file "$RUN_FILE")"
port="$(node -e 'const m=JSON.parse(process.argv[1]); process.stdout.write(String(m.port ?? 3030))' "$manifest_json")"
pid="$(node -e 'const m=JSON.parse(process.argv[1]); process.stdout.write(String(m.pid ?? 0))' "$manifest_json")"

echo "dcode 运行清单：$RUN_FILE"
node -e '
const m = JSON.parse(process.argv[1]);
console.log(`pid:        ${m.pid}`);
console.log(`port:       ${m.port}`);
console.log(`workspace:  ${m.workspace}`);
console.log(`data:       ${m.dataDir}`);
console.log(`started:    ${m.startedAt}`);
console.log(`ui:         ${m.ui ? `v${m.ui.version} @ ${String(m.ui.gitCommit).slice(0, 12)}` : "unknown"}`);
console.log(`core:       ${m.core ? `v${m.core.version} @ ${String(m.core.commit).slice(0, 12)}` : "unknown"}`);
console.log(`log:        ${m.logFile ?? "关闭"}`);
' "$manifest_json"

listen_pid="$(node "$PORT_PID" --port "$port" 2>/dev/null || true)"
if [ -z "$listen_pid" ]; then
  echo "端口 $port 未监听：进程可能已退出（陈旧运行清单）。"
  exit 1
fi
if [ -n "$pid" ] && [ "$listen_pid" != "$pid" ]; then
  echo "警告：监听 PID $listen_pid 与运行清单 PID $pid 不一致。"
fi

if bash "$ROOT/scripts/healthcheck.sh" --base "http://127.0.0.1:$port" --json > /tmp/dcode-status-health.$$ 2>&1; then
  node -e '
const fs = require("node:fs");
const report = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
console.log(`health:     PASS（${report.summary.ok} OK / ${report.summary.warn} WARN / ${report.summary.fail} FAIL）`);
for (const check of report.checks) {
  if (check.status !== "ok") console.log(`  [${check.status}] ${check.label}: ${check.detail}`);
}
' /tmp/dcode-status-health.$$
  rm -f /tmp/dcode-status-health.$$
  echo "dcode 运行中。"
  exit 0
else
  echo "health:     FAIL"
  sed -n '1,20p' /tmp/dcode-status-health.$$
  rm -f /tmp/dcode-status-health.$$
  exit 1
fi
