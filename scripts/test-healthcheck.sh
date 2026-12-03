#!/usr/bin/env bash
# healthcheck 自测：未运行时 FAIL；隔离 Server 启动后 PASS；停止后再次 FAIL。
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${HEALTHCHECK_TEST_PORT:-18032}"
BASE="http://127.0.0.1:$PORT"
TMP="$ROOT/workbench/.work/healthcheck-test-$$"
DATA="$TMP/data"
WORKSPACE="$TMP/workspace"
LOG="$TMP/server.log"
server_pid=""

find_port_pid() {
  if command -v netstat >/dev/null 2>&1; then
    netstat -ano 2>/dev/null |
      grep -E "[:.]${PORT}[[:space:]]" |
      grep -i "LISTENING" |
      awk '{print $NF}' |
      head -1
  fi
}

stop_server() {
  local pid
  pid="$(find_port_pid)"
  if [ -z "$pid" ] && [ -n "$server_pid" ]; then
    pid="$server_pid"
  fi
  if [ -n "$pid" ]; then
    if command -v taskkill >/dev/null 2>&1; then
      taskkill //PID "$pid" //T //F >/dev/null 2>&1 || true
    else
      kill "$pid" 2>/dev/null || true
    fi
  fi
  # 等端口释放；不 wait 后台作业，避免 Windows/MSYS 下卡住。
  for _ in $(seq 1 20); do
    [ -z "$(find_port_pid)" ] && break
    sleep 0.5
  done
  server_pid=""
}

cleanup() {
  stop_server
  rm -rf "$TMP"
}
trap cleanup EXIT

mkdir -p "$DATA" "$WORKSPACE"

expect_fail() {
  local label="$1"
  if bash "$ROOT/scripts/healthcheck.sh" --base "$BASE" --timeout 1200 > "$TMP/fail.txt" 2>&1; then
    echo "FAIL: $label（预期失败但通过）" >&2
    cat "$TMP/fail.txt" >&2
    exit 1
  fi
  if ! grep -q "FAIL" "$TMP/fail.txt"; then
    echo "FAIL: $label（输出缺少 FAIL）" >&2
    cat "$TMP/fail.txt" >&2
    exit 1
  fi
  echo "PASS: $label"
}

echo "== 未启动时 =="
expect_fail "未运行时健康检查失败"

echo "== 启动隔离 Server =="
PORT="$PORT" ZCODE_DATA_BASE_DIR="$DATA" ZCODE_SERVER_WORKSPACE="$WORKSPACE" \
  bash "$ROOT/scripts/start-dcode.sh" > "$LOG" 2>&1 &
server_pid=$!

ok=0
for _ in $(seq 1 40); do
  if bash "$ROOT/scripts/healthcheck.sh" --base "$BASE" --json > "$TMP/positive.json" 2>"$TMP/positive.err"; then
    ok=1
    break
  fi
  sleep 1
done
if [ "$ok" -ne 1 ]; then
  echo "FAIL: Server 启动后健康检查未通过" >&2
  tail -30 "$LOG" >&2
  cat "$TMP/positive.err" >&2
  exit 1
fi

node -e '
  const fs = require("node:fs");
  const report = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  if (!report.passed) throw new Error(`健康检查未通过：${JSON.stringify(report.summary)}`);
  if (!report.server?.version) throw new Error("缺少 server.version");
  if (!report.ui?.version) throw new Error("缺少 ui.version");
  if ((report.summary.fail ?? 0) !== 0) throw new Error("存在 FAIL 项");
' "$TMP/positive.json"
mkdir -p "$ROOT/artifacts/phase4"
cp "$TMP/positive.json" "$ROOT/artifacts/phase4/p4-1-2-healthcheck.json"
echo "PASS: 启动后健康检查通过（JSON 可解析）"

workspace_path="$(node -e '
  const fs = require("node:fs");
  const report = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  process.stdout.write(report.server?.workspaces?.[0]?.path ?? "");
' "$TMP/positive.json")"
if [ -n "$workspace_path" ]; then
  if bash "$ROOT/scripts/healthcheck.sh" --base "$BASE" --workspace "$workspace_path" > "$TMP/ws.txt" 2>&1; then
    echo "PASS: 目标 workspace 匹配（$workspace_path）"
  else
    echo "FAIL: 目标 workspace 未匹配" >&2
    cat "$TMP/ws.txt" >&2
    exit 1
  fi
else
  echo "WARN: server-info 未返回 workspace 路径，跳过匹配断言"
fi

stop_server
sleep 1
echo "== 停止后 =="
expect_fail "停止后健康检查失败"

echo "healthcheck 自测全部通过。"
