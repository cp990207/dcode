#!/usr/bin/env bash
# 构建 dcode 桌面端：UI → 桌面主进程 → 自包含 staging → Windows 产物。
# 用法：bash scripts/build-desktop.sh [zip|nsis|portable|dir ...]
# 环境变量：
#   ELECTRON_BUILDER_BINARIES_MIRROR  electron-builder 二进制镜像（GitHub 慢时用 npmmirror）
#   DCODE_NODE_EXE                    便携 Node 路径（默认 .tools/node-v24.23.0-win-x64/node.exe）
#   ZCODE_RUNTIME_HOST_PATH           zcode-runtime-host.exe（默认已安装 ZCode 路径）
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WC="$ROOT/workbench/.work/zcode"
APP="$WC/apps/dcode-desktop"

if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

TARGETS=("$@")
if [ "${#TARGETS[@]}" -eq 0 ]; then
  TARGETS=(zip nsis portable)
fi

echo "== 1/5 构建 UI（含同步源码与 version.json）"
bash "$ROOT/scripts/build-dcode-ui.sh"

echo "== 2/5 安装/构建桌面主进程"
cd "$WC"
if [ ! -d "$APP/node_modules" ]; then
  pnpm install
fi
pnpm --filter @dcode/desktop build

echo "== 3/5 staging 自包含资源"
node "$ROOT/scripts/stage-desktop-resources.mjs"

echo "== 4/5 Windows 产物：${TARGETS[*]}"
pnpm --filter @dcode/desktop exec electron-builder \
  --win "${TARGETS[@]}" --x64 --config electron-builder.config.cjs

echo "== 5/5 产物"
ls -lh "$APP/release"/*.exe "$APP/release"/*.zip "$APP/release/manifest.json" 2>/dev/null || true
echo "desktop build done"
