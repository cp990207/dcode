#!/usr/bin/env node
/**
 * dcode 数据恢复：校验 manifest/归档哈希与文件哈希，安全备份当前数据后原子换入。
 *
 * 用法：
 *   bash scripts/restore-data.sh <archive> [--data DIR] [--yes] [--port N]
 *                                 [--health-url URL] [--force] [--json]
 *
 * 安全策略：
 * - manifest 必须存在且 schemaVersion/归档 SHA-256/逐文件哈希与字节数全部匹配
 * - 拒绝绝对路径、盘符、反斜杠与 .. 路径穿越
 * - 恢复前对当前数据目录做 pre-restore 备份；失败即中止
 * - 当前数据目录改名为 <data>.before-restore-<UTC> 保留，不删除
 */
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { createInterface } from "node:readline/promises";
import {
  DEFAULT_DATA_DIR,
  MANIFEST_SCHEMA_VERSION,
  ROOT,
  formatBytes,
  isSafeManifestPath,
  normalizeTarEntry,
  probeHealth,
  runTar,
  sha256File,
  tailText,
  toPosix,
  utcStamp,
} from "./lib/data-tools.mjs";

const JSON_OUT = process.argv.includes("--json");
const warnings = [];
const USAGE = `用法：bash scripts/restore-data.sh <archive> [选项]

  <archive>         要恢复的 dcode-data-*.tar.gz
  --data DIR        目标数据目录（默认 workbench/.work/zcode-data）
  --yes             跳过交互确认
  --port N          健康检查端口（默认 3030）
  --health-url URL  直接指定 server-info URL（优先于 --port）
  --force           服务运行中/端口被占用时仍尝试恢复（会输出警告）
  --json            输出机器可读 JSON
`;

function finish(result, lines = []) {
  const output = {
    tool: "restore-data",
    generatedAt: new Date().toISOString(),
    ...result,
  };
  if (JSON_OUT) {
    console.log(JSON.stringify(output, null, 2));
  } else {
    console.log(`dcode restore — ${output.generatedAt}`);
    for (const line of lines) console.log(line);
    if (!output.ok) console.log(`[FAIL] ${output.error ?? "未知错误"}`);
    for (const warning of output.warnings ?? []) console.log(`[WARN] ${warning}`);
    console.log(`\n结果：${output.ok ? "PASS" : "FAIL"}`);
  }
  process.exitCode = output.ok ? 0 : 1;
}

function parseOptions(argv) {
  const opts = {
    archive: "",
    data: DEFAULT_DATA_DIR,
    yes: false,
    port: 3030,
    healthUrl: "",
    force: false,
  };
  const valueOptions = ["--data", "--port", "--health-url"];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      console.log(USAGE);
      process.exit(0);
    }
    if (arg === "--json") continue;
    if (arg === "--yes" || arg === "-y") {
      opts.yes = true;
      continue;
    }
    if (arg === "--force") {
      opts.force = true;
      continue;
    }
    if (!valueOptions.includes(arg)) {
      if (arg.startsWith("--")) throw new Error(`未知参数：${arg}`);
      if (opts.archive) throw new Error(`只能指定一个归档：已指定 ${opts.archive}，又收到 ${arg}`);
      opts.archive = arg;
      continue;
    }
    const value = argv[i + 1];
    if (value === undefined) throw new Error(`参数 ${arg} 缺少值`);
    i += 1;
    if (arg === "--data") opts.data = value;
    else if (arg === "--port") opts.port = Number(value);
    else if (arg === "--health-url") opts.healthUrl = value;
  }
  if (!opts.archive) throw new Error("缺少归档路径（用法：bash scripts/restore-data.sh <archive> [--yes]）");
  if (!Number.isInteger(opts.port) || opts.port < 1 || opts.port > 65535) {
    throw new Error(`--port 无效：${opts.port}`);
  }
  return opts;
}

function uniquePath(base) {
  if (!existsSync(base)) return base;
  for (let index = 1; ; index += 1) {
    const candidate = `${base}-${index}`;
    if (!existsSync(candidate)) return candidate;
  }
}

function isWithin(root, target) {
  const rel = relative(root, target);
  return rel.length > 0 && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

function validateManifest(manifest, archiveName, archiveStats) {
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    throw new Error("manifest 不是 JSON 对象");
  }
  if (manifest.schemaVersion !== MANIFEST_SCHEMA_VERSION) {
    throw new Error(`不支持的 manifest schemaVersion：${String(manifest.schemaVersion)}（期望 ${MANIFEST_SCHEMA_VERSION}）`);
  }
  const archiveNameMatches = manifest.archive === archiveName;
  if (!Number.isInteger(manifest.archiveBytes) || manifest.archiveBytes !== archiveStats.size) {
    throw new Error(`归档字节数不匹配：manifest ${String(manifest.archiveBytes)}，实际 ${archiveStats.size}`);
  }
  if (typeof manifest.archiveSha256 !== "string" || !/^[0-9a-f]{64}$/i.test(manifest.archiveSha256)) {
    throw new Error("manifest.archiveSha256 缺失或格式错误");
  }
  if (!Array.isArray(manifest.files)) throw new Error("manifest.files 缺失或不是数组");

  const seen = new Set();
  let totalBytes = 0;
  for (const file of manifest.files) {
    if (!file || typeof file.path !== "string" || !isSafeManifestPath(file.path)) {
      throw new Error(`manifest 包含不安全路径：${String(file?.path)}`);
    }
    if (seen.has(file.path)) throw new Error(`manifest 包含重复路径：${file.path}`);
    seen.add(file.path);
    if (!Number.isInteger(file.bytes) || file.bytes < 0) {
      throw new Error(`manifest 文件字节数无效：${file.path}`);
    }
    if (typeof file.sha256 !== "string" || !/^[0-9a-f]{64}$/i.test(file.sha256)) {
      throw new Error(`manifest 文件 SHA-256 无效：${file.path}`);
    }
    totalBytes += file.bytes;
  }
  if (manifest.fileCount !== manifest.files.length) {
    throw new Error(`manifest.fileCount（${String(manifest.fileCount)}）与 files 数量（${manifest.files.length}）不一致`);
  }
  if (manifest.totalBytes !== totalBytes) {
    throw new Error(`manifest.totalBytes（${String(manifest.totalBytes)}）与逐文件合计（${totalBytes}）不一致`);
  }
  return { totalBytes, archiveNameMatches };
}

function printPlan(archivePath, manifestPath, dataDir, files, totalBytes) {
  const hasData = existsSync(dataDir);
  console.log("dcode restore 计划：");
  console.log(`  归档：${archivePath}`);
  console.log(`  清单：${manifestPath}（schema ${MANIFEST_SCHEMA_VERSION}，${files.length} 个文件 / ${formatBytes(totalBytes)}）`);
  console.log(`  数据目录：${dataDir}${hasData ? "" : "（当前不存在，将新建）"}`);
  console.log(
    hasData
      ? `  恢复前：备份当前数据到 ${dirname(archivePath)}（标记 pre-restore）`
      : "  恢复前：当前数据目录不存在，跳过 pre-restore 备份",
  );
  console.log(
    hasData
      ? `  当前数据：改名保留为 ${dataDir}.before-restore-<UTC>（不删除）`
      : "  当前数据：无（不创建旧目录）",
  );
}

async function confirmRestore() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise((resolveAnswer) => {
    let settled = false;
    const settle = (value) => {
      if (settled) return;
      settled = true;
      resolveAnswer(value);
    };
    // stdin 被关闭/EOF 时 question 可能永不 resolve，用 close 事件兜底为空答案。
    rl.once("close", () => settle(""));
    rl.question("输入 yes 继续：").then(settle, () => settle(""));
  });
  rl.close();
  if (String(answer ?? "").trim().toLowerCase() !== "yes") {
    throw new Error("已取消（未输入 yes）");
  }
}

function runPreRestoreBackup(opts, dataDir, archiveDir) {
  const script = join(ROOT, "scripts", "backup-data.mjs");
  const backupArgs = [
    script,
    "--data",
    dataDir,
    "--out",
    archiveDir,
    "--label",
    "pre-restore",
    "--no-prune",
    "--json",
  ];
  if (opts.healthUrl) backupArgs.push("--health-url", opts.healthUrl);
  else backupArgs.push("--port", String(opts.port));
  if (opts.force) backupArgs.push("--force");

  const result = spawnSync(process.execPath, backupArgs, {
    cwd: ROOT,
    encoding: "utf8",
    timeout: 600000,
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
  let parsed;
  try {
    parsed = JSON.parse(result.stdout);
  } catch {
    parsed = undefined;
  }
  if (result.error || result.status !== 0 || !parsed?.ok) {
    const detail =
      parsed?.error ||
      tailText(result.stderr) ||
      tailText(result.stdout) ||
      `备份脚本退出码 ${String(result.status)}`;
    throw new Error(`pre-restore 备份失败，已中止恢复：${detail}`);
  }
  const backupPath = join(archiveDir, parsed.archive);
  if (!existsSync(backupPath)) {
    throw new Error(`pre-restore 备份清单存在但归档缺失：${backupPath}`);
  }
  return {
    archive: parsed.archive,
    manifest: parsed.manifest,
    archivePath: backupPath,
  };
}

async function main() {
  const opts = parseOptions(process.argv.slice(2));
  const archivePath = resolve(opts.archive);
  const archiveName = basename(archivePath);
  const archiveDir = dirname(archivePath);
  // 兼容两种 manifest 命名：<archive>.manifest.json（本工具）与 <archive去掉.tar.gz>.manifest.json。
  const appendedManifest = `${archivePath}.manifest.json`;
  const withoutTarGz = archivePath.replace(/\.tar\.gz$/i, "");
  const replacedManifest =
    withoutTarGz === archivePath ? appendedManifest : `${withoutTarGz}.manifest.json`;
  const manifestPath = existsSync(appendedManifest)
    ? appendedManifest
    : existsSync(replacedManifest)
      ? replacedManifest
      : appendedManifest;
  const dataDir = resolve(opts.data);
  const healthUrl = opts.healthUrl || `http://127.0.0.1:${opts.port}/api/server-info`;

  if (!existsSync(archivePath)) throw new Error(`归档不存在：${archivePath}`);
  if (!statSync(archivePath).isFile()) throw new Error(`归档不是文件：${archivePath}`);
  if (!existsSync(manifestPath)) throw new Error(`缺少 manifest：${manifestPath}`);

  const health = await probeHealth(healthUrl);
  const healthLabel =
    health.state === "running" ? "dcode 正在运行" : health.state === "occupied" ? "健康检查端口被占用" : "未运行";
  if (health.state !== "stopped") {
    if (!opts.force) {
      throw new Error(`${healthLabel}（${health.detail}），拒绝恢复；请先停止服务（--force 会告警但仍可能失败）`);
    }
    warnings.push(`--force：${healthLabel}，恢复可能导致数据不一致（${health.detail}）`);
  }

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (error) {
    throw new Error(`manifest 不是合法 JSON：${error.message}`);
  }
  const archiveStats = statSync(archivePath);
  const { totalBytes, archiveNameMatches } = validateManifest(manifest, archiveName, archiveStats);
  if (!archiveNameMatches) {
    warnings.push(
      `manifest.archive（${String(manifest.archive)}）与归档文件名（${archiveName}）不一致，继续按 SHA-256/逐文件哈希校验`,
    );
  }
  const actualArchiveSha = await sha256File(archivePath);
  if (actualArchiveSha.toLowerCase() !== manifest.archiveSha256.toLowerCase()) {
    throw new Error(
      `归档 SHA-256 不匹配：期望 ${manifest.archiveSha256.slice(0, 12)}…，实际 ${actualArchiveSha.slice(0, 12)}…（归档损坏或被篡改）`,
    );
  }

  // 解压前先检查 tar 条目，拒绝绝对路径、盘符与 .. 穿越。
  // GNU tar escapes non-ASCII bytes by default when stdout is a pipe. Ask for
  // literal names so the safety check sees the same UTF-8 paths as the manifest.
  const listResult = runTar(["--quoting-style=literal", "-tzf", archiveName], archiveDir);
  if (listResult.error) throw new Error(`无法执行系统 tar：${listResult.error.message}`);
  if (listResult.status !== 0) {
    throw new Error(`无法读取归档条目：${tailText(listResult.stderr) || `退出码 ${listResult.status}`}`);
  }
  const tarEntries = String(listResult.stdout)
    .split(/\r?\n/)
    .filter((entry) => entry.length > 0);
  if (tarEntries.length === 0) throw new Error("归档为空");
  for (const entry of tarEntries) {
    if (normalizeTarEntry(entry) === null) {
      throw new Error(`归档包含不安全路径，拒绝恢复：${entry}`);
    }
  }

  if (!JSON_OUT) printPlan(archivePath, manifestPath, dataDir, manifest.files, totalBytes);
  if (!opts.yes) {
    if (JSON_OUT) throw new Error("需要 --yes 确认后才会恢复");
    await confirmRestore();
  }

  if (existsSync(dataDir) && !statSync(dataDir).isDirectory()) {
    throw new Error(`目标数据路径已存在但不是目录：${dataDir}`);
  }

  const dataParent = dirname(dataDir);
  mkdirSync(dataParent, { recursive: true });
  let staging = mkdtempSync(join(dataParent, ".dcode-restore-"));
  let preserveStaging = false;
  const extractDir = join(staging, "data");
  mkdirSync(extractDir);

  try {
    const extractResult = runTar(["-xzf", archiveName, "-C", toPosix(extractDir)], archiveDir);
    if (extractResult.error) throw new Error(`无法执行系统 tar：${extractResult.error.message}`);
    if (extractResult.status !== 0) {
      throw new Error(`解压失败：${tailText(extractResult.stderr) || `退出码 ${extractResult.status}`}`);
    }

    for (const file of manifest.files) {
      const absolute = resolve(extractDir, file.path);
      if (!isWithin(extractDir, absolute)) {
        throw new Error(`解压路径越界：${file.path}`);
      }
      if (!existsSync(absolute)) throw new Error(`归档缺少文件：${file.path}`);
      const stats = lstatSync(absolute);
      if (!stats.isFile()) throw new Error(`归档条目不是普通文件：${file.path}`);
      if (stats.size !== file.bytes) {
        throw new Error(`文件字节数不匹配：${file.path}（期望 ${file.bytes}，实际 ${stats.size}）`);
      }
      const actual = await sha256File(absolute);
      if (actual.toLowerCase() !== file.sha256.toLowerCase()) {
        throw new Error(`文件 SHA-256 不匹配：${file.path}`);
      }
    }

    let preRestoreBackup = null;
    if (existsSync(dataDir)) {
      try {
        preRestoreBackup = runPreRestoreBackup(opts, dataDir, archiveDir);
      } catch (error) {
        rmSync(staging, { recursive: true, force: true });
        throw error;
      }
    } else {
      warnings.push("当前数据目录不存在，跳过 pre-restore 备份");
    }

    let beforeRestoreDir = null;
    if (existsSync(dataDir)) {
      beforeRestoreDir = uniquePath(join(dataParent, `${basename(dataDir)}.before-restore-${utcStamp()}`));
      renameSync(dataDir, beforeRestoreDir);
    }

    try {
      renameSync(extractDir, dataDir);
    } catch (error) {
      let rollbackNote = "";
      if (beforeRestoreDir) {
        try {
          renameSync(beforeRestoreDir, dataDir);
          rollbackNote = "，已回滚到原目录";
          rmSync(staging, { recursive: true, force: true });
        } catch (rollbackError) {
          preserveStaging = true;
          rollbackNote = `，回滚失败（旧数据保留在 ${beforeRestoreDir}，新数据暂存在 ${extractDir}）：${rollbackError.message}`;
        }
      } else {
        rmSync(staging, { recursive: true, force: true });
      }
      throw new Error(`无法将新数据移入 ${dataDir}：${error.message}${rollbackNote}`);
    }
    try {
      rmSync(staging, { recursive: true, force: true });
    } catch (error) {
      warnings.push(`清理临时目录失败（可手动删除）：${extractDir}（${error.message}）`);
    }

    const lines = [
      `[OK]   服务状态  ${healthLabel}（${health.detail}）`,
      `[OK]   归档校验  ${archiveName}（sha256 ${actualArchiveSha.slice(0, 12)}…）`,
      `[OK]   文件校验  ${manifest.files.length} 个文件 / ${formatBytes(totalBytes)}`,
      `[OK]   恢复前备份 ${preRestoreBackup ? preRestoreBackup.archivePath : "已跳过（原数据目录不存在）"}`,
      `[OK]   数据目录  ${dataDir}`,
      `[OK]   旧数据    ${beforeRestoreDir ?? "无（原目录不存在）"}`,
    ];
    finish(
      {
        ok: true,
        archive: archiveName,
        archivePath,
        manifest: basename(manifestPath),
        manifestPath,
        dataDir,
        schemaVersion: manifest.schemaVersion,
        fileCount: manifest.files.length,
        totalBytes,
        archiveSha256: actualArchiveSha,
        health,
        forced: opts.force,
        preRestoreBackup,
        beforeRestoreDir,
        warnings,
      },
      lines,
    );
  } catch (error) {
    // 仅清理仍在 staging 内的解压副本；回滚失败时保留现场，已换入的 dataDir 不受影响。
    if (!preserveStaging && staging && existsSync(staging)) {
      try {
        rmSync(staging, { recursive: true, force: true });
      } catch {
        // 保留现场，错误信息中已包含路径。
      }
    }
    throw error;
  }
}

main().catch((error) => {
  finish({ ok: false, error: error.message, warnings });
});
