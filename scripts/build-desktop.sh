#!/usr/bin/env bash
# 构建 dcode 桌面端：UI → Server/CLI → 桌面主进程 → 自包含 staging → Windows 产物。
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

# 发行构建不能继承 E2E coverage 模式，否则 CLI 会退回“不压缩 + 带 map”。
unset ZCODE_E2E_COVERAGE

TARGETS=("$@")
if [ "${#TARGETS[@]}" -eq 0 ]; then
  TARGETS=(zip nsis portable)
fi
for target in "${TARGETS[@]}"; do
  case "$target" in
    zip|nsis|portable|dir) ;;
    *) echo "unknown desktop target: $target" >&2; exit 2 ;;
  esac
done

echo "== 1/6 构建 UI（同步源码、frozen install、version.json）"
bash "$ROOT/scripts/build-dcode-ui.sh"

echo "== 2/6 重建 ZCode Server 与 desktop-agent CLI"
cd "$WC"
# 先清理再构建，避免 tsup/tsc 的旧输出残留被误当成本轮产物。
rm -rf "$WC/packages/server/dist" "$WC/apps/zcode-cli/packages/cli/dist"
pnpm --filter @zcode/server build
pnpm --filter '@zcode/cli^...' -r --workspace-concurrency=1 build
NODE_ENV=production ZCODE_E2E_COVERAGE=0 pnpm --filter @zcode/cli build:desktop-agent

echo "== 3/6 构建桌面主进程"
pnpm --filter @dcode/desktop build

echo "== 4/6 staging 自包含资源与发行契约校验"
node "$ROOT/scripts/stage-desktop-resources.mjs"

echo "== 5/6 Windows 产物：${TARGETS[*]}"
pnpm --filter @dcode/desktop exec electron-builder \
  --win "${TARGETS[@]}" --x64 --config electron-builder.config.cjs --publish never

echo "== 6/6 校验产物"
VERSION="$(node -p "require('./apps/dcode-ui/package.json').version")"
ARTIFACTS=()
for target in "${TARGETS[@]}"; do
  case "$target" in
    dir) ARTIFACTS+=("$APP/release/win-unpacked/dcode.exe") ;;
    zip) ARTIFACTS+=("$APP/release/dcode-${VERSION}-win-x64.zip") ;;
    nsis) ARTIFACTS+=("$APP/release/dcode-${VERSION}-win-x64.exe") ;;
    portable) ARTIFACTS+=("$APP/release/dcode-${VERSION}-portable.exe") ;;
  esac
done
for artifact in "${ARTIFACTS[@]}"; do
  [ -f "$artifact" ] || { echo "missing desktop artifact: $artifact" >&2; exit 1; }
done
ls -lh "${ARTIFACTS[@]}"
echo "desktop build done"
