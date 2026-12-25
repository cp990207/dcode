#!/usr/bin/env bash
# 桌面端专项回归：staging、生命周期、启动时序、chat IPC/持久化、打包烟测、workspace 重启持久化、元数据隔离、portable。
# 用法：bash scripts/test-desktop.sh [--fast] [--skip-unit]
#   --fast        只跑 win-unpacked 快速回归（启动、chat、产物烟测/重启），不跑 portable/full
#   --skip-unit   跳过 node --test 契约单测段（计划器已由 pipeline-tests 统一执行一次时避免重复）；
#                 不带该参数时行为与原版完全一致（包含契约单测）。
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="$ROOT/workbench/.work/zcode/apps/dcode-desktop"
VERSION="$(cd "$ROOT" && node -p "require('./workbench/apps/dcode-ui/package.json').version")"
PORTABLE="$APP/release/dcode-${VERSION}-portable.exe"
FAST=0
SKIP_UNIT=0
while [ "$#" -gt 0 ]; do
  case "$1" in
    --fast) FAST=1; shift ;;
    --skip-unit) SKIP_UNIT=1; shift ;;
    -h|--help) sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "usage: bash scripts/test-desktop.sh [--fast] [--skip-unit]" >&2; exit 2 ;;
  esac
done

if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

if [ "$SKIP_UNIT" = "0" ]; then
  echo "== 1/7 桌面/验证契约单测与 staging server 隔离启动、产物发布契约"
  node --test \
    "$ROOT/scripts/test-publish-desktop-artifacts.test.mjs" \
    "$ROOT/scripts/test-desktop-build-contract.test.mjs" \
    "$ROOT/scripts/test-runtime-build-cache.test.mjs" \
    "$ROOT/scripts/test-verification-plan.test.mjs" \
    "$ROOT/scripts/test-desktop-test-env.test.mjs" \
    "$ROOT/scripts/test-dcode-runtime-env.test.mjs"
else
  echo "== 跳过契约单测（已由 pipeline-tests 覆盖）；保留 staging 资源校验"
fi
bash "$ROOT/scripts/test-desktop-resources.sh"

if [ "$FAST" = "1" ]; then
  echo "== fast 2/4 win-unpacked 启动时序与提示"
  node "$ROOT/scripts/test-desktop-startup.mjs"
  echo "== fast 3/4 chat IPC、冷启动与重启持久化"
  node "$ROOT/scripts/e2e-desktop-chat.mjs"
  echo "== fast 4/4 win-unpacked 烟测 + workspace 重启持久化"
  bash "$ROOT/scripts/test-desktop-package.sh"
  echo "desktop fast regression PASS"
  exit 0
fi

echo "== 2/8 生命周期（启动/健康/退出/无残留）"
bash "$ROOT/scripts/test-desktop-lifecycle.sh"

echo "== 3/8 win-unpacked 启动时序与提示"
node "$ROOT/scripts/test-desktop-startup.mjs"

echo "== 4/8 chat IPC、冷启动与重启持久化"
node "$ROOT/scripts/e2e-desktop-chat.mjs"

echo "== 5/8 win-unpacked 烟测 + workspace 重启持久化"
bash "$ROOT/scripts/test-desktop-package.sh"

echo "== 6/8 ZCode 元数据隔离"
node "$ROOT/scripts/test-desktop-metadata-isolation.mjs"

if [ -f "$PORTABLE" ]; then
  echo "== 7/8 portable 启动时序与解压提示（$(basename "$PORTABLE")）"
  DCODE_DESKTOP_EXE="$PORTABLE" node "$ROOT/scripts/test-desktop-startup.mjs"

  echo "== 8/8 portable 烟测 + workspace 重启持久化"
  DCODE_DESKTOP_EXE="$PORTABLE" bash "$ROOT/scripts/test-desktop-package.sh"
else
  echo "== 7/8 portable 不存在：$PORTABLE" >&2
  echo "请先运行 bash scripts/build-desktop.sh portable" >&2
  exit 1
fi

echo "desktop regression PASS"
