#!/usr/bin/env bash
# Phase 26.2 UI refinement: computed styles, interaction states, sidebar resize,
# six desktop viewports and 100/125/150% device-scale-factor screenshots.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

cd "$ROOT"
export DCODE_E2E_UX_ARTIFACT_DIR="${DCODE_E2E_UX_ARTIFACT_DIR:-$ROOT/artifacts/phase26-ui-refinement/compact-density}"
exec node scripts/e2e-ux.mjs --scenario refinement "$@"
