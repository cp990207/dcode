#!/usr/bin/env bash
# 数据恢复：bash scripts/restore-data.sh <archive> [--data DIR] [--yes] ...
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

exec node "$ROOT/scripts/restore-data.mjs" "$@"
