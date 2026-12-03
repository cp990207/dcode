#!/usr/bin/env bash
# 启动/状态/停止自测：
# - 运行清单、PID 匹配、status、stop、重复 stop；
# - 同端口重复启动（幂等提示）；
# - 端口被其他服务占用时拒绝启动；
# - 日志落盘、10MB 轮转、--no-log。
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${STARTUP_TEST_PORT:-18036}"
TMP="$ROOT/workbench/.work/startup-test-$$"
RUN_FILE="$TMP/run/dcode.json"
LOG_DIR="$TMP/logs"
DATA_DIR="$TMP/data"
WORKSPACE="$TMP/workspace"
LAUNCHER=""
DUMMY_PID=""

export DCODE_RUN_FILE="$RUN_FILE"
export DCODE_LOG_DIR="$LOG_DIR"
export PORT
export ZCODE_DATA_BASE_DIR="$DATA_DIR"
export ZCODE_SERVER_WORKSPACE="$WORKSPACE"

mkdir -p "$TMP" "$DATA_DIR" "$WORKSPACE" "$LOG_DIR" "$TMP/run"

port_pid() {
  node "$ROOT/scripts/lib/port-pid.mjs" --port "$PORT" 2>/dev/null || true
}

kill_tree() {
  local pid="$1"
  [ -n "$pid" ] || return 0
  if command -v taskkill >/dev/null 2>&1; then
    taskkill //PID "$pid" //T //F >/dev/null 2>&1 || true
  else
    kill "$pid" 2>/dev/null || true
  fi
}

stop_server() {
  if [ -f "$RUN_FILE" ] || [ -n "$(port_pid)" ]; then
    bash "$ROOT/scripts/stop-dcode.sh" --port "$PORT" > "$TMP/stop.log" 2>&1 || true
  fi
  local pid
  pid="$(port_pid)"
  [ -n "$pid" ] && kill_tree "$pid"
  if [ -n "$LAUNCHER" ]; then
    kill_tree "$LAUNCHER" 2>/dev/null || true
  fi
  for _ in $(seq 1 30); do
    [ -z "$(port_pid)" ] && break
    sleep 0.5
  done
  LAUNCHER=""
}

cleanup() {
  stop_server
  if [ -n "$DUMMY_PID" ]; then
    kill_tree "$DUMMY_PID"
  fi
  rm -rf "$TMP"
}
trap cleanup EXIT

wait_for_manifest() {
  for _ in $(seq 1 60); do
    [ -f "$RUN_FILE" ] && return 0
    sleep 0.5
  done
  return 1
}

start_server() {
  local label="$1"
  shift
  bash "$ROOT/scripts/start-dcode.sh" "$@" > "$TMP/start-$label.log" 2>&1 &
  LAUNCHER=$!
  if ! wait_for_manifest; then
    echo "FAIL: $label 启动后未生成运行清单" >&2
    tail -30 "$TMP/start-$label.log" >&2
    return 1
  fi
  local manifest_pid listener_pid
  manifest_pid="$(node -e 'const fs=require("node:fs");process.stdout.write(String(JSON.parse(fs.readFileSync(process.argv[1],"utf8")).pid))' "$RUN_FILE")"
  for _ in $(seq 1 40); do
    listener_pid="$(port_pid)"
    [ -n "$listener_pid" ] && break
    sleep 0.5
  done
  if [ -z "$listener_pid" ]; then
    echo "FAIL: $label 端口 $PORT 未监听" >&2
    return 1
  fi
  if [ "$manifest_pid" != "$listener_pid" ]; then
    echo "FAIL: $label 清单 PID $manifest_pid 与监听 PID $listener_pid 不一致" >&2
    return 1
  fi
  echo "PASS: $label 启动（pid $manifest_pid，运行清单存在）"
}

echo "== 1. 启动 / status / 重复启动 / stop =="
start_server "no-log" --no-log || exit 1
if ! bash "$ROOT/scripts/status-dcode.sh" > "$TMP/status.txt" 2>&1; then
  echo "FAIL: status 在运行中应通过" >&2
  cat "$TMP/status.txt" >&2
  exit 1
fi
grep -q "dcode 运行中" "$TMP/status.txt" || { echo "FAIL: status 输出缺少“运行中”" >&2; exit 1; }
echo "PASS: status 运行中通过"

bash "$ROOT/scripts/start-dcode.sh" --no-log > "$TMP/duplicate.log" 2>&1
duplicate_code=$?
if [ "$duplicate_code" -ne 0 ] || ! grep -q "已在运行" "$TMP/duplicate.log"; then
  echo "FAIL: 同端口重复启动应幂等提示（exit=$duplicate_code）" >&2
  cat "$TMP/duplicate.log" >&2
  exit 1
fi
echo "PASS: 同端口重复启动幂等"

bash "$ROOT/scripts/stop-dcode.sh" --port "$PORT" > "$TMP/stop1.log" 2>&1
for _ in $(seq 1 40); do
  [ -z "$(port_pid)" ] && break
  sleep 0.5
done
[ -z "$(port_pid)" ] || { echo "FAIL: stop 后端口仍被监听" >&2; exit 1; }
echo "PASS: stop 释放端口"
LAUNCHER=""

if bash "$ROOT/scripts/status-dcode.sh" > "$TMP/status-stopped.txt" 2>&1; then
  echo "FAIL: 停止后 status 应失败" >&2
  exit 1
fi
echo "PASS: 停止后 status 返回非 0"

bash "$ROOT/scripts/stop-dcode.sh" --port "$PORT" > "$TMP/stop2.log" 2>&1
[ $? -eq 0 ] || { echo "FAIL: 重复 stop 应安全返回 0" >&2; exit 1; }
echo "PASS: 重复 stop 安全"

echo "== 2. 日志落盘 =="
rm -f "$LOG_DIR/dcode.log"
start_server "log" || exit 1
for _ in $(seq 1 40); do
  [ -f "$LOG_DIR/dcode.log" ] && break
  sleep 0.5
done
if [ ! -f "$LOG_DIR/dcode.log" ]; then
  echo "FAIL: 未生成日志文件" >&2
  exit 1
fi
grep -q "dcode start" "$LOG_DIR/dcode.log" || { echo "FAIL: 日志缺少启动头" >&2; exit 1; }
grep -q "zcode-server:http" "$LOG_DIR/dcode.log" || { echo "FAIL: 日志缺少 server 输出" >&2; exit 1; }
echo "PASS: 服务端输出已落盘"
stop_server
sleep 1

echo "== 3. 日志轮转 =="
mkdir -p "$LOG_DIR"
head -c 11000000 /dev/zero | tr '\0' 'x' > "$LOG_DIR/dcode.log"
start_server "rotate" || exit 1
for _ in $(seq 1 40); do
  [ -f "$LOG_DIR/dcode.log.1" ] && break
  sleep 0.5
done
if [ ! -f "$LOG_DIR/dcode.log.1" ]; then
  echo "FAIL: 超过 10MB 未轮转出 dcode.log.1" >&2
  ls -la "$LOG_DIR" >&2
  exit 1
fi
grep -q "dcode start" "$LOG_DIR/dcode.log" || { echo "FAIL: 轮转后新日志缺少启动头" >&2; exit 1; }
echo "PASS: 10MB 日志轮转"
stop_server
sleep 1

echo "== 4. --no-log =="
rm -rf "$LOG_DIR"
start_server "no-log-2" --no-log || exit 1
if [ -f "$LOG_DIR/dcode.log" ]; then
  echo "FAIL: --no-log 仍生成了日志文件" >&2
  exit 1
fi
echo "PASS: --no-log 不落盘"
stop_server
sleep 1

echo "== 5. 端口被其他服务占用 =="
node -e "require('node:http').createServer((req,res)=>res.end('dummy')).listen($PORT,'127.0.0.1')" > "$TMP/dummy.log" 2>&1 &
DUMMY_PID=$!
for _ in $(seq 1 20); do
  [ -n "$(port_pid)" ] && break
  sleep 0.25
done
if bash "$ROOT/scripts/start-dcode.sh" --no-log > "$TMP/conflict.log" 2>&1; then
  echo "FAIL: 端口被占用时启动应失败" >&2
  cat "$TMP/conflict.log" >&2
  exit 1
fi
grep -q "不可用" "$TMP/conflict.log" || { echo "FAIL: 冲突输出缺少“不可用”" >&2; cat "$TMP/conflict.log" >&2; exit 1; }
echo "PASS: 端口冲突拒绝启动"

echo "启动/状态/停止自测全部通过。"
