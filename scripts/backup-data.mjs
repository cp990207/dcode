#!/usr/bin/env node
/**
 * dcode 数据备份。
 *
 * 用法：
 *   bash scripts/backup-data.sh [--data DIR] [--out DIR] [--port N]
 *                               [--health-url URL] [--force] [--prune N] [--json]
 *
 * 产物：dcode-data-YYYYMMDD-HHmmssZ.tar.gz 与 <归档>.manifest.json。
 * manifest 只记录文件相对路径、字节数与 SHA-256，不读取/打印文件内容。
 */
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import {
  DEFAULT_BACKUP_DIR,
  DEFAULT_DATA_DIR,
  MANIFEST_SCHEMA_VERSION,
  formatBytes,
  listFiles,
  probeHealth,
  readSourceInfo,
  runTar,
  sha256File,
  tailText,
  toPosix,
  utcStamp,
} from "./lib/data-tools.mjs";

const JSON_OUT = process.argv.includes("--json");
const warnings = [];
const USAGE = `用法：bash scripts/backup-data.sh [选项]

  --data DIR        数据目录（默认 workbench/.work/zcode-data）
  --out DIR         备份目录（默认 workbench/.work/backups）
  --port N          健康检查端口（默认 3030）
  --health-url URL  直接指定 server-info URL（优先于 --port）
  --force           服务运行中/端口被占用时仍执行备份（可能不一致）
  --prune N         仅保留最近 N 份备份（默认 10）
  --no-prune        不清理旧备份（restore 的 pre-restore 备份使用）
  --json            输出机器可读 JSON
`;

function finish(result, lines = []) {
  const output = {
    tool: "backup-data",
    generatedAt: new Date().toISOString(),
    ...result,
  };
  if (JSON_OUT) {
    console.log(JSON.stringify(output, null, 2));
  } else {
    console.log(`dcode backup — ${output.generatedAt}`);
    for (const line of lines) console.log(line);
    if (!output.ok) console.log(`[FAIL] ${output.error ?? "未知错误"}`);
    for (const warning of output.warnings ?? []) console.log(`[WARN] ${warning}`);
    console.log(`\n结果：${output.ok ? "PASS" : "FAIL"}`);
  }
  process.exitCode = output.ok ? 0 : 1;
}

function parseOptions(argv) {
  const opts = {
    data: DEFAULT_DATA_DIR,
    out: DEFAULT_BACKUP_DIR,
    port: 3030,
    healthUrl: "",
    force: false,
    prune: 10,
    noPrune: false,
    label: "",
  };
  const valueOptions = ["--data", "--out", "--port", "--health-url", "--prune", "--label"];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      console.log(USAGE);
      process.exit(0);
    }
    if (arg === "--json") continue;
    if (arg === "--force") {
      opts.force = true;
      continue;
    }
    if (arg === "--no-prune") {
      opts.noPrune = true;
      continue;
    }
    if (!valueOptions.includes(arg)) throw new Error(`未知参数：${arg}`);
    const value = argv[i + 1];
    if (value === undefined) throw new Error(`参数 ${arg} 缺少值`);
    i += 1;
    if (arg === "--data") opts.data = value;
    else if (arg === "--out") opts.out = value;
    else if (arg === "--port") opts.port = Number(value);
    else if (arg === "--health-url") opts.healthUrl = value;
    else if (arg === "--prune") opts.prune = Number(value);
    else if (arg === "--label") opts.label = value;
  }
  if (!Number.isInteger(opts.port) || opts.port < 1 || opts.port > 65535) {
    throw new Error(`--port 无效：${opts.port}`);
  }
  if (!Number.isInteger(opts.prune) || opts.prune < 1) {
    throw new Error(`--prune 必须是 >= 1 的整数：${opts.prune}`);
  }
  opts.label = String(opts.label)
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return opts;
}

function backupSortKey(name) {
  const match = /^dcode-data-(\d{8}-\d{6}Z)(?:-(.*))?\.tar\.gz$/i.exec(name);
  if (!match) return name;
  const sequence = /-(\d+)$/.exec(match[2] ?? "");
  return `${match[1]}|${String(sequence ? Number(sequence[1]) : 0).padStart(9, "0")}|${name}`;
}

function pruneBackups(outDir, keep) {
  const entries = readdirSync(outDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /^dcode-data-.*\.tar\.gz$/.test(entry.name))
    .map((entry) => {
      const stats = statSync(join(outDir, entry.name));
      return { name: entry.name, mtimeMs: stats.mtimeMs, key: backupSortKey(entry.name) };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs || (a.key < b.key ? 1 : a.key > b.key ? -1 : 0));

  const removedArchives = [];
  const removedManifests = [];
  const errors = [];
  for (const entry of entries.slice(keep)) {
    const archivePath = join(outDir, entry.name);
    const manifestName = `${entry.name}.manifest.json`;
    const manifestPath = join(outDir, manifestName);
    try {
      rmSync(archivePath, { force: true });
      removedArchives.push(entry.name);
    } catch (error) {
      errors.push(`删除 ${entry.name} 失败：${error.message}`);
      continue;
    }
    if (existsSync(manifestPath)) {
      try {
        rmSync(manifestPath, { force: true });
        removedManifests.push(manifestName);
      } catch (error) {
        errors.push(`删除 ${manifestName} 失败：${error.message}`);
      }
    }
  }

  // 清理失去归档的孤儿 manifest，避免残留。
  for (const entry of readdirSync(outDir, { withFileTypes: true })) {
    if (!entry.isFile() || !/^dcode-data-.*\.tar\.gz\.manifest\.json$/.test(entry.name)) continue;
    const archiveName = entry.name.slice(0, -".manifest.json".length);
    if (existsSync(join(outDir, archiveName))) continue;
    try {
      rmSync(join(outDir, entry.name), { force: true });
      if (!removedManifests.includes(entry.name)) removedManifests.push(entry.name);
    } catch (error) {
      errors.push(`删除孤儿清单 ${entry.name} 失败：${error.message}`);
    }
  }

  return {
    keep,
    archiveCount: entries.length,
    keptArchives: entries.length - removedArchives.length,
    removedArchives,
    removedManifests,
    errors,
  };
}

async function main() {
  const opts = parseOptions(process.argv.slice(2));
  const dataDir = resolve(opts.data);
  const outDir = resolve(opts.out);
  const healthUrl = opts.healthUrl || `http://127.0.0.1:${opts.port}/api/server-info`;

  if (!existsSync(dataDir)) throw new Error(`数据目录不存在：${dataDir}`);
  if (!statSync(dataDir).isDirectory()) throw new Error(`数据目录不是目录：${dataDir}`);

  const health = await probeHealth(healthUrl);
  const healthLabel =
    health.state === "running" ? "dcode 正在运行" : health.state === "occupied" ? "健康检查端口被占用" : "未运行";
  if (health.state !== "stopped") {
    if (!opts.force) {
      throw new Error(`${healthLabel}（${health.detail}），拒绝备份；请先停止服务，或使用 --force 显式覆盖`);
    }
    warnings.push(`--force：${healthLabel}，运行中备份可能包含不一致的 SQLite/WAL 状态（${health.detail}）`);
  }

  mkdirSync(outDir, { recursive: true });

  const files = [];
  for (const file of listFiles(dataDir)) {
    files.push({ path: file.path, sha256: await sha256File(file.absolute), bytes: file.bytes });
  }
  const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0);

  const stamp = utcStamp();
  const stem = `dcode-data-${stamp}${opts.label ? `-${opts.label}` : ""}`;
  let archiveName = `${stem}.tar.gz`;
  for (let index = 1; ; index += 1) {
    const archivePath = join(outDir, archiveName);
    if (!existsSync(archivePath) && !existsSync(`${archivePath}.manifest.json`)) break;
    archiveName = `${stem}-${index}.tar.gz`;
  }
  const archivePath = join(outDir, archiveName);
  const manifestPath = `${archivePath}.manifest.json`;

  // cwd 放备份目录、-f 只传文件名：避免 Windows 盘符/中文路径被 GNU tar 误解析。
  const tarResult = runTar(["-czf", archiveName, "-C", toPosix(dataDir), "."], outDir);
  if (tarResult.error) throw new Error(`无法执行系统 tar：${tarResult.error.message}`);
  if (tarResult.status !== 0) {
    rmSync(archivePath, { force: true });
    throw new Error(`tar 打包失败：${tailText(tarResult.stderr) || `退出码 ${tarResult.status}`}`);
  }
  if (!existsSync(archivePath)) throw new Error(`tar 未生成归档：${archivePath}`);

  const archiveStats = statSync(archivePath);
  const archiveSha256 = await sha256File(archivePath);
  const source = readSourceInfo();
  const manifest = {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    archive: archiveName,
    archiveSha256,
    archiveBytes: archiveStats.size,
    fileCount: files.length,
    totalBytes,
    source,
    files,
  };
  if (opts.label) manifest.label = opts.label;
  try {
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  } catch (error) {
    rmSync(archivePath, { force: true });
    throw new Error(`写入 manifest 失败，已删除本次归档：${error.message}`);
  }

  let prune;
  if (opts.noPrune) {
    prune = {
      keep: null,
      skipped: true,
      archiveCount: null,
      keptArchives: null,
      removedArchives: [],
      removedManifests: [],
      errors: [],
    };
  } else {
    try {
      prune = pruneBackups(outDir, opts.prune);
      if (prune.errors.length > 0) warnings.push(...prune.errors);
    } catch (error) {
      prune = { keep: opts.prune, errors: [error.message] };
      warnings.push(`清理旧备份失败：${error.message}`);
    }
  }

  const lines = [
    `[OK]   数据目录  ${dataDir}（${files.length} 个文件 / ${formatBytes(totalBytes)}）`,
    `[OK]   服务状态  ${healthLabel}（${health.detail}）`,
    `[OK]   归档      ${archivePath}（${formatBytes(archiveStats.size)}，sha256 ${archiveSha256.slice(0, 12)}…）`,
    `[OK]   清单      ${manifestPath}`,
    opts.noPrune
      ? "[OK]   保留策略  已跳过（--no-prune）"
      : `[OK]   保留策略  最近 ${opts.prune} 份，清理 ${prune.removedArchives?.length ?? 0} 份旧归档`,
  ];
  finish(
    {
      ok: true,
      dataDir,
      outDir,
      archive: archiveName,
      archivePath,
      manifest: basename(manifestPath),
      manifestPath,
      archiveBytes: archiveStats.size,
      archiveSha256,
      fileCount: files.length,
      totalBytes,
      source,
      health,
      forced: opts.force,
      prune,
      warnings,
    },
    lines,
  );
}

main().catch((error) => {
  finish({ ok: false, error: error.message, warnings });
});
