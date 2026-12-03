#!/usr/bin/env bash
# 验证桌面壳启动 server、正常退出并释放端口。
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi
cd "$ROOT"
exec node scripts/test-desktop-lifecycle.mjs
