#!/usr/bin/env bash
# Phase 11 Provider E2E: empty-Provider first launch, custom Provider, model
# thinking, connectivity test and editing against an isolated server.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

cd "$ROOT"
exec node scripts/e2e-provider.mjs
