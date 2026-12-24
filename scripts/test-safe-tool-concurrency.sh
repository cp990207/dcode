#!/usr/bin/env bash
# Focused runtime regressions for the ADR-010 safe Bash concurrency patch.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WC="$ROOT/workbench/.work/zcode"

if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

cd "$WC"
pnpm --filter @zcode/core exec vitest run tests/runtime-tool-loop.test.ts \
  -t 'schedules|read-only|fails|respects|concurrently|directory-changing|effective|auto-background'
pnpm --filter @zcode/core exec vitest run tests/bash-permission.test.ts -t display
pnpm --filter @zcode/core exec vitest run tests/hook-runner-lifecycle.test.ts
