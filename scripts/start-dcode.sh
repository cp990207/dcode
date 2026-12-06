#!/usr/bin/env bash
# 启动 dcode：ZCode Server 直接托管构建后的 dcode UI。
# 用法：bash scripts/start-dcode.sh [workspace-path] [--port 3030] [--no-log]
#
# 特性：
# - 启动前检查端口（空闲 / 已是 dcode / 被其他服务占用）；
# - 写 workbench/.work/run/dcode.json 运行清单；
# - 默认把 stdout/stderr 落盘到 workbench/.work/logs/dcode.log，并按 10MB × 3 轮转；
# - Ctrl+C / 退出时清理运行清单。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WC="$ROOT/workbench/.work/zcode"
DIST="$WC/apps/dcode-ui/dist"
WORKSPACE="${ZCODE_SERVER_WORKSPACE:-$ROOT/workbench/.work/workspace}"
DATA_DIR="${DCODE_DATA_DIR:-$ROOT/workbench/.work/zcode-data}"
RUN_FILE="${DCODE_RUN_FILE:-$ROOT/workbench/.work/run/dcode.json}"
LOG_DIR="${DCODE_LOG_DIR:-$ROOT/workbench/.work/logs}"
LOG_FILE="$LOG_DIR/dcode.log"
PORT="${PORT:-3030}"
NO_LOG=0
RUN_HELPER="$ROOT/scripts/lib/run-manifest.mjs"
PORT_CHECK="$ROOT/scripts/lib/port-check.mjs"
PORT_PID="$ROOT/scripts/lib/port-pid.mjs"
RUNTIME_HOST="${ZCODE_RUNTIME_HOST_PATH:-D:/Program Files/ZCode/resources/tools/runtime-host/zcode-runtime-host.exe}"

usage() {
  sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --port) PORT="$2"; shift 2 ;;
    --port=*) PORT="${1#*=}"; shift ;;
    --no-log) NO_LOG=1; shift ;;
    --workspace) WORKSPACE="$2"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    -*) echo "未知参数：$1" >&2; usage >&2; exit 2 ;;
    *) WORKSPACE="$1"; shift ;;
  esac
done

case "$PORT" in
  ''|*[!0-9]*) echo "PORT 必须是数字：$PORT" >&2; exit 2 ;;
esac
case "$WORKSPACE" in
  /*|[A-Za-z]:*) ;;
  *) WORKSPACE="$ROOT/$WORKSPACE" ;;
esac
case "$DATA_DIR" in
  /*|[A-Za-z]:*) ;;
  *) DATA_DIR="$ROOT/$DATA_DIR" ;;
esac

if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

if [ ! -d "$WC" ]; then
  echo "工作副本不存在：$WC" >&2
  echo "请先按 docs/runbook.md 初始化。" >&2
  exit 1
fi
if [ ! -f "$DIST/index.html" ]; then
  echo "dcode UI 未构建，运行：bash scripts/build-dcode-ui.sh" >&2
  exit 1
fi
if [ ! -f "$WC/packages/server/dist/entry-http.js" ]; then
  echo "ZCode Server 未构建，正在构建…"
  (cd "$WC/packages/server" && pnpm exec tsup)
fi
if [ ! -f "$RUNTIME_HOST" ]; then
  echo "Runtime host 不存在：$RUNTIME_HOST" >&2
  echo "设置 ZCODE_RUNTIME_HOST_PATH 指向已安装 ZCode 的 zcode-runtime-host.exe。" >&2
  exit 1
fi

mkdir -p "$WORKSPACE" "$DATA_DIR"
mkdir -p "$(dirname "$RUN_FILE")"

# 端口检查：0 空闲；2 已是 dcode；3 被其他服务占用。
port_status=0
port_output="$(node "$PORT_CHECK" --port "$PORT" 2>&1)" || port_status=$?
case "$port_status" in
  0) ;;
  2)
    echo "dcode 已在运行：$port_output"
    echo "状态：bash scripts/status-dcode.sh"
    exit 0
    ;;
  *)
    echo "端口 $PORT 不可用：$port_output" >&2
    echo "换一个端口：PORT=3031 bash scripts/start-dcode.sh，或先停止占用进程。" >&2
    exit 1
    ;;
esac

rotate_log() {
  [ "$NO_LOG" -eq 1 ] && return 0
  mkdir -p "$LOG_DIR"
  [ -f "$LOG_FILE" ] || return 0
  local size
  size="$(wc -c < "$LOG_FILE" | tr -d ' ')"
  if [ "${size:-0}" -gt 10485760 ]; then
    rm -f "$LOG_FILE.3"
    [ -f "$LOG_FILE.2" ] && mv -f "$LOG_FILE.2" "$LOG_FILE.3"
    [ -f "$LOG_FILE.1" ] && mv -f "$LOG_FILE.1" "$LOG_FILE.2"
    mv -f "$LOG_FILE" "$LOG_FILE.1"
    echo "日志已轮转：$LOG_FILE.1（原文件 $size bytes）"
  fi
}

rotate_log

# Keep ZCode metadata (sessions, usage, MCP, skills, plugins, logs) under dcode's
# own data root. The helper also preserves safe Git/SSH tool links without
# linking the real .zcode directory.
eval "$(node "$ROOT/scripts/dcode-runtime-env.mjs" --data-dir "$DATA_DIR" --keep-home --shell)"
export ZCODE_SERVER_WORKSPACE="$WORKSPACE"
export ZCODE_WEB_STATIC_ROOT="$DIST"
export PORT
export ZCODE_RUNTIME_HOST_PATH="$RUNTIME_HOST"

echo "dcode: http://127.0.0.1:$PORT"
echo "workspace: $WORKSPACE"
echo "data: $DATA_DIR"
if [ "$NO_LOG" -eq 1 ]; then
  echo "log: 关闭（--no-log）"
else
  echo "log: $LOG_FILE"
fi
echo "run: $RUN_FILE"

cd "$WC"
if [ "$NO_LOG" -eq 1 ]; then
  node "packages/server/dist/entry-http.js" &
else
  mkdir -p "$LOG_DIR"
  {
    echo "=== dcode start $(date -Iseconds 2>/dev/null || date) ==="
    echo "port=$PORT workspace=$WORKSPACE data=$DATA_DIR"
  } >> "$LOG_FILE"
  node "packages/server/dist/entry-http.js" > >(tee -a "$LOG_FILE") 2>&1 &
fi
job_pid=$!

# Git Bash 的 $! 是 MSYS PID，不等于 netstat/taskkill 的 Windows PID。
# 以端口实际监听 PID 为准写入运行清单，供 status/stop 使用。
windows_pid=""
for _ in $(seq 1 40); do
  windows_pid="$(node "$PORT_PID" --port "$PORT" 2>/dev/null || true)"
  [ -n "$windows_pid" ] && break
  if ! kill -0 "$job_pid" 2>/dev/null; then break; fi
  sleep 0.25
done
if [ -z "$windows_pid" ]; then
  echo "警告：未能确认端口 $PORT 的监听 PID；服务可能启动失败。" >&2
fi

node "$RUN_HELPER" write \
  --file "$RUN_FILE" \
  --pid "${windows_pid:-0}" \
  --job-pid "$job_pid" \
  --port "$PORT" \
  --workspace "$WORKSPACE" \
  --data "$DATA_DIR" \
  --log "$([ "$NO_LOG" -eq 1 ] && echo "" || echo "$LOG_FILE")" \
  --work "$WC" \
  --ui-dist "$DIST" \
  --started-at "$(date -Iseconds 2>/dev/null || date)" >/dev/null

kill_tree() {
  local pid="$1"
  [ -n "$pid" ] || return 0
  if command -v taskkill >/dev/null 2>&1; then
    taskkill //PID "$pid" //T //F >/dev/null 2>&1 || true
  else
    kill "$pid" 2>/dev/null || true
  fi
}

cleanup() {
  local target="${windows_pid:-}"
  if [ -z "$target" ]; then
    target="$(node "$PORT_PID" --port "$PORT" 2>/dev/null || true)"
  fi
  if [ -n "$target" ]; then
    kill_tree "$target"
  elif [ -n "${job_pid:-}" ]; then
    kill "$job_pid" 2>/dev/null || true
  fi
  if [ -n "${windows_pid:-}" ]; then
    # 只清理自己的运行清单，避免旧启动脚本误删新实例的清单。
    node "$RUN_HELPER" clear --file "$RUN_FILE" --pid "$windows_pid" >/dev/null 2>&1 || true
  fi
  job_pid=""
}
trap cleanup EXIT
trap 'cleanup; exit 130' INT
trap 'cleanup; exit 143' TERM

status=0
if [ -z "$windows_pid" ]; then
  status=1
else
  # Git Bash 的 wait 对 Windows 子进程可能立即返回；以端口监听作为存活依据。
  while :; do
    current_pid="$(node "$PORT_PID" --port "$PORT" 2>/dev/null || true)"
    [ -z "$current_pid" ] && break
    sleep 1
  done
  wait "$job_pid" 2>/dev/null || true
fi
cleanup
trap - EXIT INT TERM
echo "dcode 已退出（code=$status）"
exit "$status"
