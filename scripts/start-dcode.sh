#!/usr/bin/env bash
# 启动 dcode：ZCode Server 直接托管构建后的 dcode UI。
# 用法：bash scripts/start-dcode.sh [workspace-path]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WC="$ROOT/workbench/.work/zcode"
DIST="$WC/apps/dcode-ui/dist"
WORKSPACE="${1:-${ZCODE_SERVER_WORKSPACE:-$ROOT/workbench/.work/workspace}}"
DATA_DIR="${ZCODE_DATA_BASE_DIR:-$ROOT/workbench/.work/zcode-data}"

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

export ZCODE_SERVER_WORKSPACE="$WORKSPACE"
export ZCODE_DATA_BASE_DIR="$DATA_DIR"
export ZCODE_WEB_STATIC_ROOT="$DIST"
export PORT="${PORT:-3030}"
export ZCODE_RUNTIME_HOST_PATH="${ZCODE_RUNTIME_HOST_PATH:-D:/Program Files/ZCode/resources/tools/runtime-host/zcode-runtime-host.exe}"

mkdir -p "$WORKSPACE" "$DATA_DIR"
echo "dcode: http://127.0.0.1:$PORT"
echo "workspace: $WORKSPACE"
echo "data: $DATA_DIR"
cd "$WC"
exec node "packages/server/dist/entry-http.js"
