#!/usr/bin/env bash
# 拉取/更新参考源码，并生成 references/LOCK.md。
#
# 用法：
#   scripts/update-references.sh            # 更新全部
#   scripts/update-references.sh zcode dsh  # 只更新指定仓库，LOCK 仍全量重建
#
# 网络适配说明：本机到 github.com 的 git 大 pack 传输不稳定，因此大仓库使用
# codeload tarball 快照（按 commit 下载，仍锁定上游版本）；小仓库使用浅克隆。
# 参考源码不纳入本仓库版本管理，见根目录 .gitignore。
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REFS="$ROOT/references"
mkdir -p "$REFS"

# name|slug|branch|method|purpose
REPOS=(
  "zcode|zai-org/ZCode|main|tarball|ZCode 客户端 / 服务端 / CLI 源码"
  "dsh|deepseek-ai/deepseek-harness|master|tarball|DeepSeek Harness 源码"
  "zcode-plugins|zai-org/zcode-plugins|main|tarball|ZCode 官方插件市场与 UI Plugin 示例"
  "cordis|cordiverse/cordis|main|git|DSH 依赖的插件框架"
)

TARGETS=("$@")

should_run() {
  [ "${#TARGETS[@]}" -eq 0 ] && return 0
  local t
  for t in "${TARGETS[@]}"; do
    [ "$t" = "$1" ] && return 0
  done
  return 1
}

resolve_commit() { # slug branch
  local slug="$1" branch="$2" sha="" attempt
  for attempt in 1 2 3; do
    # 优先使用 GitHub 纯文本 SHA 接口，避免 git ls-remote 在弱网下挂起
    sha="$(curl -s --max-time 20 -H "Accept: application/vnd.github.sha" \
      "https://api.github.com/repos/$slug/commits/$branch" 2>/dev/null)"
    if printf '%s' "$sha" | grep -Eq '^[0-9a-f]{40,64}$'; then
      printf '%s\n' "$sha"
      return 0
    fi
    # 兜底：git ls-remote，带超时
    sha="$(timeout 20 git ls-remote "https://github.com/$slug.git" "refs/heads/$branch" 2>/dev/null |
      awk 'NR==1 {print $1}')"
    if [ -n "$sha" ]; then
      printf '%s\n' "$sha"
      return 0
    fi
    sleep 2
  done
  return 1
}

move_into_place() { # src dst
  local src="$1" dst="$2" attempt
  rm -rf "$dst"
  for attempt in 1 2 3; do
    if mv "$src" "$dst" 2>/dev/null; then return 0; fi
    sleep 2
  done
  # Windows 文件锁兜底：复制后删除源目录
  mkdir -p "$dst"
  if cp -a "$src/." "$dst/"; then
    rm -rf "$src"
    return 0
  fi
  return 1
}

fetch_tarball() { # name slug branch
  local name="$1" slug="$2" branch="$3"
  local dir="$REFS/$name"
  local tmpdir="$REFS/.tmp-$name"
  local tarfile="$REFS/.tmp-$name.tar.gz"
  local commit

  echo "[tarball] $name"
  if ! commit="$(resolve_commit "$slug" "$branch")"; then
    echo "[error] 解析分支失败：$slug@$branch" >&2
    return 1
  fi

  rm -rf "$tmpdir" "$tarfile"
  if ! curl -L --fail --retry 3 --retry-delay 2 --connect-timeout 20 --max-time 900 \
    -o "$tarfile" "https://codeload.github.com/$slug/tar.gz/$commit"; then
    echo "[error] tarball 下载失败：$slug@$commit" >&2
    rm -f "$tarfile"
    return 1
  fi

  mkdir -p "$tmpdir"
  if ! tar -xzf "$tarfile" -C "$tmpdir" --strip-components=1; then
    echo "[error] tarball 解压失败：$name" >&2
    rm -rf "$tmpdir" "$tarfile"
    return 1
  fi
  rm -f "$tarfile"

  if ! move_into_place "$tmpdir" "$dir"; then
    echo "[error] 快照移动失败：$name -> $dir" >&2
    return 1
  fi

  if ! printf '{"repo":"%s","branch":"%s","commit":"%s","fetched_at":"%s","method":"tarball"}\n' \
    "$slug" "$branch" "$commit" "$(date -Iseconds)" > "$dir/.dcode-source.json"; then
    echo "[error] 写入快照元数据失败：$name" >&2
    return 1
  fi

  # 生成内容基线，供 scripts/verify-references.sh 校验未被修改
  if ! (cd "$dir" && find . -type f ! -name '.dcode-manifest.sha256' -print0 |
    sort -z | xargs -0 sha256sum > .dcode-manifest.sha256); then
    echo "[error] 生成快照清单失败：$name" >&2
    return 1
  fi
}

fetch_git() { # name slug branch
  local name="$1" slug="$2" branch="$3"
  local dir="$REFS/$name"

  if [ -d "$dir/.git" ]; then
    echo "[git] update $name"
    git -C "$dir" fetch --depth 1 --no-tags origin "$branch" &&
      git -C "$dir" reset --hard FETCH_HEAD
  else
    echo "[git] clone $name"
    rm -rf "$dir"
    git -c core.longpaths=true clone --depth 1 --single-branch --no-tags \
      --branch "$branch" "https://github.com/$slug.git" "$dir" &&
      git -C "$dir" config core.longpaths true
  fi
}

fail=0
for entry in "${REPOS[@]}"; do
  IFS='|' read -r name slug branch method purpose <<< "$entry"
  should_run "$name" || continue
  case "$method" in
    tarball) fetch_tarball "$name" "$slug" "$branch" || fail=1 ;;
    git) fetch_git "$name" "$slug" "$branch" || fail=1 ;;
    *) echo "[error] 未知获取方式：$method ($name)" >&2; fail=1 ;;
  esac
done

LOCK="$REFS/LOCK.md"
{
  echo "# References Lock"
  echo ""
  echo "> 本文件由 \`scripts/update-references.sh\` 自动生成，请勿手工编辑。"
  echo "> 生成时间：$(date '+%Y-%m-%d %H:%M:%S %z')"
  echo ""
  echo "| 目录 | 用途 | 仓库 | 分支 | Commit | 获取方式 | 时间 |"
  echo "| --- | --- | --- | --- | --- | --- | --- |"
  for entry in "${REPOS[@]}"; do
    IFS='|' read -r name slug branch method purpose <<< "$entry"
    dir="$REFS/$name"
    meta="$dir/.dcode-source.json"
    if [ -f "$meta" ]; then
      commit="$(sed -n 's/.*"commit":"\([^"]*\)".*/\1/p' "$meta" | cut -c1-12)"
      fetched="$(sed -n 's/.*"fetched_at":"\([^"]*\)".*/\1/p' "$meta")"
      actual_method="$(sed -n 's/.*"method":"\([^"]*\)".*/\1/p' "$meta")"
      echo "| \`$name\` | $purpose | https://github.com/$slug | $branch | \`$commit\` | $actual_method | $fetched |"
    elif [ -d "$dir/.git" ]; then
      commit="$(git -C "$dir" rev-parse --short=12 HEAD 2>/dev/null || echo unknown)"
      commit_date="$(git -C "$dir" show -s --format=%cs HEAD 2>/dev/null || echo unknown)"
      echo "| \`$name\` | $purpose | https://github.com/$slug | $branch | \`$commit\` | git (shallow) | $commit_date |"
    else
      echo "| \`$name\` | $purpose | https://github.com/$slug | $branch | MISSING | $method | - |"
    fi
  done
  echo ""
  echo "## 说明"
  echo ""
  echo "- 大仓库因本机网络对 github.com 大 pack 传输不稳定，使用 codeload tarball 快照；小仓库使用浅克隆。"
  echo "- 所有参考源码均不纳入本仓库版本管理（见根目录 \`.gitignore\`），上游 commit 记录在上表。"
  echo "- tarball 快照按 commit 下载，目录内 \`.dcode-source.json\` 记录仓库、分支、commit、获取时间。"
  echo "- 升级参考版本：运行 \`scripts/update-references.sh\`，然后重新核对架构笔记与适配层。"
  echo "- 许可证：ZCode 为 Apache-2.0；DSH、Cordis 为 MIT；zcode-plugins 为 Apache-2.0。引用代码时保留版权与许可声明。"
} > "$LOCK"

echo "LOCK 已生成：$LOCK"
exit "$fail"
