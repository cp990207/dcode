#!/usr/bin/env bash
# 构建 dcode 桌面端：UI → Server/官方 Agent 运行时 → 桌面主进程 → staging → Windows 产物 → 根目录 release。
# 用法：bash scripts/build-desktop.sh [zip|nsis|portable|dir ...]
# 环境变量：
#   ELECTRON_BUILDER_BINARIES_MIRROR  electron-builder 二进制镜像（GitHub 慢时用 npmmirror）
#   DCODE_NODE_EXE                    便携 Node 路径（默认 .tools/node-v24.23.0-win-x64/node.exe）
#   ZCODE_RUNTIME_HOST_PATH           zcode-runtime-host.exe（默认已安装 ZCode 路径）
#   DCODE_FORCE_RUNTIME_BUILD=1      忽略 Server/CLI 哈希缓存，强制全量重建
#   DCODE_SKIP_PUBLISH=1             只生成内部 release，不复制到根目录 release/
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

STARTED_AT=$SECONDS
stage() {
  printf '[+%ss] %s\n' "$((SECONDS - STARTED_AT))" "$1"
}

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

stage "== 1/6 构建 UI（同步源码、frozen install、version.json）"
bash "$ROOT/scripts/build-dcode-ui.sh"

if [ "${DCODE_FORCE_RUNTIME_BUILD:-0}" = "1" ]; then
  RUNTIME_CURRENT=0
elif node "$ROOT/scripts/runtime-build-cache.mjs" check; then
  RUNTIME_CURRENT=1
else
  RUNTIME_CURRENT=0
fi

if [ "$RUNTIME_CURRENT" = "1" ]; then
  stage "== 2/6 复用哈希匹配的 ZCode Server 与官方 Agent 运行时资产"
else
  stage "== 2/6 重建 ZCode Server 与官方 Agent 运行时资产"
  cd "$WC"
  # 先清理再构建，避免 tsup/tsc 的旧输出残留被误当成本轮产物。
  rm -rf "$WC/packages/server/dist" "$WC/apps/zcode-cli/packages/cli/dist"
  pnpm --filter @zcode/server build
  # 上游桌面打包入口同时构建 CLI、官方插件 runtime、bundled skills，并把它们
  # stage 到 bundled-agents/<platform>/glm；dcode 只复制 zcode.cjs 会丢掉能力资产。
  # Git Bash 的 MSYS tar 无法可靠处理 Node 传入的 D:/ 路径，优先用 Windows tar。
  PATH="/c/Windows/System32:$PATH" node packages/desktop/scripts/prepare-agent-node-bundle.mjs
  node "$ROOT/scripts/runtime-build-cache.mjs" stamp
fi

stage "== 3/6 构建桌面主进程"
cd "$WC"
pnpm --filter @dcode/desktop build

stage "== 4/6 staging 自包含资源与发行契约校验"
node "$ROOT/scripts/stage-desktop-resources.mjs"

stage "== 5/6 Windows 产物：${TARGETS[*]}"
pnpm --filter @dcode/desktop exec electron-builder \
  --win "${TARGETS[@]}" --x64 --config electron-builder.config.cjs --publish never

stage "== 6/6 校验产物"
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

if [ "${DCODE_SKIP_PUBLISH:-0}" = "1" ]; then
  stage "跳过根目录 release/ 发布（DCODE_SKIP_PUBLISH=1）"
else
  stage "== 发布到仓库根目录 release/"
  PUBLISH_ARGS=()
  for target in "${TARGETS[@]}"; do
    PUBLISH_ARGS+=(--target "$target")
  done
  node "$ROOT/scripts/publish-desktop-artifacts.mjs" --version "$VERSION" "${PUBLISH_ARGS[@]}"
fi
stage "desktop build done（总耗时 $((SECONDS - STARTED_AT))s）"
