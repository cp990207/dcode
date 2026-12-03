#!/usr/bin/env bash
# 验证 win-unpacked 打包产物可以自包含启动并通过 UI 连接。
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi
cd "$ROOT"
exec node scripts/test-desktop-package.mjs
