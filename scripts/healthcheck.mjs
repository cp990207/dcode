#!/usr/bin/env node
/**
 * dcode 运行健康检查：验证 Server API、UI 静态产物、版本清单与核心版本一致。
 *
 * 用法：
 *   bash scripts/healthcheck.sh
 *   bash scripts/healthcheck.sh --base http://127.0.0.1:3030 --json
 *   bash scripts/healthcheck.sh --workspace D:/path/to/workspace
 *   bash scripts/healthcheck.sh --expect-ui-version 0.4.0
 */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const has = (name) => args.includes(name);

const BASE = option("--base", "http://127.0.0.1:3030").replace(/\/+$/, "");
const TIMEOUT = Number(option("--timeout", "5000"));
const WORK = resolve(option("--work", join(ROOT, "workbench", ".work", "zcode")));
const WORKSPACE = option("--workspace", "");
const EXPECT_UI_VERSION = option("--expect-ui-version", "");
const JSON_OUT = has("--json");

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

function short(value) {
  return typeof value === "string" && value.length > 12 ? value.slice(0, 12) : value;
}

function normalizePath(value) {
  return String(value ?? "")
    .replace(/\\/g, "/")
    .replace(/\/+$/, "")
    .toLowerCase();
}

async function request(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const response = await fetch(`${BASE}${path}`, {
      cache: "no-store",
      signal: controller.signal,
      ...options,
    });
    const text = await response.text();
    return { response, text };
  } finally {
    clearTimeout(timer);
  }
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

let serverInfo;
let uiVersion;
let fatal = false;

try {
  const { response, text } = await request("/api/server-info");
  const body = parseJson(text);
  if (!response.ok) {
    add("server-info", "server-info", "fail", `HTTP ${response.status}`);
    fatal = true;
  } else if (!body?.version) {
    add("server-info", "server-info", "fail", "响应缺少 version");
    fatal = true;
  } else {
    serverInfo = body;
    add(
      "server-info",
      "server-info",
      "ok",
      `version ${body.version} / protocol ${body.protocolVersion ?? "?"} / workspace ${
        Array.isArray(body.workspaces) ? body.workspaces.length : 0
      }`,
    );
  }
} catch (error) {
  add(
    "server-info",
    "server-info",
    "fail",
    `无法连接：${error?.name === "AbortError" ? `超时 ${TIMEOUT}ms` : error.message}`,
  );
  fatal = true;
}

if (!fatal) {
  try {
    const { response, text } = await request("/");
    if (!response.ok) {
      add("ui-index", "UI 首页", "fail", `HTTP ${response.status}`);
    } else if (!/text\/html/i.test(response.headers.get("content-type") ?? "")) {
      add("ui-index", "UI 首页", "fail", `Content-Type 非 HTML：${response.headers.get("content-type")}`);
    } else if (!text.includes('id="root"') && !text.includes("dcode")) {
      add("ui-index", "UI 首页", "fail", "HTML 中未找到 dcode/root");
    } else {
      add("ui-index", "UI 首页", "ok", `HTTP ${response.status}，${text.length} bytes`);
    }
  } catch (error) {
    add("ui-index", "UI 首页", "fail", error.message);
  }

  try {
    const { response, text } = await request("/version.json");
    const body = parseJson(text);
    if (!response.ok) {
      add("version-json", "运行版本清单", "fail", `HTTP ${response.status}（重新构建 UI）`);
    } else if (!body?.version || !body?.gitCommit) {
      add("version-json", "运行版本清单", "fail", "缺少 version/gitCommit（重新构建 UI）");
    } else {
      uiVersion = body;
      add(
        "version-json",
        "运行版本清单",
        "ok",
        `UI v${body.version} @ ${short(body.gitCommit)}，核心 ${short(body.coreCommit)}`,
      );
      if (EXPECT_UI_VERSION && body.version !== EXPECT_UI_VERSION) {
        add(
          "ui-version",
          "UI 版本期望",
          "fail",
          `期望 ${EXPECT_UI_VERSION}，实际 ${body.version}`,
        );
      }
    }
  } catch (error) {
    add("version-json", "运行版本清单", "fail", error.message);
  }

  const workPkg = readJson(join(WORK, "package.json"));
  const workSource = readJson(join(WORK, ".dcode-source.json"));
  if (!workPkg?.version || !workSource?.commit) {
    add("core-version", "核心版本一致", "warn", `无法读取 ${WORK} 的版本/来源`);
  } else {
    const problems = [];
    if (serverInfo?.version && serverInfo.version !== workPkg.version) {
      problems.push(`Server ${serverInfo.version} ≠ 工作副本 ${workPkg.version}`);
    }
    if (uiVersion?.coreVersion && uiVersion.coreVersion !== workPkg.version) {
      problems.push(`UI 核心 ${uiVersion.coreVersion} ≠ 工作副本 ${workPkg.version}`);
    }
    if (uiVersion?.coreCommit && uiVersion.coreCommit !== workSource.commit) {
      problems.push(`UI 核心 ${short(uiVersion.coreCommit)} ≠ 工作副本 ${short(workSource.commit)}`);
    }
    add(
      "core-version",
      "核心版本一致",
      problems.length === 0 ? "ok" : "fail",
      problems.length === 0
        ? `v${workPkg.version} @ ${short(workSource.commit)}`
        : problems.join("；"),
    );
  }

  if (WORKSPACE) {
    const paths = (serverInfo?.workspaces ?? []).map((item) => item.path);
    const matched = paths.some((path) => normalizePath(path) === normalizePath(WORKSPACE));
    add(
      "workspace",
      "目标 workspace",
      matched ? "ok" : "fail",
      matched ? WORKSPACE : `未找到；Server 返回：${paths.join(", ") || "空"}`,
    );
  }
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
        base: BASE,
        checkedAt: new Date().toISOString(),
        passed,
        summary,
        server: serverInfo
          ? {
              version: serverInfo.version,
              protocolVersion: serverInfo.protocolVersion,
              workspaces: serverInfo.workspaces,
            }
          : undefined,
        ui: uiVersion,
        checks,
      },
      null,
      2,
    ),
  );
} else {
  console.log(`dcode healthcheck — ${BASE}`);
  for (const check of checks) {
    const tag = check.status === "ok" ? "[OK]  " : check.status === "warn" ? "[WARN]" : "[FAIL]";
    console.log(`${tag} ${check.label.padEnd(16, " ")} ${check.detail}`);
  }
  console.log(
    `\n结果：${passed ? "PASS" : "FAIL"}（${summary.ok} OK / ${summary.warn} WARN / ${summary.fail} FAIL）`,
  );
}

process.exitCode = passed ? 0 : 1;
