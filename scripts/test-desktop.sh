#!/usr/bin/env bash
# 桌面端专项回归：staging 隔离启动、生命周期、win-unpacked 烟测、便携版烟测（存在时）。
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="$ROOT/workbench/.work/zcode/apps/dcode-desktop"
VERSION="$(cd "$ROOT" && node -p "require('./workbench/apps/dcode-ui/package.json').version")"
PORTABLE="$APP/release/dcode-${VERSION}-portable.exe"

if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

echo "== 1/4 staging server 隔离启动"
bash "$ROOT/scripts/test-desktop-resources.sh"

echo "== 2/4 生命周期（启动/健康/退出/无残留）"
bash "$ROOT/scripts/test-desktop-lifecycle.sh"

echo "== 3/4 win-unpacked 烟测"
bash "$ROOT/scripts/test-desktop-package.sh"

if [ -f "$PORTABLE" ]; then
  echo "== 4/4 便携版烟测（$(basename "$PORTABLE")）"
  DCODE_DESKTOP_EXE="$PORTABLE" bash "$ROOT/scripts/test-desktop-package.sh"
else
  echo "== 4/4 便携版不存在：$PORTABLE" >&2
  echo "请先运行 bash scripts/build-desktop.sh portable" >&2
  exit 1
fi

echo "desktop regression PASS"
