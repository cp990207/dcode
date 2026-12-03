#!/usr/bin/env bash
# 运行健康检查：bash scripts/healthcheck.sh [--base URL] [--json]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

exec node "$ROOT/scripts/healthcheck.mjs" "$@"
