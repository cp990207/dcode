#!/usr/bin/env bash
# 校验工作副本 workbench/.work/zcode 的 ZCode 核心源码未被修改。
#
# 基准：references/zcode/.dcode-manifest.sha256（参考快照逐文件哈希）。
# 允许的集成缝：
#   - apps/dcode-ui/、apps/dcode-desktop/：我们的 UI 与桌面壳（新增目录）；
#   - pnpm-workspace.yaml：仅允许增加 "  - apps/dcode-ui" / "  - apps/dcode-desktop"；
#   - pnpm-lock.yaml：仅允许由这两个 app 的依赖解析带来的变更（启发式 diff 上限）。
#
# 用法：
#   bash scripts/verify-core-boundary.sh
#   bash scripts/verify-core-boundary.sh --work DIR --reference DIR --manifest FILE --lock FILE --no-source-check
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="$ROOT/workbench/.work/zcode"
REF="$ROOT/references/zcode"
LOCK="$ROOT/references/LOCK.md"
MANIFEST=""
PATCH_MANIFEST="$ROOT/workbench/patches/core-patches.sha256"
SOURCE_CHECK=1

usage() {
  sed -n '2,18p' "$0" | sed 's/^# \{0,1\}//'
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --work) WORK="$2"; shift 2 ;;
    --reference) REF="$2"; shift 2 ;;
    --manifest) MANIFEST="$2"; shift 2 ;;
    --patch-manifest) PATCH_MANIFEST="$2"; shift 2 ;;
    --lock) LOCK="$2"; shift 2 ;;
    --no-source-check) SOURCE_CHECK=0; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "未知参数：$1" >&2; usage >&2; exit 2 ;;
  esac
done

[ -d "$WORK" ] || { echo "[missing] 工作副本：$WORK" >&2; exit 2; }
[ -d "$REF" ] || { echo "[missing] 参考目录：$REF" >&2; exit 2; }
[ -n "$MANIFEST" ] || MANIFEST="$REF/.dcode-manifest.sha256"
[ -f "$PATCH_MANIFEST" ] || { echo "[missing] 核心补丁清单：$PATCH_MANIFEST" >&2; exit 1; }
[ -f "$MANIFEST" ] || { echo "[missing] 参考清单：$MANIFEST" >&2; exit 2; }

WORK_ABS="$(cd "$WORK" && pwd)"
REF_ABS="$(cd "$REF" && pwd)"
fail=0

if [ "$SOURCE_CHECK" -eq 1 ]; then
  if [ -f "$WORK_ABS/.dcode-source.json" ] && [ -f "$LOCK" ]; then
    commit="$(sed -n 's/.*"commit":"\([^"]*\)".*/\1/p' "$WORK_ABS/.dcode-source.json" | head -1)"
    short="$(printf '%s' "$commit" | cut -c1-12)"
    if [ -z "$short" ] || ! grep -q "\`zcode\`.*\`$short\`" "$LOCK"; then
      echo "[mismatch] 工作副本 commit ${short:-<empty>} 未在 LOCK.md 中找到" >&2
      fail=1
    else
      echo "[source] 工作副本 commit $short 与 LOCK.md 一致"
    fi
  else
    echo "[missing] 缺少 .dcode-source.json 或 LOCK.md" >&2
    fail=1
  fi
fi

tmp="$(mktemp /tmp/dcode-verify-boundary.XXXXXX)"
trap 'rm -f "$tmp"' EXIT
(cd "$WORK_ABS" && sha256sum -c "$MANIFEST" --quiet 2>&1) > "$tmp"

declare -A patch_hashes=()
if [ -f "$PATCH_MANIFEST" ]; then
  while read -r expected path; do
    [ -n "$expected" ] || continue
    case "$expected" in \#*) continue ;; esac
    case "$path" in \#*) continue ;; esac
    patch_hashes["./$path"]="$expected"
  done < "$PATCH_MANIFEST"
fi

# 补丁清单是无条件契约：即使工作副本与参考完全一致（=补丁未应用），也必须失败。
for path in "${!patch_hashes[@]}"; do
  file="$WORK_ABS/${path#./}"
  if [ ! -f "$file" ]; then
    echo "[modified] $path：核心补丁文件缺失" >&2
    fail=1
    continue
  fi
  actual="$(sha256sum "$file" | cut -d' ' -f1)"
  if [ "$actual" != "${patch_hashes[$path]}" ]; then
    echo "[modified] $path：核心补丁哈希不符（可能未应用）" >&2
    fail=1
  fi
done

allow_workspace=0
allow_lock=0
while IFS= read -r line; do
  case "$line" in
    *": FAILED open or read"*) path="${line%%: FAILED open or read*}" ;;
    *": FAILED"*) path="${line%%: FAILED*}" ;;
    *) continue ;;
  esac
  case "$path" in
    "./pnpm-workspace.yaml") allow_workspace=1 ;;
    "./pnpm-lock.yaml") allow_lock=1 ;;
    *)
      expected="${patch_hashes[$path]:-}"
      if [ -n "$expected" ]; then
        actual="$(sha256sum "$WORK_ABS/${path#./}" | cut -d' ' -f1)"
        if [ "$actual" = "$expected" ]; then
          echo "[allowed] $path：核心补丁哈希匹配"
          continue
        fi
        echo "[modified] $path：核心补丁哈希不符" >&2
      else
        echo "[modified] $path" >&2
      fi
      fail=1
      ;;
  esac
done < "$tmp"

if [ "$allow_workspace" -eq 1 ]; then
  if diff -q <(grep -v -x -e '  - apps/dcode-ui' -e '  - apps/dcode-desktop' "$WORK_ABS/pnpm-workspace.yaml") \
    "$REF_ABS/pnpm-workspace.yaml" >/dev/null 2>&1; then
    echo "[allowed] pnpm-workspace.yaml：仅新增 dcode-ui / dcode-desktop workspace"
  else
    echo "[modified] pnpm-workspace.yaml：除 dcode-ui / dcode-desktop workspace 行外还有差异" >&2
    fail=1
  fi
fi

if [ "$allow_lock" -eq 1 ]; then
  importers=""
  grep -q '^  apps/dcode-ui:' "$WORK_ABS/pnpm-lock.yaml" && importers="dcode-ui"
  grep -q '^  apps/dcode-desktop:' "$WORK_ABS/pnpm-lock.yaml" && importers="${importers:+$importers / }dcode-desktop"
  if [ -z "$importers" ]; then
    echo "[modified] pnpm-lock.yaml：差异未包含 dcode-ui / dcode-desktop importer" >&2
    fail=1
  else
    diff_lines="$(diff -u "$REF_ABS/pnpm-lock.yaml" "$WORK_ABS/pnpm-lock.yaml" | wc -l | tr -d ' ')"
    if [ "${diff_lines:-0}" -gt 800 ]; then
      echo "[modified] pnpm-lock.yaml：diff 过大（$diff_lines 行），请人工复核" >&2
      fail=1
    else
      echo "[allowed] pnpm-lock.yaml：$importers 依赖解析（diff $diff_lines 行）"
    fi
  fi
fi

if [ "$fail" -eq 0 ]; then
  echo "核心边界校验通过：除精确哈希匹配的 ADR 补丁外，工作副本核心源码与参考快照一致。"
else
  echo "核心边界校验失败：见上。" >&2
fi
exit "$fail"
