#!/usr/bin/env bash
# 安装本地 Node（默认 24.23.0）并启用 corepack 的 pnpm shim。
# 不修改系统 PATH，不要求管理员权限。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="${NODE_VERSION:-24.23.0}"
DIST="node-v${VERSION}-win-x64"
TOOLS="$ROOT/.tools"
DEST="$TOOLS/$DIST"
ZIP="$TOOLS/$DIST.zip"

mkdir -p "$TOOLS"

if [ ! -x "$DEST/node.exe" ]; then
  echo "[download] $DIST"
  curl -fL --retry 3 --retry-delay 2 -o "$ZIP" \
    "https://nodejs.org/dist/v${VERSION}/${DIST}.zip"
  curl -fsSL --retry 3 -o "$TOOLS/SHASUMS256.txt" \
    "https://nodejs.org/dist/v${VERSION}/SHASUMS256.txt"
  if ! (cd "$TOOLS" && grep " ${DIST}.zip$" SHASUMS256.txt | sha256sum -c -); then
    echo "[error] 校验和验证失败：$ZIP" >&2
    exit 1
  fi
  if command -v unzip >/dev/null 2>&1; then
    (cd "$TOOLS" && unzip -q -o "$DIST.zip")
  else
    powershell.exe -NoProfile -Command \
      "Expand-Archive -LiteralPath '$(cygpath -w "$ZIP")' -DestinationPath '$(cygpath -w "$TOOLS")' -Force"
  fi
fi

echo -n "本地 Node: "
"$DEST/node.exe" -v

BIN="$TOOLS/bin"
mkdir -p "$BIN"
"$DEST/node.exe" "$DEST/node_modules/corepack/dist/corepack.js" \
  enable --install-directory "$(cygpath -w "$BIN")" pnpm

cat > "$TOOLS/activate.sh" <<EOF
# 由 scripts/setup-toolchain.sh 生成
export PATH="$DEST:$BIN:\$PATH"
export NODE_HOME="$DEST"
EOF

echo "corepack shim: $BIN"
echo "使用方法：source .tools/activate.sh && node -v && pnpm -v"
echo "（pnpm 版本由各仓库 package.json#packageManager 决定）"
