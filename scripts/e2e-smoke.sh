#!/usr/bin/env bash
# Phase 2 跨进程冒烟：mock LLM + 独立 dcode server + 本机 Edge/Chrome。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

cd "$ROOT"
exec node scripts/e2e-smoke.mjs
