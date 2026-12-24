#!/usr/bin/env bash
# Phase 5 UX E2E: workspace tree, active archive/restore, context menu, settings and narrow drawer.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

cd "$ROOT"
exec node scripts/e2e-ux.mjs "$@"
