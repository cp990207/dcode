#!/usr/bin/env bash
# 韧性 E2E：错误边界 + 断线重连 + 会话恢复。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

exec node "$ROOT/scripts/e2e-resilience.mjs" "$@"
