#!/usr/bin/env bash
# 环境体检：bash scripts/doctor.sh [--json] [--deep]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

exec node "$ROOT/scripts/doctor.mjs" "$@"
