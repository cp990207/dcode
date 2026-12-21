#!/usr/bin/env bash
# 幂等应用 dcode 的 ZCode 核心补丁，并验证补丁后文件哈希。
# 用法：bash workbench/scripts/apply-core-patches.sh [--work DIR]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
WORK="$ROOT/workbench/.work/zcode"
PATCH_DIR="$ROOT/workbench/patches"
MANIFEST="$PATCH_DIR/core-patches.sha256"

while [ "$#" -gt 0 ]; do
  case "$1" in
    --work) WORK="$2"; shift 2 ;;
    -h|--help)
      echo "用法：bash workbench/scripts/apply-core-patches.sh [--work DIR]"
      exit 0
      ;;
    *) echo "未知参数：$1" >&2; exit 2 ;;
  esac
done

[ -d "$WORK" ] || {
  echo "working copy missing: $WORK" >&2
  exit 1
}

WORK_ABS="$(cd "$WORK" && pwd)"
if realpath --relative-to="$ROOT" "$WORK_ABS" >/dev/null 2>&1; then
  REL_WORK="$(realpath --relative-to="$ROOT" "$WORK_ABS")"
else
  REL_WORK="$(node - "$ROOT" "$WORK_ABS" <<'NODE'
const path = require("node:path");
process.stdout.write(path.relative(process.argv[2], process.argv[3]).replaceAll("\\", "/"));
NODE
)"
fi
case "$REL_WORK" in
  ..|../*) echo "working copy must stay inside the repository: $WORK_ABS" >&2; exit 2 ;;
esac

[ -f "$MANIFEST" ] || {
  echo "core patch manifest missing: $MANIFEST" >&2
  exit 1
}

shopt -s nullglob
patches=("$PATCH_DIR"/*.patch)
if [ "${#patches[@]}" -eq 0 ]; then
  if [ -s "$MANIFEST" ]; then
    echo "core patch manifest expects patches but no .patch files exist" >&2
    exit 1
  fi
  echo "no core patches to apply"
  exit 0
fi
if [ ! -s "$MANIFEST" ]; then
  echo "core patch files exist but the hash manifest is empty" >&2
  exit 1
fi

for patch in "${patches[@]}"; do
  name="$(basename "$patch")"
  if git -C "$ROOT" apply --check --directory="$REL_WORK" "$patch" >/dev/null 2>&1; then
    git -C "$ROOT" apply --directory="$REL_WORK" "$patch"
    echo "applied: $name"
  elif git -C "$ROOT" apply --check --reverse --directory="$REL_WORK" "$patch" >/dev/null 2>&1; then
    echo "already applied: $name"
  else
    echo "core patch failed to apply: $name" >&2
    echo "请确认 references/zcode 版本未变，或按 ADR-010 重新验证补丁上下文。" >&2
    exit 1
  fi
done

while read -r expected path; do
  [ -n "$expected" ] || continue
  case "$expected" in \#*) continue ;; esac
  case "$path" in \#*) continue ;; esac
  [ -f "$WORK_ABS/$path" ] || {
    echo "patched core file missing: $path" >&2
    exit 1
  }
  actual="$(sha256sum "$WORK_ABS/$path" | cut -d' ' -f1)"
  [ "$actual" = "$expected" ] || {
    echo "patched core file hash mismatch: $path" >&2
    exit 1
  }
done < "$MANIFEST"

echo "core patches verified: ${#patches[@]} patch(es)"
