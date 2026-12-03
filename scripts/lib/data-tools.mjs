/**
 * dcode 数据备份/恢复共享工具。
 *
 * 仅被 scripts/backup-data.mjs 与 scripts/restore-data.mjs 使用：
 * - 路径/默认值、UTC 时间戳
 * - 文件遍历与 SHA-256
 * - 服务健康探测（运行中 / 端口被占用 / 未运行）
 * - 调用系统 tar、校验归档条目路径安全
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
export const DEFAULT_DATA_DIR = join(ROOT, "workbench", ".work", "zcode-data");
export const DEFAULT_BACKUP_DIR = join(ROOT, "workbench", ".work", "backups");
export const MANIFEST_SCHEMA_VERSION = 1;

export function readJsonFile(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return undefined;
  }
}

export function sha256File(path) {
  return new Promise((resolvePromise, reject) => {
    const hash = createHash("sha256");
    const stream = createReadStream(path);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolvePromise(hash.digest("hex")));
  });
}

/** 递归列出普通文件（跳过符号链接），返回 POSIX 相对路径与字节数。 */
export function listFiles(root) {
  const files = [];
  const walk = (dir, relDir) => {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
    );
    for (const entry of entries) {
      const absolute = join(dir, entry.name);
      const relative = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(absolute, relative);
      } else if (entry.isFile()) {
        files.push({ path: relative, absolute, bytes: statSync(absolute).size });
      }
    }
  };
  walk(root, "");
  return files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

export function toPosix(path) {
  return String(path).replace(/\\/g, "/");
}

export function formatBytes(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) return "?";
  if (value < 1024) return `${value} B`;
  const units = ["KiB", "MiB", "GiB", "TiB"];
  let size = value;
  let unit = -1;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[unit]}`;
}

/** UTC 时间戳：YYYYMMDD-HHmmssZ。 */
export function utcStamp(date = new Date()) {
  const iso = date.toISOString();
  return `${iso.slice(0, 10).replace(/-/g, "")}-${iso.slice(11, 19).replace(/:/g, "")}Z`;
}

function collectErrorCodes(error) {
  const codes = [];
  const seen = new Set();
  const stack = [error];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || typeof current !== "object" || seen.has(current)) continue;
    seen.add(current);
    if (typeof current.code === "string") codes.push(current.code);
    if (Array.isArray(current.errors)) stack.push(...current.errors);
    if (current.cause) stack.push(current.cause);
  }
  return codes;
}

/**
 * 探测 dcode Server 状态。
 * - running：返回 JSON 且带非空 version
 * - stopped：连接被拒绝（ECONNREFUSED）
 * - occupied：其他任何响应/超时/网络错误（按“端口被占用”处理，宁严勿松）
 */
export async function probeHealth(url, timeoutMs = 2500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    const text = await response.text();
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      body = undefined;
    }
    if (body && typeof body.version === "string" && body.version.trim().length > 0) {
      return {
        state: "running",
        url,
        httpStatus: response.status,
        version: body.version,
        detail: `HTTP ${response.status}，version ${body.version}`,
      };
    }
    return {
      state: "occupied",
      url,
      httpStatus: response.status,
      detail: `HTTP ${response.status}，响应不是带 version 的 dcode server-info`,
    };
  } catch (error) {
    const codes = collectErrorCodes(error);
    if (codes.includes("ECONNREFUSED")) {
      return { state: "stopped", url, detail: `连接被拒绝（${codes.join(", ")}）` };
    }
    if (error?.name === "AbortError" || error?.name === "TimeoutError") {
      return { state: "occupied", url, detail: `健康检查超时（${timeoutMs}ms）` };
    }
    return {
      state: "occupied",
      url,
      detail: `无法确认状态：${error?.message ?? String(error)}${
        codes.length > 0 ? `（${codes.join(", ")}）` : ""
      }`,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** 调用系统 tar；调用方负责传相对 -f 文件名与 cwd，避免 Windows 盘符被当作远程路径。 */
export function runTar(args, cwd, timeout = 600000) {
  return spawnSync("tar", args, {
    cwd,
    encoding: "utf8",
    timeout,
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
}

export function tailText(text, lines = 3) {
  const value = String(text ?? "").trim();
  if (!value) return "";
  return value.split(/\r?\n/).slice(-lines).join(" / ");
}

/** manifest 中的 POSIX 相对路径：禁止绝对路径、盘符、反斜杠、. / .. 段。 */
export function isSafeManifestPath(path) {
  if (typeof path !== "string" || path.length === 0) return false;
  if (path.includes("\\") || path.includes(":") || path.startsWith("/")) return false;
  if (/^[A-Za-z]:/.test(path)) return false;
  const parts = path.split("/");
  return parts.every((part) => part.length > 0 && part !== "." && part !== "..");
}

/**
 * 规范化 tar 列表中的条目；不安全时返回 null。
 * 根目录 "." / "./" 返回空字符串。
 */
export function normalizeTarEntry(entry) {
  let value = String(entry ?? "").replace(/\r$/, "");
  if (!value) return null;
  if (value === "." || value === "./") return "";
  const isDirectory = value.endsWith("/");
  if (value.startsWith("./")) value = value.slice(2);
  if (isDirectory) value = value.replace(/\/+$/, "");
  if (!value) return "";
  if (value.includes("\\") || value.includes(":") || value.startsWith("/")) return null;
  const parts = value.split("/");
  if (parts.some((part) => part.length === 0 || part === "." || part === "..")) return null;
  return value;
}

/** 从 dcode-ui 构建清单与核心来源文件读取版本信息；缺失字段为 null。 */
export function readSourceInfo() {
  const version = readJsonFile(
    join(ROOT, "workbench", ".work", "zcode", "apps", "dcode-ui", "dist", "version.json"),
  );
  const source = readJsonFile(join(ROOT, "workbench", ".work", "zcode", ".dcode-source.json"));
  const text = (value) => (typeof value === "string" && value.length > 0 ? value : null);
  return {
    uiVersion: text(version?.version),
    uiCommit: text(version?.gitCommit),
    coreVersion: text(version?.coreVersion),
    coreCommit: text(version?.coreCommit) ?? text(source?.commit),
  };
}
