#!/usr/bin/env bash
# 验证 stage/server 可以脱离工作副本独立启动。
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi
cd "$ROOT"
exec node scripts/test-desktop-resources.mjs
