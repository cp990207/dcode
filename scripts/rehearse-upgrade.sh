#!/usr/bin/env bash
# P4-4.2 无网络升级流水线演练。
#
# 用当前 references/zcode 的锁定版本，在 workbench/.work/upgrade-<UTC>/ 重建一份
# 干净候选工作副本，依次完成：复制参考、应用核心补丁、复制 dcode UI/Desktop、pnpm 安装、构建 server/CLI/UI、
# 单测、跨进程冒烟，并把每一步的日志与 manifest 写入 artifacts/upgrade/<UTC>/。
#
# 用法：
#   bash scripts/rehearse-upgrade.sh [选项]
#
# 选项：
#   --skip-e2e      跳过跨进程冒烟（其余步骤照常执行）
#   --skip-install  跳过 pnpm install（假设候选已有 node_modules）
#   --online-lockfile 允许联网重算候选 lockfile（不保存到 workbench/lockfile）
#   --online        首次跨版本升级：联网/优先缓存重算并保存 workbench/lockfile，安装用 --prefer-offline 预热 store
#   --keep          保留候选工作副本（默认）
#   --clean         演练成功后删除候选工作副本；失败时仍保留
#   -h, --help      显示本帮助
#
# 退出码：0 全部通过；1 任一步骤失败；2 参数/前置条件错误。
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REF="$ROOT/references/zcode"
UI_SRC="$ROOT/workbench/apps/dcode-ui"
DESKTOP_SRC="$ROOT/workbench/apps/dcode-desktop"
WORK_BASE="$ROOT/workbench/.work"
ARTIFACT_BASE="$ROOT/artifacts/upgrade"

usage() {
  sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'
}

SKIP_E2E=0
SKIP_INSTALL=0
ONLINE_LOCKFILE=0
ONLINE=0
CLEAN=0
while [ "$#" -gt 0 ]; do
  case "$1" in
    --skip-e2e) SKIP_E2E=1 ;;
    --skip-install) SKIP_INSTALL=1 ;;
    --online-lockfile) ONLINE_LOCKFILE=1 ;;
    --online) ONLINE=1; ONLINE_LOCKFILE=1 ;;
    --keep) CLEAN=0 ;;
    --clean) CLEAN=1 ;;
    -h|--help) usage; exit 0 ;;
    *)
      echo "未知参数：$1" >&2
      usage >&2
      exit 2
      ;;
  esac
  shift
done

[ -d "$REF" ] || {
  echo "[missing] 参考源码不存在：$REF（先运行 scripts/update-references.sh）" >&2
  exit 2
}
[ -d "$UI_SRC" ] || {
  echo "[missing] dcode UI 源码不存在：$UI_SRC" >&2
  exit 2
}
[ -d "$DESKTOP_SRC" ] || {
  echo "[missing] dcode Desktop 源码不存在：$DESKTOP_SRC" >&2
  exit 2
}
command -v node >/dev/null 2>&1 || {
  echo "[missing] 找不到 node（先 source .tools/activate.sh）" >&2
  exit 2
}

if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

now_ms() {
  date +%s%3N
}

iso_now() {
  date -u +%Y-%m-%dT%H:%M:%SZ
}

# Node 在 Windows 上不认 /d/... 形式的 MSYS 路径，统一转成 D:/...。
to_win() {
  if command -v cygpath >/dev/null 2>&1; then
    cygpath -m "$1"
  else
    printf '%s\n' "$1"
  fi
}

# 从参考目录复制，排除依赖与构建产物；保留参考快照的其余内容（含隐藏文件）。
copy_tree() { # src dest
  local src="$1"
  local dest="$2"
  (
    cd "$src" || exit 1
    tar -cf - \
      --exclude=node_modules \
      --exclude=dist \
      --exclude=build \
      --exclude=out \
      --exclude=coverage \
      --exclude=.turbo \
      --exclude=.cache \
      --exclude=.pnpm-store \
      --exclude=.git \
      --exclude=.e2e \
      --exclude='*.tsbuildinfo' \
      . 2>/dev/null
  ) | (
    cd "$dest" || exit 1
    tar -xf - 2>/dev/null
  )
}

# 参考快照是纯净 tarball，唯一名为 build 的目录 packages/desktop/build 是静态安装包资产
# （icon/dmg/installer.nsh，在哈希清单中受保护），绝不可当编译产物排除！
copy_ref_tree() { # src dest
  local src="$1"
  local dest="$2"
  (
    cd "$src" || exit 1
    tar -cf - \
      --exclude=node_modules \
      --exclude=coverage \
      --exclude=.turbo \
      --exclude=.cache \
      --exclude=.pnpm-store \
      --exclude=bundled-agents \
      --exclude=.git \
      --exclude=.e2e \
      --exclude='*.tsbuildinfo' \
      . 2>/dev/null
  ) | (
    cd "$dest" || exit 1
    tar -xf - 2>/dev/null
  )
}

# ---- 目录与时间戳（同一秒冲突时追加 -2、-3……，绝不覆盖旧候选） ----
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
SUFFIX=""
INDEX=1
while [ -e "$WORK_BASE/upgrade-$TIMESTAMP$SUFFIX" ] || [ -e "$ARTIFACT_BASE/$TIMESTAMP$SUFFIX" ]; do
  INDEX=$((INDEX + 1))
  SUFFIX="-$INDEX"
done

RUN_DIR="$WORK_BASE/upgrade-$TIMESTAMP$SUFFIX"
CANDIDATE="$RUN_DIR/candidate"
ARTIFACT_DIR="$ARTIFACT_BASE/$TIMESTAMP$SUFFIX"
LOG_DIR="$ARTIFACT_DIR/logs"
STEPS_FILE="$ARTIFACT_DIR/steps.tsv"
RUN_LOG="$LOG_DIR/rehearse.log"
mkdir -p "$CANDIDATE" "$LOG_DIR"
: > "$STEPS_FILE"

ROOT_WIN="$(to_win "$ROOT")"
CANDIDATE_WIN="$(to_win "$CANDIDATE")"
ARTIFACT_WIN="$(to_win "$ARTIFACT_DIR")"
LOG_DIR_WIN="$(to_win "$LOG_DIR")"
STEPS_WIN="$(to_win "$STEPS_FILE")"
E2E_COMMAND="DCODE_WC=$CANDIDATE_WIN DCODE_E2E_DIR=$CANDIDATE_WIN/.e2e DCODE_ARTIFACT_DIR=$ARTIFACT_WIN/e2e DCODE_MOCK_PORT=18100 DCODE_SERVER_PORT=18130 node scripts/e2e-smoke.mjs"

START_ISO="$(iso_now)"
OVERALL="failed"
CANDIDATE_RETAINED="true"
MANIFEST_WRITTEN=0
PNPM_VERSION="unknown"
REF_COMMIT="$(sed -n 's/.*"commit"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$REF/.dcode-source.json" 2>/dev/null | head -1)"

log() {
  local line
  line="[$(date -u +%H:%M:%SZ)] $*"
  printf '%s\n' "$line"
  printf '%s\n' "$line" >>"$RUN_LOG"
}

record_step() { # name status durationMs command logPath
  printf '%s\t%s\t%s\t%s\t%s\n' "$1" "$2" "$3" "$4" "$5" >>"$STEPS_FILE"
}

run_step() { # name displayCommand command...
  local name="$1"
  local display="$2"
  shift 2
  local log_path="$LOG_DIR/$name.log"
  local recorded_log_path="$LOG_DIR_WIN/$name.log"
  local start end status duration
  log "==> [$name] $display"
  start="$(now_ms)"
  ( set -o pipefail; "$@" ) >"$log_path" 2>&1
  status=$?
  end="$(now_ms)"
  duration=$((end - start))
  if [ "$status" -eq 0 ]; then
    record_step "$name" "success" "$duration" "$display" "$recorded_log_path"
    log "    OK ${duration}ms 日志：$log_path"
  else
    record_step "$name" "failed" "$duration" "$display" "$recorded_log_path"
    log "    FAIL exit=$status ${duration}ms 日志：$log_path"
    log "    最近输出："
    tail -n 15 "$log_path" 2>/dev/null | while IFS= read -r line; do
      log "    | $line"
    done
  fi
  return "$status"
}

skip_step() { # name display reason
  record_step "$1" "skipped" "0" "$2" ""
  log "==> [$1] 跳过：$3"
}

# ---- 各步骤实现 ----
step_prepare() {
  echo "reference : $REF"
  echo "candidate : $CANDIDATE"
  echo "refCommit : ${REF_COMMIT:-unknown}"
  echo

  echo "[1/6] 复制 references/zcode（保留 packages/desktop/build 静态资产，排除 node_modules 等生成物）"
  copy_ref_tree "$REF" "$CANDIDATE" || {
    echo "复制参考源码失败"
    return 1
  }

  echo "[2/6] 应用 dcode 核心补丁"
  bash "$ROOT/workbench/scripts/apply-core-patches.sh" --work "$CANDIDATE"

  echo "[3/6] 复制 dcode UI 与 Desktop 源码"
  mkdir -p "$CANDIDATE/apps/dcode-ui"
  copy_tree "$UI_SRC" "$CANDIDATE/apps/dcode-ui" || {
    echo "复制 dcode UI 失败"
    return 1
  }
  mkdir -p "$CANDIDATE/apps/dcode-desktop"
  copy_tree "$DESKTOP_SRC" "$CANDIDATE/apps/dcode-desktop" || {
    echo "复制 dcode Desktop 失败"
    return 1
  }

  echo "[4/6] 注册 dcode UI 与 Desktop 到候选 pnpm-workspace.yaml"
  local ws="$CANDIDATE/pnpm-workspace.yaml"
  if [ ! -f "$ws" ]; then
    echo "缺少 $ws"
    return 1
  fi
  if ! grep -qx "  - apps/dcode-ui" "$ws"; then
    sed -i '/^packages:/a\  - apps/dcode-ui' "$ws"
    echo "已追加 workspace 条目"
  else
    echo "workspace 条目已存在"
  fi
  if ! grep -qx "  - apps/dcode-desktop" "$ws"; then
    sed -i '/^packages:/a\  - apps/dcode-desktop' "$ws"
    echo "已追加 dcode-desktop workspace 条目"
  fi

  echo "[5/6] 准备候选 lockfile（与当前参考锁绑定，绝不跨版本复制旧工作副本锁文件）"
  if [ "$ONLINE" -eq 1 ]; then
    node "$ROOT/scripts/core-lockfile.mjs" prepare --work "$CANDIDATE" || return 1
  elif [ "$ONLINE_LOCKFILE" -eq 1 ]; then
    node "$ROOT/scripts/core-lockfile.mjs" prepare --work "$CANDIDATE" --no-save || return 1
  else
    node "$ROOT/scripts/core-lockfile.mjs" prepare --work "$CANDIDATE" --offline --no-save || return 1
  fi

  [ -f "$CANDIDATE/packages/server/package.json" ] || {
    echo "候选缺少 packages/server/package.json"
    return 1
  }
  [ -f "$CANDIDATE/apps/dcode-ui/package.json" ] || {
    echo "候选缺少 apps/dcode-ui/package.json"
    return 1
  }
  [ -f "$CANDIDATE/apps/dcode-desktop/package.json" ] || {
    echo "候选缺少 apps/dcode-desktop/package.json"
    return 1
  }
  echo
  echo "候选工作副本准备完成"
}

step_install() {
  cd "$CANDIDATE" || return 1
  # HUSKY=0 避免候选没有 .git 时安装钩子失败。--online 首次升级用 --prefer-offline 拉新 tarball 预热 store；
  # 默认（已预热后）用 --offline 确保不访问网络。
  if [ "$ONLINE" -eq 1 ]; then
    HUSKY=0 pnpm install --frozen-lockfile --prefer-offline
  else
    HUSKY=0 pnpm install --frozen-lockfile --offline
  fi
}

step_server_build() {
  cd "$CANDIDATE/packages/server" || return 1
  pnpm exec tsup
}

step_cli_build() {
  cd "$CANDIDATE" || return 1
  pnpm --filter "@zcode/cli..." build
}

step_ui_build() {
  cd "$CANDIDATE" || return 1
  pnpm --filter @dcode/ui build || return $?

  # 与 scripts/build-dcode-ui.sh 保持相同字段；core 信息取候选工作副本。
  node - "$ROOT_WIN" "$CANDIDATE_WIN" "$CANDIDATE_WIN/apps/dcode-ui/dist" <<'NODE'
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const [root, wc, dist] = process.argv.slice(2);
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const tryExec = (args) => {
  try {
    return execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
};

const ui = readJson(path.join(wc, "apps", "dcode-ui", "package.json"));
const core = readJson(path.join(wc, "package.json"));
let source = {};
try {
  source = readJson(path.join(wc, ".dcode-source.json"));
} catch {
  source = {};
}

const info = {
  app: "dcode-ui",
  version: ui.version ?? "0.0.0",
  gitCommit: tryExec(["rev-parse", "HEAD"]) || "unknown",
  gitBranch: tryExec(["rev-parse", "--abbrev-ref", "HEAD"]) || "unknown",
  gitDirty: Boolean(tryExec(["status", "--porcelain"])),
  builtAt: new Date().toISOString(),
  coreVersion: core.version ?? "unknown",
  coreCommit: source.commit ?? "unknown",
  coreSource: source.repo ? `${source.repo}@${source.branch ?? "unknown"}` : "unknown",
  nodeVersion: process.version,
};

fs.writeFileSync(path.join(dist, "version.json"), `${JSON.stringify(info, null, 2)}\n`);
console.log(`version.json: ${path.join(dist, "version.json")}`);
NODE
}

step_ui_test() {
  cd "$CANDIDATE" || return 1
  pnpm --filter @dcode/ui test
}

step_e2e() {
  cd "$ROOT" || return 1
  DCODE_WC="$CANDIDATE_WIN" \
    DCODE_E2E_DIR="$CANDIDATE_WIN/.e2e" \
    DCODE_ARTIFACT_DIR="$ARTIFACT_WIN/e2e" \
    DCODE_MOCK_PORT=18100 \
    DCODE_SERVER_PORT=18130 \
    node "$ROOT_WIN/scripts/e2e-smoke.mjs"
}

write_manifest() {
  local finished_at
  finished_at="$(iso_now)"
  node - \
    "$ARTIFACT_WIN" \
    "$CANDIDATE_WIN" \
    "${REF_COMMIT:-unknown}" \
    "$START_ISO" \
    "$finished_at" \
    "$OVERALL" \
    "$STEPS_WIN" \
    "$CANDIDATE_RETAINED" \
    "$PNPM_VERSION" <<'NODE'
const fs = require("node:fs");
const path = require("node:path");

const [
  artifactDir,
  candidatePath,
  refCommit,
  startedAt,
  finishedAt,
  overallStatus,
  stepsFile,
  retained,
  pnpmVersion,
] = process.argv.slice(2);

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};

const steps = fs
  .readFileSync(stepsFile, "utf8")
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => {
    const [name, status, durationMs, command, logPath] = line.split("\t");
    return {
      name,
      status,
      durationMs: Number(durationMs) || 0,
      command,
      logPath: logPath || null,
    };
  });

const core = readJson(path.join(candidatePath, "package.json")) ?? {};
const ui = readJson(path.join(candidatePath, "apps", "dcode-ui", "package.json")) ?? {};
const source = readJson(path.join(candidatePath, ".dcode-source.json")) ?? {};
const buildInfo = readJson(path.join(candidatePath, "apps", "dcode-ui", "dist", "version.json"));
// --clean 会在成功后删除候选；保留一份版本快照，供再次写 manifest 使用。
const savedVersions = readJson(path.join(artifactDir, "versions.json")) ?? {};

const manifest = {
  startedAt,
  finishedAt,
  refCommit,
  candidatePath,
  candidateRetained: retained === "true",
  overallStatus,
  steps,
  versions: {
    coreVersion: core.version ?? savedVersions.coreVersion ?? null,
    coreCommit: source.commit ?? savedVersions.coreCommit ?? null,
    coreSource: source.repo
      ? `${source.repo}@${source.branch ?? "unknown"}`
      : (savedVersions.coreSource ?? null),
    uiVersion: ui.version ?? buildInfo?.version ?? savedVersions.uiVersion ?? null,
    uiBuild: buildInfo ?? savedVersions.uiBuild ?? null,
    node: process.version,
    pnpm: pnpmVersion,
    platform: `${process.platform}-${process.arch}`,
  },
};

fs.mkdirSync(artifactDir, { recursive: true });
fs.writeFileSync(path.join(artifactDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
fs.writeFileSync(path.join(artifactDir, "versions.json"), `${JSON.stringify(manifest.versions, null, 2)}\n`);
console.log(path.join(artifactDir, "manifest.json"));
NODE
}

finalize() {
  local code=$?
  trap - EXIT INT TERM
  if [ "$MANIFEST_WRITTEN" -eq 0 ]; then
    if write_manifest >/dev/null 2>&1; then
      MANIFEST_WRITTEN=1
      printf '[%s] manifest: %s\n' "$(date -u +%H:%M:%SZ)" "$ARTIFACT_DIR/manifest.json"
      printf '[%s] 候选保留：%s\n' "$(date -u +%H:%M:%SZ)" "$CANDIDATE"
    else
      printf '[%s] 写入 manifest 失败：%s\n' "$(date -u +%H:%M:%SZ)" "$ARTIFACT_DIR" >&2
    fi
  fi
  exit "$code"
}
trap finalize EXIT
trap 'log "收到中断，保留候选与日志"; exit 130' INT TERM

log "dcode 升级演练（无网络）"
log "仓库：$ROOT"
log "参考：$REF @ ${REF_COMMIT:-unknown}"
log "候选：$CANDIDATE"
log "证据：$ARTIFACT_DIR"
log "选项：skip-e2e=$SKIP_E2E skip-install=$SKIP_INSTALL clean=$CLEAN"
log ""

if ! run_step prepare \
  "复制 references/zcode、应用核心补丁、复制 dcode UI/Desktop 并注册 workspace" \
  step_prepare; then
  exit 1
fi

PNPM_VERSION="$(cd "$CANDIDATE" && pnpm --version 2>/dev/null || echo unknown)"

INSTALL_LABEL="HUSKY=0 pnpm install --frozen-lockfile --offline"
if [ "$ONLINE" -eq 1 ]; then
  INSTALL_LABEL="HUSKY=0 pnpm install --frozen-lockfile --prefer-offline"
fi
if [ "$SKIP_INSTALL" -eq 1 ]; then
  skip_step install "$INSTALL_LABEL" "--skip-install"
else
  if ! run_step install "$INSTALL_LABEL" step_install; then
    exit 1
  fi
fi

if ! run_step server-build "cd packages/server && pnpm exec tsup" step_server_build; then
  exit 1
fi

if ! run_step cli-build "pnpm --filter \"@zcode/cli...\" build" step_cli_build; then
  exit 1
fi

if ! run_step ui-build "pnpm --filter @dcode/ui build + dist/version.json" step_ui_build; then
  exit 1
fi

if ! run_step ui-test "pnpm --filter @dcode/ui test" step_ui_test; then
  exit 1
fi

if [ "$SKIP_E2E" -eq 1 ]; then
  skip_step e2e "$E2E_COMMAND" "--skip-e2e"
else
  if ! run_step e2e "$E2E_COMMAND" step_e2e; then
    exit 1
  fi
fi

OVERALL="success"
log ""
log "全部步骤通过"

if [ "$CLEAN" -eq 1 ]; then
  # 先落盘一次版本快照，删除候选后仍能从 versions.json 追溯版本。
  if ! write_manifest >/dev/null; then
    log "写入 manifest 失败：$ARTIFACT_DIR"
    exit 1
  fi
  MANIFEST_WRITTEN=1
  log "清理候选工作副本：$CANDIDATE"
  if rm -rf "$CANDIDATE"; then
    CANDIDATE_RETAINED="false"
    rmdir "$RUN_DIR" 2>/dev/null || true
  else
    log "清理失败，候选仍保留"
  fi
else
  log "候选保留：$CANDIDATE"
fi

log "manifest：$ARTIFACT_DIR/manifest.json"
if write_manifest >/dev/null; then
  MANIFEST_WRITTEN=1
else
  log "写入 manifest 失败：$ARTIFACT_DIR"
  exit 1
fi
exit 0
