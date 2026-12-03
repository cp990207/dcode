#!/usr/bin/env node
/**
 * 运行清单读写：
 *   node scripts/lib/run-manifest.mjs write --file FILE --pid N --port N --workspace DIR --data DIR --log FILE --work DIR --ui-dist DIR
 *   node scripts/lib/run-manifest.mjs read  --file FILE
 *   node scripts/lib/run-manifest.mjs clear --file FILE --pid N [--force]
 */
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const args = process.argv.slice(2);
const command = args[0];
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const file = option("--file", "");
if (!file) {
  console.error("缺少 --file");
  process.exit(2);
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return undefined;
  }
}

if (command === "write") {
  const work = resolve(option("--work", "workbench/.work/zcode"));
  const uiDist = resolve(option("--ui-dist", `${work}/apps/dcode-ui/dist`));
  const ui = readJson(`${uiDist}/version.json`);
  const core = readJson(`${work}/package.json`);
  const source = readJson(`${work}/.dcode-source.json`);
  const logFile = option("--log", "");
  const manifest = {
    schemaVersion: 1,
    pid: Number(option("--pid", "0")),
    jobPid: Number(option("--job-pid", "0")),
    port: Number(option("--port", "3030")),
    workspace: resolve(option("--workspace", "workbench/.work/workspace")),
    dataDir: resolve(option("--data", "workbench/.work/zcode-data")),
    logFile: logFile ? resolve(logFile) : null,
    startedAt: option("--started-at", new Date().toISOString()),
    ui: ui
      ? { version: ui.version, gitCommit: ui.gitCommit, gitBranch: ui.gitBranch, builtAt: ui.builtAt }
      : null,
    core: core
      ? {
          version: core.version,
          commit: source?.commit ?? null,
          source: source?.repo ? `${source.repo}@${source.branch ?? "unknown"}` : null,
        }
      : null,
  };
  mkdirSync(dirname(resolve(file)), { recursive: true });
  writeFileSync(resolve(file), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(JSON.stringify(manifest));
  process.exit(0);
}

if (command === "read") {
  const manifest = readJson(resolve(file));
  if (!manifest) {
    console.error(`运行清单不存在或不可读：${file}`);
    process.exit(1);
  }
  console.log(JSON.stringify(manifest, null, 2));
  process.exit(0);
}

if (command === "clear") {
  const path = resolve(file);
  if (!existsSync(path)) {
    process.exit(0);
  }
  const manifest = readJson(path);
  const pid = Number(option("--pid", "0"));
  if (!args.includes("--force") && manifest?.pid && pid && manifest.pid !== pid) {
    console.error(`运行清单 PID ${manifest.pid} 与参数 ${pid} 不一致，拒绝清理（--force 可覆盖）`);
    process.exit(1);
  }
  unlinkSync(path);
  console.log(`已清理运行清单：${path}`);
  process.exit(0);
}

console.error("用法：write|read|clear --file FILE ...");
process.exit(2);
