#!/usr/bin/env bash
# 构建 dcode UI：同步源码到 ZCode 工作副本并执行 Vite build。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WC="$ROOT/workbench/.work/zcode"

if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

bash "$ROOT/workbench/scripts/sync-app.sh"

cd "$WC"
if [ ! -d "$WC/apps/dcode-ui/node_modules/@zcode" ]; then
  echo "[install] dcode-ui workspace deps"
  pnpm install
fi

pnpm --filter @dcode/ui build
echo "UI built: $WC/apps/dcode-ui/dist"
