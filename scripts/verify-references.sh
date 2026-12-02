#!/usr/bin/env bash
# 校验参考源码是否被修改。
# - tarball 快照：首次运行生成 .dcode-manifest.sha256 基线，之后逐文件校验。
# - git 仓库：检查工作区是否干净。
# 用法：bash scripts/verify-references.sh
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REFS="$ROOT/references"
LOCK="$REFS/LOCK.md"
fail=0

verify_dir() {
  local name="$1"
  local dir="$REFS/$name"

  if [ -f "$dir/.dcode-source.json" ]; then
    local commit short
    commit="$(sed -n 's/.*"commit":"\([^"]*\)".*/\1/p' "$dir/.dcode-source.json")"
    short="$(printf '%s' "$commit" | cut -c1-12)"
    if [ -n "$short" ] && ! grep -q "\`$name\`.*\`$short\`" "$LOCK" 2>/dev/null; then
      echo "[mismatch] $name: marker commit $short not found in LOCK.md"
      fail=1
    fi

    if [ ! -f "$dir/.dcode-manifest.sha256" ]; then
      echo "[freeze] $name: generating baseline manifest"
      if ! (cd "$dir" && find . -type f ! -name '.dcode-manifest.sha256' -print0 |
        sort -z | xargs -0 sha256sum > .dcode-manifest.sha256); then
        echo "[error] $name: failed to generate manifest" >&2
        fail=1
      fi
    else
      echo "[verify] $name"
      if ! (cd "$dir" && sha256sum -c .dcode-manifest.sha256 --quiet); then
        echo "[modified] $name: content differs from snapshot manifest" >&2
        fail=1
      fi
    fi
  elif [ -d "$dir/.git" ]; then
    echo "[verify] $name (git)"
    if [ -n "$(git -C "$dir" status --porcelain 2>/dev/null)" ]; then
      echo "[modified] $name: git worktree is dirty" >&2
      fail=1
    fi
  else
    echo "[missing] $name"
    fail=1
  fi
}

for name in zcode dsh zcode-plugins cordis; do
  verify_dir "$name"
done

if [ "$fail" -eq 0 ]; then
  echo "参考源码校验通过：未被修改。"
else
  echo "参考源码校验失败：见上。" >&2
fi
exit "$fail"
