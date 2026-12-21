#!/usr/bin/env bash
# Phase 23 real Bash liveness: foreground streaming and timeout-to-background cancellation.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

cd "$ROOT"
exec node scripts/e2e-tool-liveness.mjs
