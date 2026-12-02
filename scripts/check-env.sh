#!/usr/bin/env bash
# dcode 环境自检：只读，不修改系统。
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
missing=0
warn=0

line() { printf '%s\n' "------------------------------------------------------------"; }

check_cmd() {
  local name="$1" cmd="$2" hint="$3"
  if command -v "$cmd" >/dev/null 2>&1; then
    printf '[ok]   %-8s %s\n' "$name" "$("$cmd" --version 2>&1 | head -n1)"
  else
    printf '[fail] %-8s 未安装。%s\n' "$name" "$hint"
    missing=1
  fi
}

echo "dcode 环境自检"
line
check_cmd "git" "git" "安装 Git for Windows"
check_cmd "node" "node" "安装 Node.js（ZCode 要求 24.14.0）"
check_cmd "pnpm" "pnpm" "corepack enable && corepack prepare pnpm@10.33.2 --activate"
check_cmd "python" "python" "安装 Python 3.11+"

# 上游 ZCode 以 mise.toml 为准：Node 24.14.0 / pnpm 10.33.2
node_ver="$(node -p 'process.versions.node' 2>/dev/null || true)"
pnpm_ver="$(pnpm --version 2>/dev/null || true)"
[ "$node_ver" = "24.14.0" ] || { echo "[warn] node 当前 ${node_ver:-未知}，ZCode 要求 24.14.0（可用 mise/corepack 切换）"; warn=1; }
[ "$pnpm_ver" = "10.33.2" ] || { echo "[warn] pnpm 当前 ${pnpm_ver:-未知}，ZCode 要求 10.33.2（建议 corepack 锁定）"; warn=1; }

line
echo "Git 身份：$(git config --global user.name 2>/dev/null || echo '未配置') <$(git config --global user.email 2>/dev/null || echo '未配置')>"
if command -v df >/dev/null 2>&1; then
  echo "磁盘剩余：$(df -h "$ROOT" | awk 'NR==2 {print $4 "（挂载点 " $6 "）"}')"
fi

line
for repo in zcode dsh zcode-plugins cordis; do
  meta="$ROOT/references/$repo/.dcode-source.json"
  if [ -f "$meta" ]; then
    sha="$(sed -n 's/.*"commit":"\([^"]*\)".*/\1/p' "$meta" | cut -c1-12)"
    printf '[ok]   参考仓 %-14s %s (tarball)\n' "$repo" "$sha"
  elif [ -d "$ROOT/references/$repo/.git" ]; then
    sha="$(git -C "$ROOT/references/$repo" rev-parse --short=12 HEAD 2>/dev/null || echo '无提交/克隆中')"
    printf '[ok]   参考仓 %-14s %s (git)\n' "$repo" "$sha"
  else
    printf '[todo] 参考仓 %-14s 未拉取，运行 scripts/update-references.sh\n' "$repo"
  fi
done

line
if [ "$missing" -ne 0 ]; then
  echo "存在缺失的必需工具，请先安装。"
  exit 1
fi
if [ "$warn" -ne 0 ]; then
  echo "环境可用，但存在版本提示（见上）。"
else
  echo "环境检查通过。"
fi
