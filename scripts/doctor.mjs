#!/usr/bin/env node
/**
 * dcode 环境体检：静态检查运行所需条件，不启动服务。
 *
 * 用法：
 *   bash scripts/doctor.sh
 *   bash scripts/doctor.sh --json
 *   bash scripts/doctor.sh --deep          # 额外跑核心边界校验（约 30s）
 *   bash scripts/doctor.sh --work DIR --data DIR --workspace DIR --port 3030
 */
import { execSync, spawnSync } from "node:child_process";
import { constants as fsConstants } from "node:fs";
import {
  accessSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const has = (name) => args.includes(name);

const WORK = resolve(option("--work", join(ROOT, "workbench", ".work", "zcode")));
const DATA = resolve(option("--data", join(ROOT, "workbench", ".work", "zcode-data")));
const WORKSPACE = resolve(option("--workspace", join(ROOT, "workbench", ".work", "workspace")));
const PORT = Number(option("--port", "3030"));
const RUNTIME_HOST = resolve(
  option(
    "--runtime-host",
    process.env.ZCODE_RUNTIME_HOST_PATH ??
      "D:/Program Files/ZCode/resources/tools/runtime-host/zcode-runtime-host.exe",
  ),
);
const JSON_OUT = has("--json");
const DEEP = has("--deep");

const checks = [];
function add(id, label, status, detail) {
  checks.push({ id, label, status, detail });
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return undefined;
  }
}

function writable(dir) {
  try {
    accessSync(dir, fsConstants.W_OK);
    const probe = join(dir, `.dcode-doctor-${process.pid}.tmp`);
    writeFileSync(probe, "ok");
    rmSync(probe, { force: true });
    return true;
  } catch {
    return false;
  }
}

function short(value) {
  return typeof value === "string" && value.length > 12 ? value.slice(0, 12) : value;
}

function run(command, commandArgs, timeout = 15000) {
  return spawnSync(command, commandArgs, {
    cwd: ROOT,
    encoding: "utf8",
    timeout,
  });
}

function runShell(command, timeout = 15000, cwd = ROOT) {
  try {
    return { status: 0, stdout: execSync(command, { cwd, encoding: "utf8", timeout }) };
  } catch (error) {
    return {
      status: typeof error.status === "number" ? error.status : 1,
      stdout: error.stdout ?? "",
      stderr: error.stderr ?? "",
    };
  }
}

async function checkPort(port) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/server-info`, {
      cache: "no-store",
      signal: controller.signal,
    });
    const body = response.ok ? await response.json().catch(() => undefined) : undefined;
    if (response.ok && body?.version) {
      return { status: "ok", detail: `已被 dcode Server 使用（version ${body.version}）` };
    }
    return { status: "warn", detail: `端口被其他服务占用（HTTP ${response.status}）` };
  } catch (error) {
    if (error?.name === "AbortError") {
      return { status: "warn", detail: `探测超时（${port}）` };
    }
    return { status: "ok", detail: `空闲（${port}）` };
  } finally {
    clearTimeout(timer);
  }
}

const nodeMajor = Number(process.versions.node.split(".")[0]);
add(
  "node",
  "Node 版本",
  nodeMajor >= 24 ? "ok" : "fail",
  `${process.version}${nodeMajor >= 24 ? "" : "（需要 ≥ 24）"}`,
);

// Query inside the work copy so corepack resolves packageManager (pnpm@10.33.2) rather than root's default.
const pnpm = runShell("pnpm -v", 15000, existsSync(WORK) ? WORK : ROOT);
const pnpmVersion = pnpm.status === 0 ? pnpm.stdout.trim().split(/\r?\n/).pop() : "";
add(
  "pnpm",
  "pnpm（工作副本）",
  pnpmVersion ? "ok" : "warn",
  pnpmVersion || "未找到（无法构建，但不影响已构建产物运行）",
);

add(
  "tools",
  "本地工具链",
  existsSync(join(ROOT, ".tools", "activate.sh")) ? "ok" : "warn",
  existsSync(join(ROOT, ".tools", "activate.sh"))
    ? ".tools/activate.sh 存在"
    : "缺少 .tools/activate.sh（使用全局 Node）",
);

const refs = ["zcode", "dsh", "zcode-plugins", "cordis"];
const missingRefs = refs.filter((name) => !existsSync(join(ROOT, "references", name)));
add(
  "references",
  "参考源码",
  missingRefs.length === 0 ? "ok" : "fail",
  missingRefs.length === 0 ? "4 个参考目录齐全" : `缺少：${missingRefs.join(", ")}`,
);

const lockPath = join(ROOT, "references", "LOCK.md");
const lockText = existsSync(lockPath) ? readFileSync(lockPath, "utf8") : "";
add(
  "lock",
  "参考版本锁",
  lockText.includes("zcode") ? "ok" : "fail",
  lockText ? "references/LOCK.md 可读" : "缺少 references/LOCK.md",
);

add(
  "workcopy",
  "ZCode 工作副本",
  existsSync(join(WORK, "packages", "server")) ? "ok" : "fail",
  existsSync(join(WORK, "packages", "server")) ? WORK : `缺少 ${WORK}`,
);

const source = readJson(join(WORK, ".dcode-source.json"));
const commit = source?.commit ?? "";
const lockMatch = commit && new RegExp("`zcode`[^\\n]*`" + short(commit) + "`").test(lockText);
add(
  "commit",
  "工作副本 commit",
  lockMatch ? "ok" : "fail",
  commit ? `${short(commit)}${lockMatch ? "（与 LOCK 一致）" : "（与 LOCK 不一致）"}` : "缺少 .dcode-source.json",
);

const serverDist = join(WORK, "packages", "server", "dist", "entry-http.js");
add(
  "server-dist",
  "ZCode Server 构建",
  existsSync(serverDist) ? "ok" : "fail",
  existsSync(serverDist) ? "packages/server/dist/entry-http.js 存在" : "缺少 entry-http.js（先构建 Server）",
);

const cliDist = join(WORK, "apps", "zcode-cli", "packages", "cli", "dist", "zcode.cjs");
add(
  "cli-dist",
  "ZCode CLI 构建",
  existsSync(cliDist) ? "ok" : "warn",
  existsSync(cliDist) ? "CLI dist 存在" : "缺少 CLI dist（Windows 下可能回退到 tsx shim）",
);

const dist = join(WORK, "apps", "dcode-ui", "dist");
const indexHtml = join(dist, "index.html");
const versionPath = join(dist, "version.json");
const uiVersion = readJson(versionPath);
add(
  "ui-dist",
  "dcode UI 构建",
  existsSync(indexHtml) ? "ok" : "fail",
  existsSync(indexHtml) ? "dist/index.html 存在" : "缺少 dist/index.html（运行 build-dcode-ui.sh）",
);

add(
  "ui-version",
  "运行版本清单",
  uiVersion?.version && uiVersion?.gitCommit ? "ok" : "warn",
  uiVersion?.version
    ? `v${uiVersion.version} @ ${short(uiVersion.gitCommit)}`
    : "缺少 dist/version.json（重新构建 UI）",
);

if (uiVersion?.coreCommit && commit && uiVersion.coreCommit !== commit) {
  add(
    "ui-core-match",
    "UI/核心版本一致",
    "warn",
    `UI 构建核心 ${short(uiVersion.coreCommit)} ≠ 当前工作副本 ${short(commit)}`,
  );
} else if (uiVersion?.coreCommit && commit) {
  add("ui-core-match", "UI/核心版本一致", "ok", "UI 与工作副本核心 commit 一致");
}

const head = run("git", ["-C", ROOT, "rev-parse", "HEAD"]);
const currentHead = head.status === 0 ? head.stdout.trim() : "";
if (uiVersion?.gitCommit && currentHead && uiVersion.gitCommit !== currentHead) {
  add(
    "ui-head-match",
    "UI 对应当前提交",
    "warn",
    `UI 构建 ${short(uiVersion.gitCommit)} ≠ HEAD ${short(currentHead)}（改动后未重新构建？）`,
  );
} else if (uiVersion?.gitCommit && currentHead) {
  add("ui-head-match", "UI 对应当前提交", "ok", "UI 构建 commit 与 HEAD 一致");
}

add(
  "runtime-host",
  "Runtime host",
  existsSync(RUNTIME_HOST) ? "ok" : "fail",
  existsSync(RUNTIME_HOST) ? RUNTIME_HOST : `缺少 ${RUNTIME_HOST}`,
);

try {
  mkdirSync(DATA, { recursive: true });
  add("data-dir", "数据目录可写", writable(DATA) ? "ok" : "fail", DATA);
} catch (error) {
  add("data-dir", "数据目录可写", "fail", `${DATA}（${error.message}）`);
}

const providerConfig = join(DATA, ".zcode", "v2", "provider_config.json");
const provider = existsSync(providerConfig) ? readJson(providerConfig) : undefined;
add(
  "provider-config",
  "Provider 配置",
  !existsSync(providerConfig) ? "warn" : provider ? "ok" : "fail",
  !existsSync(providerConfig)
    ? "未找到 provider_config.json（可先使用 mock）"
    : provider
      ? `已配置（${statSync(providerConfig).size} bytes；不回显 Key）`
      : "provider_config.json 不是合法 JSON",
);

try {
  mkdirSync(WORKSPACE, { recursive: true });
  add("workspace", "工作区可写", writable(WORKSPACE) ? "ok" : "fail", WORKSPACE);
} catch (error) {
  add("workspace", "工作区可写", "fail", `${WORKSPACE}（${error.message}）`);
}

const port = await checkPort(PORT);
add("port", `端口 ${PORT}`, port.status, port.detail);

const gitStatus = run("git", ["-C", ROOT, "status", "--porcelain"]);
const dirty = gitStatus.status === 0 && gitStatus.stdout.trim().length > 0;
add(
  "git",
  "Git 工作区",
  dirty ? "warn" : "ok",
  dirty ? "有未提交改动（开发中正常）" : "干净",
);

if (DEEP) {
  const boundary = spawnSync("bash", [join(ROOT, "scripts", "verify-core-boundary.sh")], {
    cwd: ROOT,
    encoding: "utf8",
    timeout: 180000,
  });
  add(
    "core-boundary",
    "核心边界（deep）",
    boundary.status === 0 ? "ok" : "fail",
    boundary.status === 0
      ? "工作副本核心源码与参考快照一致"
      : (boundary.stderr || boundary.stdout || "校验失败").trim().split("\n").slice(-3).join(" / "),
  );
}

const summary = {
  ok: checks.filter((check) => check.status === "ok").length,
  warn: checks.filter((check) => check.status === "warn").length,
  fail: checks.filter((check) => check.status === "fail").length,
};
const passed = summary.fail === 0;

if (JSON_OUT) {
  console.log(
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        root: ROOT,
        passed,
        summary,
        checks,
      },
      null,
      2,
    ),
  );
} else {
  console.log(`dcode doctor — ${new Date().toISOString()}`);
  for (const check of checks) {
    const tag = check.status === "ok" ? "[OK]  " : check.status === "warn" ? "[WARN]" : "[FAIL]";
    console.log(`${tag} ${check.label.padEnd(18, " ")} ${check.detail}`);
  }
  console.log(
    `\n结果：${passed ? "PASS" : "FAIL"}（${summary.ok} OK / ${summary.warn} WARN / ${summary.fail} FAIL）`,
  );
}

process.exitCode = passed ? 0 : 1;
