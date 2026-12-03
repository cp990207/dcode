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

# 写入运行版本清单：UI 构建信息 + 核心版本/commit，供设置页与健康检查追溯。
node - "$ROOT" "$WC" "$WC/apps/dcode-ui/dist" <<'NODE'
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

const ui = readJson(path.join(root, "workbench", "apps", "dcode-ui", "package.json"));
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
  phase: ui.dcode?.phase ?? "",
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
NODE

echo "UI built: $WC/apps/dcode-ui/dist"
