#!/usr/bin/env bash
# doctor 自测：正常环境 JSON 可解析、必需检查项齐全、缺失工作副本时退出非 0。
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

if ! bash "$ROOT/scripts/doctor.sh" --json > "$TMP/doctor.json" 2>"$TMP/doctor.err"; then
  echo "FAIL: 正常环境 doctor 未通过" >&2
  cat "$TMP/doctor.json" "$TMP/doctor.err" >&2
  exit 1
fi
if ! node -e '
  const fs = require("node:fs");
  const report = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  const required = ["node", "workcopy", "server-dist", "ui-dist", "runtime-host", "data-dir", "workspace", "port"];
  const ids = new Set(report.checks.map((check) => check.id));
  const missing = required.filter((id) => !ids.has(id));
  if (missing.length > 0) throw new Error(`缺少检查项：${missing.join(", ")}`);
  if (typeof report.summary.ok !== "number" || report.summary.fail !== 0) {
    throw new Error(`summary 异常：${JSON.stringify(report.summary)}`);
  }
' "$TMP/doctor.json"; then
  echo "FAIL: doctor JSON 结构不符合预期" >&2
  exit 1
fi
echo "PASS: 正常环境 JSON 与必需检查项"

if bash "$ROOT/scripts/doctor.sh" --work "$TMP/does-not-exist" > "$TMP/negative.txt" 2>&1; then
  echo "FAIL: 缺失工作副本时 doctor 应失败" >&2
  cat "$TMP/negative.txt" >&2
  exit 1
fi
if ! grep -q "FAIL" "$TMP/negative.txt"; then
  echo "FAIL: 负例输出缺少 FAIL" >&2
  cat "$TMP/negative.txt" >&2
  exit 1
fi
echo "PASS: 缺失工作副本时退出非 0 并给出 FAIL"

echo "doctor 自测全部通过。"
