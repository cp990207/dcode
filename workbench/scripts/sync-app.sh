#!/usr/bin/env bash
# 把 workbench/apps/dcode-ui 与 dcode-desktop 同步到 ZCode 工作副本，注册 workspace、
# 应用核心补丁并对齐与参考版本匹配的 pnpm-lock.yaml。
# 源目录是版本控制的事实源；工作副本可随时重建。
# 用法：bash workbench/scripts/sync-app.sh [--work DIR]（默认 workbench/.work/zcode）
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

WC="$ROOT/workbench/.work/zcode"
while [ "$#" -gt 0 ]; do
  case "$1" in
    --work) WC="$2"; shift 2 ;;
    -h|--help) sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

UI_SRC="$ROOT/workbench/apps/dcode-ui"
UI_DEST="$WC/apps/dcode-ui"
DESKTOP_SRC="$ROOT/workbench/apps/dcode-desktop"
DESKTOP_DEST="$WC/apps/dcode-desktop"
WS="$WC/pnpm-workspace.yaml"

[ -d "$WC" ] || { echo "working copy missing: $WC" >&2; exit 1; }
[ -d "$UI_SRC" ] || { echo "app source missing: $UI_SRC" >&2; exit 1; }

bash "$ROOT/workbench/scripts/apply-core-patches.sh" --work "$WC"

# 用 tar 过滤生成物/依赖，避免把源目录可能的 node_modules/dist 带进工作副本。
copy_clean() { # src dest
  (cd "$1" && tar -cf - \
    --exclude=node_modules --exclude=dist --exclude=stage --exclude=release \
    --exclude=coverage --exclude=.turbo --exclude=.cache --exclude='*.tsbuildinfo' \
    .) | (mkdir -p "$2" && cd "$2" && tar -xf -)
}

rm -rf "$UI_DEST/src" "$UI_DEST/dist"
mkdir -p "$UI_DEST"
copy_clean "$UI_SRC" "$UI_DEST"

if [ -d "$DESKTOP_SRC" ]; then
  # Keep dist/stage/release/node_modules in the working copy: they are build outputs.
  rm -rf "$DESKTOP_DEST/src"
  mkdir -p "$DESKTOP_DEST"
  copy_clean "$DESKTOP_SRC" "$DESKTOP_DEST"
  if ! grep -qx "  - apps/dcode-desktop" "$WS"; then
    sed -i '/^packages:/a\  - apps/dcode-desktop' "$WS"
  fi
  echo "synced: $DESKTOP_SRC -> $DESKTOP_DEST"
fi

if ! grep -qx "  - apps/dcode-ui" "$WS"; then
  sed -i '/^packages:/a\  - apps/dcode-ui' "$WS"
fi

# 锁文件与参考版本绑定：同版本且清单未变时离线复用 workbench/lockfile；跨版本时以新参考锁为底重算。
LOCK_ARGS=(prepare --work "$WC")
if [ "${DCODE_OFFLINE:-0}" = "1" ]; then
  LOCK_ARGS+=(--offline)
fi
node "$ROOT/scripts/core-lockfile.mjs" "${LOCK_ARGS[@]}"

echo "synced: $UI_SRC -> $UI_DEST"
