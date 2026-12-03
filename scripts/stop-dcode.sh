#!/usr/bin/env bash
# 停止 dcode：优先按运行清单 PID，其次按端口监听 PID；等待端口释放。
# 用法：bash scripts/stop-dcode.sh [--port N] [--force]
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN_FILE="${DCODE_RUN_FILE:-$ROOT/workbench/.work/run/dcode.json}"
RUN_HELPER="$ROOT/scripts/lib/run-manifest.mjs"
PORT_PID="$ROOT/scripts/lib/port-pid.mjs"
PORT=3030
FORCE=0

while [ "$#" -gt 0 ]; do
  case "$1" in
    --port) PORT="$2"; shift 2 ;;
    --port=*) PORT="${1#*=}"; shift ;;
    --force) FORCE=1; shift ;;
    -h|--help)
      echo "用法：bash scripts/stop-dcode.sh [--port N] [--force]"
      exit 0
      ;;
    *) echo "未知参数：$1" >&2; exit 2 ;;
  esac
done

if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

manifest_pid=0
manifest_port=""
if [ -f "$RUN_FILE" ]; then
  manifest_pid="$(node -e 'const m=require("node:fs").readFileSync(process.argv[1],"utf8"); process.stdout.write(String(JSON.parse(m).pid ?? 0))' "$RUN_FILE" 2>/dev/null || echo 0)"
  manifest_port="$(node -e 'const m=require("node:fs").readFileSync(process.argv[1],"utf8"); process.stdout.write(String(JSON.parse(m).port ?? ""))' "$RUN_FILE" 2>/dev/null || echo "")"
  if [ -n "$manifest_port" ]; then PORT="$manifest_port"; fi
fi

listen_pid="$(node "$PORT_PID" --port "$PORT" 2>/dev/null || true)"
if [ -z "$listen_pid" ]; then
  if [ -f "$RUN_FILE" ]; then
    echo "端口 $PORT 未监听：清理陈旧运行清单。"
    node "$RUN_HELPER" clear --file "$RUN_FILE" --force >/dev/null 2>&1 || true
  fi
  echo "dcode 未运行（端口 $PORT 空闲）。"
  exit 0
fi

target="$listen_pid"
if [ "$manifest_pid" != "0" ] && [ -n "$manifest_pid" ] && [ "$listen_pid" != "$manifest_pid" ]; then
  if [ "$FORCE" -ne 1 ]; then
    echo "监听 PID $listen_pid 与运行清单 PID $manifest_pid 不一致；拒绝停止。" >&2
    echo "确认要停止端口 $PORT 的进程时使用 --force。" >&2
    exit 1
  fi
  echo "警告：--force 按端口 PID $listen_pid 停止（清单 PID $manifest_pid）。"
elif [ "$manifest_pid" = "0" ] && [ "$FORCE" -ne 1 ]; then
  echo "没有运行清单，但端口 $PORT 被 PID $listen_pid 占用；拒绝停止。" >&2
  echo "确认后使用 --force，或 --port 指定端口。" >&2
  exit 1
fi

echo "停止 dcode：PID $target（端口 $PORT）"
if command -v taskkill >/dev/null 2>&1; then
  taskkill //PID "$target" //T //F >/dev/null 2>&1 || true
else
  kill "$target" 2>/dev/null || true
fi

for _ in $(seq 1 20); do
  [ -z "$(node "$PORT_PID" --port "$PORT" 2>/dev/null || true)" ] && break
  sleep 0.5
done

if [ -n "$(node "$PORT_PID" --port "$PORT" 2>/dev/null || true)" ]; then
  echo "停止失败：端口 $PORT 仍在监听。" >&2
  exit 1
fi

node "$RUN_HELPER" clear --file "$RUN_FILE" --force >/dev/null 2>&1 || true
echo "dcode 已停止（端口 $PORT 已释放）。"
