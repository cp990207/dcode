#!/usr/bin/env bash
# Focused runtime regressions for the ADR-010 safe Bash concurrency patch.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WC="${DCODE_WC:-$ROOT/workbench/.work/zcode}"
while [ "$#" -gt 0 ]; do
  case "$1" in
    --work) WC="$2"; shift 2 ;;
    -h|--help) echo "用法：bash scripts/test-safe-tool-concurrency.sh [--work DIR]"; exit 0 ;;
    *) echo "未知参数：$1" >&2; exit 2 ;;
  esac
done

if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

cd "$WC"
# 正则须命中 ADR-010 全部新增并发调度用例，包含权限规则读取失败回退串行的 fail-closed 用例（EXP-0132）。
pnpm --filter @zcode/core exec vitest run tests/runtime-tool-loop.test.ts \
  -t 'schedules|read-only|fails|respects|concurrently|directory-changing|effective|auto-background|serial Bash'
pnpm --filter @zcode/core exec vitest run tests/bash-permission.test.ts -t display
pnpm --filter @zcode/core exec vitest run tests/hook-runner-lifecycle.test.ts
