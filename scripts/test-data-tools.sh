#!/usr/bin/env bash
# 数据备份/恢复工具自测：使用隔离夹具，不触碰真实数据目录。
#
# 覆盖：
#   1. 备份 → 修改/删除 → 恢复 → 内容/哈希一致，旧目录保留，pre-restore 备份存在
#   2. 损坏归档 → 恢复失败
#   3. 删除 manifest → 恢复失败
#   4. 模拟 dcode 运行中 → 备份/恢复拒绝
#   5. --prune 2 → 只保留 2 份归档与 manifest
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ -f "$ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/.tools/activate.sh"
fi

TMP="$ROOT/workbench/.work/data-tools-test-$$"
DATA="$TMP/data 中文"
BACKUPS_ROOT="$TMP/backups 中文"
PORT_FILE="$TMP/server-port.txt"
SERVER_JOB=""
SERVER_PORT=""

cleanup() {
  stop_server
  rm -rf "$TMP"
}
trap cleanup EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

pass() {
  echo "PASS: $*"
}

find_port_pid() {
  local port="$1"
  netstat -ano 2>/dev/null |
    grep -E "[:.]${port}[[:space:]]" |
    grep -i "LISTENING" |
    awk '{print $NF}' |
    head -1
}

stop_server() {
  local pid=""
  if [ -n "${SERVER_PORT:-}" ]; then
    pid="$(find_port_pid "$SERVER_PORT")"
  fi
  if [ -n "${pid:-}" ]; then
    if command -v taskkill >/dev/null 2>&1; then
      taskkill //PID "$pid" //T //F >/dev/null 2>&1 || true
    else
      kill "$pid" 2>/dev/null || true
    fi
  fi
  if [ -n "${SERVER_JOB:-}" ]; then
    kill "$SERVER_JOB" 2>/dev/null || true
  fi
  if [ -n "${SERVER_PORT:-}" ]; then
    for _ in $(seq 1 40); do
      [ -z "$(find_port_pid "$SERVER_PORT")" ] && break
      sleep 0.25
    done
  fi
  SERVER_JOB=""
  SERVER_PORT=""
}

pick_free_port() {
  node -e '
    const net = require("node:net");
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      server.close(() => process.stdout.write(String(port)));
    });
  '
}

json_field() {
  node -e '
    const fs = require("node:fs");
    const value = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    let current = value;
    for (const key of process.argv[2].split(".")) {
      current = current == null ? undefined : current[key];
    }
    process.stdout.write(current == null ? "" : String(current));
  ' "$1" "$2"
}

assert_json_ok() {
  node -e '
    const fs = require("node:fs");
    const report = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    if (report.ok !== true) {
      console.error(JSON.stringify(report, null, 2));
      process.exit(1);
    }
  ' "$1" || fail "$2"
}

snapshot() {
  local dir="$1"
  local out="$2"
  ( cd "$dir" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum ) > "$out"
}

write_fixture() {
  rm -rf "$DATA"
  mkdir -p "$DATA/.zcode/v2" "$DATA/nested/deep"
  cat > "$DATA/.zcode/v2/provider_config.json" <<'JSON'
{"provider":"mock","apiKey":"fake-key-for-test-only","note":"self-test fixture"}
JSON
  printf 'SQLite format 3\000fake-sqlite-bytes\001\002\377' > "$DATA/.zcode/v2/tasks-index.sqlite"
  printf 'fake-wal-bytes' > "$DATA/.zcode/v2/tasks-index.sqlite-wal"
  printf 'fake-shm-bytes' > "$DATA/.zcode/v2/tasks-index.sqlite-shm"
  printf '{"nested":true}\n' > "$DATA/nested/deep/settings.json"
  printf '中文内容\n' > "$DATA/nested/deep/说明.txt"
  cp "$DATA/.zcode/v2/provider_config.json" "$TMP/original-provider.json"
}

backup_to() {
  local outdir="$1"
  local jsonfile="$2"
  shift 2
  bash "$ROOT/scripts/backup-data.sh" --data "$DATA" --out "$outdir" --json "$@" > "$jsonfile" 2>"$jsonfile.err"
}

restore_from() {
  local archive="$1"
  local logfile="$2"
  shift 2
  bash "$ROOT/scripts/restore-data.sh" "$archive" --data "$DATA" --yes "$@" > "$logfile" 2>&1
}

mkdir -p "$TMP" "$BACKUPS_ROOT"
IDLE_PORT="$(pick_free_port)"
[ -n "$IDLE_PORT" ] || fail "无法获取空闲端口"
write_fixture

echo "== 用例 1：备份 → 修改/删除 → 恢复 =="
OUT1="$BACKUPS_ROOT/case1"
mkdir -p "$OUT1"
snapshot "$DATA" "$TMP/before.sha256"
if ! backup_to "$OUT1" "$TMP/backup1.json" --port "$IDLE_PORT"; then
  cat "$TMP/backup1.json" "$TMP/backup1.json.err" >&2
  fail "用例 1 备份失败"
fi
assert_json_ok "$TMP/backup1.json" "用例 1 备份 JSON 不是 ok"
ARCHIVE1="$(json_field "$TMP/backup1.json" archive)"
ARCHIVE1_PATH="$OUT1/$ARCHIVE1"
[ -f "$ARCHIVE1_PATH" ] || fail "用例 1 归档不存在：$ARCHIVE1_PATH"
MANIFEST1="$ARCHIVE1_PATH.manifest.json"
[ -f "$MANIFEST1" ] || fail "用例 1 manifest 不存在：$MANIFEST1"
ACTUAL_SHA="$(sha256sum "$ARCHIVE1_PATH" | awk '{print $1}')"
MANIFEST_SHA="$(json_field "$MANIFEST1" archiveSha256)"
[ "$ACTUAL_SHA" = "$MANIFEST_SHA" ] || fail "用例 1 manifest 归档 SHA-256 与实际不一致"
node -e '
  const fs = require("node:fs");
  const assert = require("node:assert");
  const manifest = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  assert.strictEqual(manifest.schemaVersion, 1);
  assert.ok(typeof manifest.createdAt === "string" && !Number.isNaN(Date.parse(manifest.createdAt)));
  assert.ok(/^dcode-data-\d{8}-\d{6}Z.*\.tar\.gz$/.test(manifest.archive));
  assert.match(manifest.archiveSha256, /^[0-9a-f]{64}$/);
  assert.ok(Number.isInteger(manifest.archiveBytes) && manifest.archiveBytes > 0);
  assert.strictEqual(manifest.fileCount, manifest.files.length);
  assert.ok(manifest.files.every((file) => /^[0-9a-f]{64}$/.test(file.sha256)));
  assert.ok(manifest.files.some((file) => file.path === ".zcode/v2/provider_config.json"));
  assert.ok(manifest.files.some((file) => file.path === ".zcode/v2/tasks-index.sqlite-wal"));
  assert.ok(manifest.files.some((file) => file.path === "nested/deep/说明.txt"));
  assert.ok(manifest.source && "uiVersion" in manifest.source && "coreCommit" in manifest.source);
' "$MANIFEST1" || fail "用例 1 manifest 结构不符合预期"
pass "备份产物与 manifest 结构（schema/哈希/文件清单/来源字段）"

printf '{"provider":"changed"}\n' > "$DATA/.zcode/v2/provider_config.json"
rm -f "$DATA/.zcode/v2/tasks-index.sqlite-wal" "$DATA/nested/deep/settings.json"
printf 'extra-after-backup\n' > "$DATA/nested/deep/new-file.txt"
if cmp -s "$TMP/original-provider.json" "$DATA/.zcode/v2/provider_config.json"; then
  fail "用例 1 夹具修改未生效"
fi

if ! restore_from "$ARCHIVE1_PATH" "$TMP/restore1.json" --port "$IDLE_PORT" --json; then
  cat "$TMP/restore1.json" >&2
  fail "用例 1 恢复失败"
fi
assert_json_ok "$TMP/restore1.json" "用例 1 恢复 JSON 不是 ok"
BEFORE_DIR="$(json_field "$TMP/restore1.json" beforeRestoreDir)"
PRE_ARCHIVE="$(json_field "$TMP/restore1.json" preRestoreBackup.archive)"
[ -n "$BEFORE_DIR" ] && [ -d "$BEFORE_DIR" ] || fail "用例 1 未保留旧数据目录"
[ -f "$BEFORE_DIR/nested/deep/new-file.txt" ] || fail "用例 1 旧目录未保留恢复前修改"
[ -n "$PRE_ARCHIVE" ] || fail "用例 1 缺少 pre-restore 备份记录"
case "$PRE_ARCHIVE" in
  *pre-restore*) ;;
  *) fail "用例 1 pre-restore 备份未标注：$PRE_ARCHIVE" ;;
esac
[ -f "$OUT1/$PRE_ARCHIVE" ] || fail "用例 1 pre-restore 归档不在同一目录"
[ -f "$OUT1/$PRE_ARCHIVE.manifest.json" ] || fail "用例 1 pre-restore manifest 缺失"
cmp -s "$TMP/original-provider.json" "$DATA/.zcode/v2/provider_config.json" || fail "用例 1 provider 配置内容未恢复"
[ -f "$DATA/.zcode/v2/tasks-index.sqlite-wal" ] || fail "用例 1 WAL 文件未恢复"
[ ! -e "$DATA/nested/deep/new-file.txt" ] || fail "用例 1 备份后新增文件未被移除"
snapshot "$DATA" "$TMP/after.sha256"
if ! diff -u "$TMP/before.sha256" "$TMP/after.sha256" > "$TMP/snapshot.diff"; then
  cat "$TMP/snapshot.diff" >&2
  fail "用例 1 恢复后文件哈希/清单与备份前不一致"
fi
pass "恢复后文件内容、路径与 SHA-256 完全一致；旧目录与 pre-restore 备份保留"

echo "== 用例 2：损坏归档必须恢复失败 =="
OUT2="$BACKUPS_ROOT/case2"
mkdir -p "$OUT2"
if ! backup_to "$OUT2" "$TMP/backup2.json" --port "$IDLE_PORT"; then
  cat "$TMP/backup2.json" "$TMP/backup2.json.err" >&2
  fail "用例 2 准备备份失败"
fi
assert_json_ok "$TMP/backup2.json" "用例 2 准备备份 JSON 不是 ok"
ARCHIVE2="$(json_field "$TMP/backup2.json" archive)"
printf 'CORRUPTED-ARCHIVE-BYTES' >> "$OUT2/$ARCHIVE2"
if bash "$ROOT/scripts/restore-data.sh" "$OUT2/$ARCHIVE2" --data "$DATA" --yes --port "$IDLE_PORT" > "$TMP/corrupt.log" 2>&1; then
  cat "$TMP/corrupt.log" >&2
  fail "用例 2 损坏归档恢复应失败但退出码为 0"
fi
grep -q "FAIL" "$TMP/corrupt.log" || {
  cat "$TMP/corrupt.log" >&2
  fail "用例 2 损坏归档失败输出缺少 FAIL"
}
grep -Eq "SHA-256|字节数|manifest" "$TMP/corrupt.log" || {
  cat "$TMP/corrupt.log" >&2
  fail "用例 2 失败原因不是归档/manifest 校验"
}
pass "损坏归档被拒绝，退出码非 0"

echo "== 用例 3：缺少 manifest 必须恢复失败 =="
OUT3="$BACKUPS_ROOT/case3"
mkdir -p "$OUT3"
if ! backup_to "$OUT3" "$TMP/backup3.json" --port "$IDLE_PORT"; then
  cat "$TMP/backup3.json" "$TMP/backup3.json.err" >&2
  fail "用例 3 准备备份失败"
fi
assert_json_ok "$TMP/backup3.json" "用例 3 准备备份 JSON 不是 ok"
ARCHIVE3="$(json_field "$TMP/backup3.json" archive)"
rm -f "$OUT3/$ARCHIVE3.manifest.json"
if bash "$ROOT/scripts/restore-data.sh" "$OUT3/$ARCHIVE3" --data "$DATA" --yes --port "$IDLE_PORT" > "$TMP/no-manifest.log" 2>&1; then
  cat "$TMP/no-manifest.log" >&2
  fail "用例 3 缺少 manifest 时恢复应失败但退出码为 0"
fi
grep -q "FAIL" "$TMP/no-manifest.log" || {
  cat "$TMP/no-manifest.log" >&2
  fail "用例 3 缺 manifest 失败输出缺少 FAIL"
}
grep -qi "manifest" "$TMP/no-manifest.log" || {
  cat "$TMP/no-manifest.log" >&2
  fail "用例 3 失败原因未提到 manifest"
}
pass "缺少 manifest 被拒绝，退出码非 0"

echo "== 用例 4：模拟 dcode 运行中，备份/恢复必须拒绝 =="
OUT4="$BACKUPS_ROOT/case4"
mkdir -p "$OUT4"
if ! backup_to "$OUT4" "$TMP/backup4.json" --port "$IDLE_PORT"; then
  cat "$TMP/backup4.json" "$TMP/backup4.json.err" >&2
  fail "用例 4 准备备份失败"
fi
assert_json_ok "$TMP/backup4.json" "用例 4 准备备份 JSON 不是 ok"
ARCHIVE4="$(json_field "$TMP/backup4.json" archive)"

rm -f "$PORT_FILE"
node -e '
  const http = require("node:http");
  const fs = require("node:fs");
  const server = http.createServer((req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ version: "test" }));
  });
  server.listen(0, "127.0.0.1", () => {
    fs.writeFileSync(process.argv[1], String(server.address().port));
  });
' "$PORT_FILE" > "$TMP/server.log" 2>&1 &
SERVER_JOB=$!
for _ in $(seq 1 50); do
  [ -s "$PORT_FILE" ] && break
  sleep 0.2
done
[ -s "$PORT_FILE" ] || {
  cat "$TMP/server.log" >&2
  fail "用例 4 临时 HTTP 服务未启动"
}
SERVER_PORT="$(cat "$PORT_FILE")"
HEALTH_URL="http://127.0.0.1:$SERVER_PORT/api/server-info"

if bash "$ROOT/scripts/backup-data.sh" --data "$DATA" --out "$OUT4" --health-url "$HEALTH_URL" > "$TMP/running-backup.log" 2>&1; then
  cat "$TMP/running-backup.log" >&2
  fail "用例 4 服务运行中备份应被拒绝但退出码为 0"
fi
grep -q "FAIL" "$TMP/running-backup.log" || {
  cat "$TMP/running-backup.log" >&2
  fail "用例 4 服务运行中备份失败输出缺少 FAIL"
}
grep -q "拒绝备份" "$TMP/running-backup.log" || {
  cat "$TMP/running-backup.log" >&2
  fail "用例 4 运行中备份未给出拒绝原因"
}

if bash "$ROOT/scripts/restore-data.sh" "$OUT4/$ARCHIVE4" --data "$DATA" --yes --health-url "$HEALTH_URL" > "$TMP/running-restore.log" 2>&1; then
  cat "$TMP/running-restore.log" >&2
  fail "用例 4 服务运行中恢复应被拒绝但退出码为 0"
fi
grep -q "FAIL" "$TMP/running-restore.log" || {
  cat "$TMP/running-restore.log" >&2
  fail "用例 4 服务运行中恢复失败输出缺少 FAIL"
}
grep -q "拒绝恢复" "$TMP/running-restore.log" || {
  cat "$TMP/running-restore.log" >&2
  fail "用例 4 运行中恢复未给出拒绝原因"
}
stop_server
pass "模拟运行中（server-info 返回 version）时备份与恢复均被拒绝"

echo "== 用例 5：--prune 2 只保留 2 份归档与 manifest =="
OUT5="$BACKUPS_ROOT/case5"
mkdir -p "$OUT5"
for index in 1 2 3; do
  if ! backup_to "$OUT5" "$TMP/backup5-$index.json" --port "$IDLE_PORT"; then
    cat "$TMP/backup5-$index.json" "$TMP/backup5-$index.json.err" >&2
    fail "用例 5 第 $index 次备份失败"
  fi
  assert_json_ok "$TMP/backup5-$index.json" "用例 5 第 $index 次备份 JSON 不是 ok"
done
if ! backup_to "$OUT5" "$TMP/backup5-4.json" --port "$IDLE_PORT" --prune 2; then
  cat "$TMP/backup5-4.json" "$TMP/backup5-4.json.err" >&2
  fail "用例 5 第 4 次备份（--prune 2）失败"
fi
assert_json_ok "$TMP/backup5-4.json" "用例 5 第 4 次备份 JSON 不是 ok"
ARCHIVE_COUNT="$(find "$OUT5" -maxdepth 1 -type f -name 'dcode-data-*.tar.gz' | wc -l | tr -d ' ')"
MANIFEST_COUNT="$(find "$OUT5" -maxdepth 1 -type f -name 'dcode-data-*.tar.gz.manifest.json' | wc -l | tr -d ' ')"
[ "$ARCHIVE_COUNT" = "2" ] || {
  ls -la "$OUT5" >&2
  fail "用例 5 归档数量应为 2，实际 $ARCHIVE_COUNT"
}
[ "$MANIFEST_COUNT" = "2" ] || {
  ls -la "$OUT5" >&2
  fail "用例 5 manifest 数量应为 2，实际 $MANIFEST_COUNT"
}
LAST_ARCHIVE="$(json_field "$TMP/backup5-4.json" archive)"
[ -f "$OUT5/$LAST_ARCHIVE" ] || fail "用例 5 最新归档被误删：$LAST_ARCHIVE"
for archive in "$OUT5"/dcode-data-*.tar.gz; do
  [ -f "$archive.manifest.json" ] || fail "用例 5 归档缺少配对 manifest：$archive"
done
pass "--prune 2 后保留 2 份归档与 2 份 manifest，最新备份保留"

echo "data tools 自测全部通过。"
