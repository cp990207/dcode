#!/usr/bin/env bash
# 把 workbench/apps/dcode-ui 同步到 ZCode 工作副本，并注册到 pnpm workspace。
# 源目录是版本控制的事实源；工作副本可随时重建。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SRC="$ROOT/workbench/apps/dcode-ui"
DEST="$ROOT/workbench/.work/zcode/apps/dcode-ui"
WS="$ROOT/workbench/.work/zcode/pnpm-workspace.yaml"

[ -d "$ROOT/workbench/.work/zcode" ] || {
  echo "working copy missing: workbench/.work/zcode" >&2
  exit 1
}
[ -d "$SRC" ] || {
  echo "app source missing: $SRC" >&2
  exit 1
}

rm -rf "$DEST/src" "$DEST/dist"
mkdir -p "$DEST"
cp -r "$SRC"/. "$DEST"/

if ! grep -qx "  - apps/dcode-ui" "$WS"; then
  sed -i '/^packages:/a\  - apps/dcode-ui' "$WS"
fi

echo "synced: $SRC -> $DEST"
echo "提示：package.json 变更后需在工作副本执行 pnpm install"
