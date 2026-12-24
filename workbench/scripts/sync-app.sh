#!/usr/bin/env bash
# 把 workbench/apps/dcode-ui 与 dcode-desktop 同步到 ZCode 工作副本，并注册到 pnpm workspace。
# 源目录是版本控制的事实源；工作副本可随时重建。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
UI_SRC="$ROOT/workbench/apps/dcode-ui"
UI_DEST="$ROOT/workbench/.work/zcode/apps/dcode-ui"
DESKTOP_SRC="$ROOT/workbench/apps/dcode-desktop"
DESKTOP_DEST="$ROOT/workbench/.work/zcode/apps/dcode-desktop"
WS="$ROOT/workbench/.work/zcode/pnpm-workspace.yaml"

[ -d "$ROOT/workbench/.work/zcode" ] || {
  echo "working copy missing: workbench/.work/zcode" >&2
  exit 1
}
[ -d "$UI_SRC" ] || {
  echo "app source missing: $UI_SRC" >&2
  exit 1
}

bash "$ROOT/workbench/scripts/apply-core-patches.sh"

rm -rf "$UI_DEST/src" "$UI_DEST/dist"
mkdir -p "$UI_DEST"
cp -r "$UI_SRC"/. "$UI_DEST"/

if [ -d "$DESKTOP_SRC" ]; then
  # Keep dist/stage/release/node_modules in the working copy: they are build outputs.
  rm -rf "$DESKTOP_DEST/src"
  mkdir -p "$DESKTOP_DEST"
  cp -r "$DESKTOP_SRC"/. "$DESKTOP_DEST"/
  if ! grep -qx "  - apps/dcode-desktop" "$WS"; then
    sed -i '/^packages:/a\  - apps/dcode-desktop' "$WS"
  fi
  echo "synced: $DESKTOP_SRC -> $DESKTOP_DEST"
fi

if ! grep -qx "  - apps/dcode-ui" "$WS"; then
  sed -i '/^packages:/a\  - apps/dcode-ui' "$WS"
fi

echo "synced: $UI_SRC -> $UI_DEST"
echo "提示：package.json 变更后需在工作副本执行 pnpm install"
