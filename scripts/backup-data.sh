#!/usr/bin/env bash
# 数据备份：bash scripts/backup-data.sh [--data DIR] [--out DIR] [--json] ...
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

exec node "$ROOT/scripts/backup-data.mjs" "$@"
