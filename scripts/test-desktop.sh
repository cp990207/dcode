#!/usr/bin/env bash
# 桌面端专项回归：staging 隔离启动、生命周期、win-unpacked 烟测、便携版烟测（存在时）。
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="$ROOT/workbench/.work/zcode/apps/dcode-desktop"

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

if [ -f "$APP/release/dcode-0.9.0-portable.exe" ]; then
  echo "== 4/4 便携版烟测"
  DCODE_DESKTOP_EXE="$APP/release/dcode-0.9.0-portable.exe" bash "$ROOT/scripts/test-desktop-package.sh"
else
  echo "== 4/4 便携版不存在，跳过（先运行 bash scripts/build-desktop.sh）"
fi

echo "desktop regression PASS"
