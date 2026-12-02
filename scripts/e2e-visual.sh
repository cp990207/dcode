#!/usr/bin/env bash
# 视觉基线：隔离 dcode server + 静态夹具 + SHA-256 对比。
# 用法：bash scripts/e2e-visual.sh [--update]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

exec node "$ROOT/scripts/e2e-visual.mjs" "$@"
