#!/usr/bin/env bash
# 核心边界校验的自测：用临时夹具验证 PASS / 篡改 / 缺失 / 非法 workspace 差异。
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CHECKER="$ROOT/scripts/verify-core-boundary.sh"
TMP="$(mktemp -d /tmp/dcode-core-boundary.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
PATCH_MANIFEST="$TMP/core-patches.sha256"
: > "$PATCH_MANIFEST"

REF="$TMP/reference"
WORK="$TMP/work"
mkdir -p "$REF/sub" "$WORK"
printf 'alpha\n' > "$REF/keep.txt"
printf 'beta\n' > "$REF/sub/keep.txt"
printf 'unlisted-original\n' > "$REF/sub/unlisted.txt"
cat > "$REF/pnpm-workspace.yaml" <<'EOF'
packages:
  - packages/*
EOF
cat > "$REF/pnpm-lock.yaml" <<'EOF'
lockfileVersion: '9.0'
importers:
  packages/core:
    dependencies: {}
EOF
printf '{"repo":"demo","branch":"main","commit":"0123456789abcdef"}\n' > "$REF/.dcode-source.json"
printf '| `zcode` | demo | main | `0123456789ab` | tarball | now |\n' > "$REF/LOCK.md"
(
  cd "$REF"
  find . -type f ! -name '.dcode-manifest.sha256' -print0 |
    sort -z | xargs -0 sha256sum > .dcode-manifest.sha256
)

run_check() {
  bash "$CHECKER" \
    --work "$WORK" \
    --reference "$REF" \
    --manifest "$REF/.dcode-manifest.sha256" \
    --patch-manifest "$PATCH_MANIFEST" \
    --lock "$REF/LOCK.md" \
    --no-source-check
}

reset_work() {
  rm -rf "$WORK"
  mkdir -p "$WORK"
  cp -r "$REF"/. "$WORK"/
  cat >> "$WORK/pnpm-workspace.yaml" <<'EOF'
  - apps/dcode-ui
EOF
  cat >> "$WORK/pnpm-lock.yaml" <<'EOF'
  apps/dcode-ui:
    dependencies: {}
EOF
  mkdir -p "$WORK/apps/dcode-ui/src"
  printf 'export const ui = true;\n' > "$WORK/apps/dcode-ui/src/main.ts"
}

expect_pass() {
  local label="$1"
  if run_check > "$TMP/out.txt" 2>&1; then
    echo "PASS: $label"
  else
    echo "FAIL: $label（预期通过）" >&2
    cat "$TMP/out.txt" >&2
    exit 1
  fi
}

expect_fail() {
  local label="$1"
  local needle="$2"
  if run_check > "$TMP/out.txt" 2>&1; then
    echo "FAIL: $label（预期失败但通过）" >&2
    cat "$TMP/out.txt" >&2
    exit 1
  fi
  if ! grep -q "$needle" "$TMP/out.txt"; then
    echo "FAIL: $label（失败输出缺少：$needle）" >&2
    cat "$TMP/out.txt" >&2
    exit 1
  fi
  echo "PASS: $label"
}

reset_work
expect_pass "基线 + 允许的集成缝"

printf 'tampered\n' > "$WORK/keep.txt"
expect_fail "核心文件被篡改" "keep.txt"

reset_work
rm -f "$WORK/sub/keep.txt"
expect_fail "核心文件缺失" "sub/keep.txt"

reset_work
printf '  - packages/extra\n' >> "$WORK/pnpm-workspace.yaml"
expect_fail "workspace 出现额外差异" "pnpm-workspace.yaml"

reset_work
printf 'unexpected\n' > "$WORK/apps/dcode-ui/README.md"
expect_pass "UI 目录新增文件不影响核心边界"

reset_work
patched_hash="$(printf 'patched\n' | sha256sum | cut -d' ' -f1)"
printf '%s  sub/keep.txt\n' "$patched_hash" > "$PATCH_MANIFEST"
expect_fail "核心补丁未应用" "sub/keep.txt"

reset_work
printf 'patched\n' > "$WORK/sub/keep.txt"
printf 'unlisted\n' > "$WORK/sub/unlisted.txt"
patched_hash="$(sha256sum "$WORK/sub/keep.txt" | cut -d' ' -f1)"
printf '%s  sub/keep.txt\n' "$patched_hash" > "$PATCH_MANIFEST"
expect_fail "核心补丁只放行精确文件而非整个目录" "sub/unlisted.txt"

reset_work
printf 'patched\n' > "$WORK/sub/keep.txt"
patched_hash="$(sha256sum "$WORK/sub/keep.txt" | cut -d' ' -f1)"
printf '%s  sub/keep.txt\n' "$patched_hash" > "$PATCH_MANIFEST"
expect_pass "精确哈希的核心补丁"

printf 'tampered\n' > "$WORK/sub/keep.txt"
expect_fail "核心补丁哈希不符" "sub/keep.txt"

rm -f "$PATCH_MANIFEST"
expect_fail "核心补丁缺少清单" "核心补丁清单"

echo "核心边界自测全部通过。"
