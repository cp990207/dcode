#!/usr/bin/env node
/**
 * Stage a self-contained desktop runtime:
 *   stage/ui                  dcode UI dist
 *   stage/server              ZCode server dist + agent/official plugins/bundled skills + external deps
 *   stage/tools/runtime-host  zcode-runtime-host.exe
 *   stage/icon.png            256x256 app icon
 *   stage/manifest.json       versions + hashes
 *
 * Usage: node scripts/stage-desktop-resources.mjs [--out <dir>]
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { builtinModules, createRequire } from "node:module";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
const APP = join(WC, "apps", "dcode-desktop");
const argOut = process.argv.indexOf("--out");
const OUT = argOut >= 0 ? resolve(process.argv[argOut + 1]) : join(APP, "stage");
const UI_DIST = join(WC, "apps", "dcode-ui", "dist");
const SERVER_DIST = join(WC, "packages", "server", "dist");
const AGENT_BUNDLE = join(WC, "apps", "zcode-cli", "packages", "cli", "dist", "zcode.cjs");
const AGENT_RUNTIME_DIR = join(
  WC,
  "packages",
  "desktop",
  "bundled-agents",
  `${process.platform}-${process.arch}`,
  "glm",
);
const RUNTIME_HOST =
  process.env.ZCODE_RUNTIME_HOST_PATH ||
  "D:/Program Files/ZCode/resources/tools/runtime-host/zcode-runtime-host.exe";
const NODE_EXE =
  process.env.DCODE_NODE_EXE || join(ROOT, ".tools", "node-v24.23.0-win-x64", "node.exe");

const SKIP_PACKAGES = new Set(["cpu-features"]);
const PRUNED_EXTENSIONS = new Set([".map", ".pdb", ".obj", ".iobj", ".ipdb", ".tlog"]);
const STAGE_TREE_ENTRIES = ["icon.png", "node", "server", "tools", "ui"];

function skipPackage(name) {
  if (SKIP_PACKAGES.has(name)) return true;
  // Only the Windows x64 keyring binding can load on the target platform.
  if (name.startsWith("@napi-rs/keyring-") && name !== "@napi-rs/keyring-win32-x64-msvc") {
    return true;
  }
  return false;
}

const EXTERNAL_DEPENDENCIES = [
  "ssh2",
  "node-pty",
  "@napi-rs/keyring",
  "undici",
  "axios",
  "form-data",
  "combined-stream",
  "proxy-from-env",
  "follow-redirects",
  "node-forge",
  "yaml",
  "yazl",
  "yauzl",
];

function required(path, hint) {
  if (!existsSync(path)) throw new Error(`缺少 ${path}${hint ? `（${hint}）` : ""}`);
}

function log(message) {
  console.log(`[stage-desktop] ${message}`);
}

function copyDir(from, to, options = {}) {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true, dereference: true, ...options });
}

function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function versionOf(pkgPath) {
  try {
    return JSON.parse(readFileSync(pkgPath, "utf8")).version;
  } catch {
    return "unknown";
  }
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function gitValue(args) {
  try {
    return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

export function isPrunedBuildArtifact(filePath) {
  return PRUNED_EXTENSIONS.has(extname(filePath).toLowerCase());
}

export function computeStageTreeHash(root) {
  const hash = createHash("sha256");
  const visit = (absolute, relativePath) => {
    const stat = statSync(absolute);
    if (stat.isDirectory()) {
      for (const entry of readdirSync(absolute).sort()) {
        visit(join(absolute, entry), `${relativePath}/${entry}`);
      }
      return;
    }
    if (!stat.isFile()) return;
    hash.update(relativePath.replace(/\\/g, "/"));
    hash.update("\0");
    hash.update(readFileSync(absolute));
    hash.update("\0");
  };
  for (const entry of STAGE_TREE_ENTRIES) visit(join(root, entry), entry);
  return hash.digest("hex");
}

export function assertDesktopAgentBundle(bundlePath) {
  if (process.env.ZCODE_E2E_COVERAGE === "1") {
    throw new Error("桌面包不能使用 ZCODE_E2E_COVERAGE=1 的调试 Agent 构建");
  }
  if (existsSync(`${bundlePath}.map`)) {
    throw new Error(`Agent bundle 仍带 sourcemap：${bundlePath}.map；请运行 build:desktop-agent`);
  }
  const source = readFileSync(bundlePath, "utf8");
  if (
    /(?:^|\r?\n)\s*\/\/[#@]\s*sourceMappingURL=/.test(source) ||
    /\/\*[#@]\s*sourceMappingURL=/.test(source)
  ) {
    throw new Error(`Agent bundle 仍含 sourceMappingURL：${bundlePath}；请运行 build:desktop-agent`);
  }
}

export function assertNoPrunedArtifacts(root) {
  const offenders = [];
  const visit = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const absolute = join(directory, entry.name);
      if (entry.isDirectory()) visit(absolute);
      else if (entry.isFile() && isPrunedBuildArtifact(entry.name)) offenders.push(absolute);
    }
  };
  visit(root);
  if (offenders.length > 0) {
    throw new Error(`staging 仍含调试/中间文件：${offenders.slice(0, 20).join(", ")}`);
  }
}

export function assertRequiredRuntimeFiles(root) {
  const required = [
    "server/node_modules/node-pty/prebuilds/win32-x64/pty.node",
    "server/node_modules/node-pty/prebuilds/win32-x64/conpty.node",
    "server/node_modules/node-pty/prebuilds/win32-x64/conpty_console_list.node",
    "server/node_modules/node-pty/prebuilds/win32-x64/conpty/conpty.dll",
    "server/node_modules/node-pty/prebuilds/win32-x64/winpty.dll",
    "server/node_modules/ssh2/lib/protocol/crypto/build/Release/sshcrypto.node",
    "server/node_modules/@napi-rs/keyring-win32-x64-msvc/keyring.win32-x64-msvc.node",
    "server/packages/bundled-skills/skills/dynamic-workflows/SKILL.md",
    "server/packages/zcode-guide-plugin/.zcode-plugin/plugin.json",
    "server/packages/node-repl-host/dist/mcp/server.js",
    "server/packages/browser-use-plugin/scripts/browser-client.mjs",
  ];
  for (const relativePath of required) {
    const absolute = join(root, relativePath);
    if (!existsSync(absolute)) throw new Error(`staging 缺少运行时 native 文件：${relativePath}`);
  }
}

export function verifyStagedManifest(root, { expectedTreeHash } = {}) {
  const manifest = readJson(join(root, "manifest.json"));
  if (manifest.agentBuildMode !== "desktop-agent") {
    throw new Error(`manifest agentBuildMode 不是 desktop-agent：${manifest.agentBuildMode}`);
  }
  // The staging entrypoint has just hashed the tree to build the manifest.
  // Let it pass that value instead of reading the full runtime a second time.
  const treeHash = expectedTreeHash ?? computeStageTreeHash(root);
  if (manifest.treeHash !== treeHash) {
    throw new Error(`staging treeHash 不匹配：manifest=${manifest.treeHash} actual=${treeHash}`);
  }
  for (const [relativePath, expected] of Object.entries(manifest.files ?? {})) {
    const absolute = join(root, relativePath);
    if (!existsSync(absolute) || sha256(absolute) !== expected) {
      throw new Error(`staging 文件哈希不匹配：${relativePath}`);
    }
  }
  assertNoPrunedArtifacts(join(root, "server", "node_modules"));
  assertRequiredRuntimeFiles(root);
  return manifest;
}

// ── Package closure ─────────────────────────────────────────────────
const requireFromServer = createRequire(
  pathToFileURL(join(WC, "packages", "server", "package.json")),
);

function resolvePackageDir(name) {
  let entry;
  try {
    entry = requireFromServer.resolve(name);
  } catch {
    entry = requireFromServer.resolve(`${name}/package.json`);
  }
  let dir = dirname(entry);
  for (let i = 0; i < 12; i += 1) {
    const manifestPath = join(dir, "package.json");
    if (existsSync(manifestPath)) {
      try {
        if (JSON.parse(readFileSync(manifestPath, "utf8")).name === name) return dir;
      } catch {
        /* keep walking to the real package root */
      }
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(`无法定位包目录：${name}`);
}

export function packageFilter(name, packageDir, destinationRoot) {
  return (source) => {
    // 只删除明确的调试/中间文件；native `.node/.dll/.exe/.wasm` 必须保留。
    if (isPrunedBuildArtifact(source)) return false;
    if (name !== "node-pty" && name !== "ssh2") return true;
    const rel = relative(packageDir, source).replace(/\\/g, "/");
    if (rel === "") return true;
    if (name === "node-pty") {
      if (rel.startsWith("prebuilds/") && !rel.startsWith("prebuilds/win32-x64")) return false;
      const pruned = ["build", "deps", "src", "scripts", "third_party", "typings"];
      if (pruned.some((dir) => rel === dir || rel.startsWith(`${dir}/`))) return false;
      if (rel === "binding.gyp") return false;
      return true;
    }
    // ssh2 的 Release 目录同时放运行时 `.node` 与 obj/pdb，不能整目录删除。
    const pruned = [
      "lib/protocol/crypto/build/Release/obj",
      "lib/protocol/crypto/src",
      "test",
      "tests",
      "examples",
      ".github",
    ];
    if (pruned.some((dir) => rel === dir || rel.startsWith(`${dir}/`))) return false;
    if (rel === "binding.gyp") return false;
    return true;
  };
}

function scanExternalImports(directory) {
  const found = new Set();
  for (const entry of readdirSync(directory)) {
    if (!entry.endsWith(".js")) continue;
    const code = readFileSync(join(directory, entry), "utf8");
    for (const match of code.matchAll(/(?:from\s*|import\s*\(\s*|require\s*\(\s*)["']([^"']+)["']/g)) {
      const specifier = match[1];
      if (
        specifier.startsWith(".") ||
        specifier.startsWith("node:") ||
        specifier.startsWith("file:") ||
        specifier.startsWith("data:")
      ) {
        continue;
      }
      const parts = specifier.split("/");
      const name = specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
      if (!name || name.startsWith("@zcode/")) continue;
      if (builtinModules.includes(name)) continue;
      if (!/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i.test(name)) continue;
      found.add(name);
    }
  }
  return [...found].sort();
}

function stageNodeModules(destination, roots) {
  const modules = join(destination, "node_modules");
  const queue = [...roots];
  const copied = new Set();
  const packages = [];
  while (queue.length) {
    const name = queue.shift();
    if (copied.has(name)) continue;
    copied.add(name);
    if (skipPackage(name)) {
      log(`skip platform package ${name}`);
      continue;
    }
    let packageDir;
    try {
      packageDir = resolvePackageDir(name);
    } catch (error) {
      // Platform-specific optional deps for other OS/arch are expected to be absent.
      log(`skip ${name}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    const target = join(modules, name);
    mkdirSync(dirname(target), { recursive: true });
    copyDir(packageDir, target, { filter: packageFilter(name, packageDir, target) });
    packages.push(name);
    let manifest = {};
    try {
      manifest = JSON.parse(readFileSync(join(packageDir, "package.json"), "utf8"));
    } catch {
      manifest = {};
    }
    for (const dependency of Object.keys({
      ...(manifest.dependencies ?? {}),
      ...(manifest.optionalDependencies ?? {}),
    })) {
      queue.push(dependency);
    }
  }
  log(`external packages: ${packages.length}`);
  return packages;
}

// ── Icon ────────────────────────────────────────────────────────────
export function makeBrandIcon(file) {
  const requireWc = createRequire(pathToFileURL(join(WC, "package.json")));
  const { PNG } = requireWc("pngjs");
  const size = 256;
  const png = new PNG({ width: size, height: size });
  const accent = [173, 155, 255, 255];
  const transparent = [0, 0, 0, 0];
  const set = (x, y, color) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const index = (y * size + x) * 4;
    png.data[index] = color[0];
    png.data[index + 1] = color[1];
    png.data[index + 2] = color[2];
    png.data[index + 3] = color[3];
  };
  const circle = (cx, cy, radius, color) => {
    for (let y = cy - radius; y <= cy + radius; y += 1) {
      for (let x = cx - radius; x <= cx + radius; x += 1) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2) set(x, y, color);
      }
    }
  };
  const polygon = (points, color) => {
    const minX = Math.min(...points.map(([x]) => x));
    const maxX = Math.max(...points.map(([x]) => x));
    const minY = Math.min(...points.map(([, y]) => y));
    const maxY = Math.max(...points.map(([, y]) => y));
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        let inside = false;
        for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
          const [xi, yi] = points[i];
          const [xj, yj] = points[j];
          if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
            inside = !inside;
          }
        }
        if (inside) set(x, y, color);
      }
    }
  };
  // Lowercase "d": ring + right ascender + terminal chevron.
  circle(128, 148, 92, accent);
  circle(128, 148, 52, transparent);
  for (let y = 16; y <= 148; y += 1) {
    for (let x = 176; x <= 212; x += 1) set(x, y, accent);
  }
  polygon(
    [
      [108, 124],
      [120, 112],
      [160, 148],
      [120, 184],
      [108, 172],
      [136, 148],
    ],
    accent,
  );
  const buffer = PNG.sync.write(png);
  writeFileSync(file, buffer);
  log(`icon: ${file}`);
}

// ── Main ────────────────────────────────────────────────────────────
async function main() {
  required(join(UI_DIST, "index.html"), "先运行 bash scripts/build-dcode-ui.sh");
  required(join(SERVER_DIST, "entry-http.js"), "先构建 ZCode Server");
  required(AGENT_BUNDLE, "缺少 ZCode CLI zcode.cjs");
  required(
    AGENT_RUNTIME_DIR,
    "缺少官方 Agent 运行时资产；请运行 node packages/desktop/scripts/prepare-agent-node-bundle.mjs",
  );
  required(RUNTIME_HOST, "设置 ZCODE_RUNTIME_HOST_PATH");
  required(NODE_EXE, "缺少便携 Node（.tools/node-v24.23.0-win-x64/node.exe）");
  assertDesktopAgentBundle(AGENT_BUNDLE);

  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  log(`ui -> ${join(OUT, "ui")}`);
  copyDir(UI_DIST, join(OUT, "ui"));

  log(`server -> ${join(OUT, "server")}`);
  copyDir(SERVER_DIST, join(OUT, "server"));
  writeFileSync(join(OUT, "server", "package.json"), `${JSON.stringify({ type: "module" }, null, 2)}\n`);
  // 官方插件与 bundled skills 必须和 zcode.cjs 同级，bootstrap 的 filesystem
  // seed 才会发现它们。只复制主 bundle 会让能力页的 MCP/Skills/Commands 全空。
  copyDir(AGENT_RUNTIME_DIR, join(OUT, "server"), {
    filter: (source) =>
      !isPrunedBuildArtifact(source) &&
      ![".DS_Store", "__pycache__", ".venv"].includes(basename(source)) &&
      !source.endsWith(".pyc"),
  });
  const scanned = scanExternalImports(join(OUT, "server"));
  log(`scanned external imports: ${scanned.join(", ")}`);
  const stagedPackages = stageNodeModules(join(OUT, "server"), [
    ...new Set([...EXTERNAL_DEPENDENCIES, ...scanned]),
  ]);
  assertNoPrunedArtifacts(join(OUT, "server", "node_modules"));
  assertNoPrunedArtifacts(join(OUT, "server", "packages"));

  log(`node -> ${join(OUT, "node", "node.exe")}`);
  mkdirSync(join(OUT, "node"), { recursive: true });
  cpSync(NODE_EXE, join(OUT, "node", "node.exe"));

  log(`runtime host -> ${join(OUT, "tools", "runtime-host")}`);
  mkdirSync(join(OUT, "tools", "runtime-host"), { recursive: true });
  cpSync(RUNTIME_HOST, join(OUT, "tools", "runtime-host", "zcode-runtime-host.exe"));

  makeBrandIcon(join(OUT, "icon.png"));
  assertRequiredRuntimeFiles(OUT);

  let coreSource = {};
  try {
    coreSource = readJson(join(WC, ".dcode-source.json"));
  } catch {
    // 工作副本没有来源清单时仍可构建，只是 manifest 中记录 unknown。
  }
  const treeHash = computeStageTreeHash(OUT);
  const manifest = {
    stagedAt: new Date().toISOString(),
    ui: versionOf(join(WC, "apps", "dcode-ui", "package.json")),
    core: versionOf(join(WC, "package.json")),
    desktop: versionOf(join(APP, "package.json")),
    source: {
      commit: gitValue(["rev-parse", "HEAD"]) || "unknown",
      branch: gitValue(["rev-parse", "--abbrev-ref", "HEAD"]) || "unknown",
      dirty: Boolean(gitValue(["status", "--porcelain"])),
      coreCommit: coreSource.commit ?? "unknown",
    },
    agentBuildMode: "desktop-agent",
    agentBytes: statSync(AGENT_BUNDLE).size,
    prunedBuildArtifactExtensions: [...PRUNED_EXTENSIONS].sort(),
    files: {
      "ui/index.html": sha256(join(OUT, "ui", "index.html")),
      "server/entry-http.js": sha256(join(OUT, "server", "entry-http.js")),
      "server/zcode.cjs": sha256(join(OUT, "server", "zcode.cjs")),
      "server/packages/bundled-skills/skills/dynamic-workflows/SKILL.md": sha256(
        join(OUT, "server", "packages", "bundled-skills", "skills", "dynamic-workflows", "SKILL.md"),
      ),
      "server/packages/zcode-guide-plugin/.zcode-plugin/plugin.json": sha256(
        join(OUT, "server", "packages", "zcode-guide-plugin", ".zcode-plugin", "plugin.json"),
      ),
      "server/packages/node-repl-host/dist/mcp/server.js": sha256(
        join(OUT, "server", "packages", "node-repl-host", "dist", "mcp", "server.js"),
      ),
      "node/node.exe": sha256(join(OUT, "node", "node.exe")),
      "tools/runtime-host/zcode-runtime-host.exe": sha256(
        join(OUT, "tools", "runtime-host", "zcode-runtime-host.exe"),
      ),
      "icon.png": sha256(join(OUT, "icon.png")),
    },
    packages: stagedPackages.sort(),
    treeHash,
  };
  writeFileSync(join(OUT, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  verifyStagedManifest(OUT, { expectedTreeHash: treeHash });
  log(`manifest: ${join(OUT, "manifest.json")}`);
  log(`done: ${OUT}`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await main();
}
