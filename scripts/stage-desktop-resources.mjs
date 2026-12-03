#!/usr/bin/env node
/**
 * Stage a self-contained desktop runtime:
 *   stage/ui                  dcode UI dist
 *   stage/server              ZCode server dist + agent bundle + external deps
 *   stage/tools/runtime-host  zcode-runtime-host.exe
 *   stage/icon.png            256x256 app icon
 *   stage/manifest.json       versions + hashes
 *
 * Usage: node scripts/stage-desktop-resources.mjs [--out <dir>]
 */
import { createHash } from "node:crypto";
import { builtinModules, createRequire } from "node:module";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
const APP = join(WC, "apps", "dcode-desktop");
const argOut = process.argv.indexOf("--out");
const OUT = argOut >= 0 ? resolve(process.argv[argOut + 1]) : join(APP, "stage");
const UI_DIST = join(WC, "apps", "dcode-ui", "dist");
const SERVER_DIST = join(WC, "packages", "server", "dist");
const AGENT_BUNDLE = join(WC, "apps", "zcode-cli", "packages", "cli", "dist", "zcode.cjs");
const RUNTIME_HOST =
  process.env.ZCODE_RUNTIME_HOST_PATH ||
  "D:/Program Files/ZCode/resources/tools/runtime-host/zcode-runtime-host.exe";
const NODE_EXE =
  process.env.DCODE_NODE_EXE || join(ROOT, ".tools", "node-v24.23.0-win-x64", "node.exe");

const SKIP_PACKAGES = new Set(["cpu-features"]);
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

function packageFilter(name, packageDir, destinationRoot) {
  return (source) => {
    if (name !== "node-pty") return true;
    const rel = relative(packageDir, source).replace(/\\/g, "/");
    if (rel === "") return true;
    if (rel.startsWith("prebuilds/") && !rel.startsWith("prebuilds/win32-x64")) return false;
    const pruned = ["build", "deps", "src", "scripts", "third_party", "typings"];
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
function makeIcon(file) {
  const requireWc = createRequire(pathToFileURL(join(WC, "package.json")));
  const { PNG } = requireWc("pngjs");
  const size = 256;
  const png = new PNG({ width: size, height: size });
  const accent = [31, 111, 92, 255];
  const white = [255, 255, 255, 255];
  const set = (x, y, color) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const index = (y * size + x) * 4;
    png.data[index] = color[0];
    png.data[index + 1] = color[1];
    png.data[index + 2] = color[2];
    png.data[index + 3] = color[3];
  };
  const insideRounded = (x, y, radius) => {
    const cx = x < radius ? radius : x >= size - radius ? size - radius - 1 : x;
    const cy = y < radius ? radius : y >= size - radius ? size - radius - 1 : y;
    return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
  };
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (insideRounded(x, y, 48)) set(x, y, accent);
    }
  }
  const circle = (cx, cy, radius, color) => {
    for (let y = cy - radius; y <= cy + radius; y += 1) {
      for (let x = cx - radius; x <= cx + radius; x += 1) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2) set(x, y, color);
      }
    }
  };
  // Lowercase "d": ring + right ascender.
  circle(112, 150, 62, white);
  circle(112, 150, 40, accent);
  for (let y = 46; y <= 196; y += 1) {
    for (let x = 156; x <= 184; x += 1) set(x, y, white);
  }
  const buffer = PNG.sync.write(png);
  writeFileSync(file, buffer);
  log(`icon: ${file}`);
}

// ── Main ────────────────────────────────────────────────────────────
required(join(UI_DIST, "index.html"), "先运行 bash scripts/build-dcode-ui.sh");
required(join(SERVER_DIST, "entry-http.js"), "先构建 ZCode Server");
required(AGENT_BUNDLE, "缺少 ZCode CLI zcode.cjs");
required(RUNTIME_HOST, "设置 ZCODE_RUNTIME_HOST_PATH");
required(NODE_EXE, "缺少便携 Node（.tools/node-v24.23.0-win-x64/node.exe）");

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

log(`ui -> ${join(OUT, "ui")}`);
copyDir(UI_DIST, join(OUT, "ui"));

log(`server -> ${join(OUT, "server")}`);
copyDir(SERVER_DIST, join(OUT, "server"));
writeFileSync(join(OUT, "server", "package.json"), `${JSON.stringify({ type: "module" }, null, 2)}\n`);
cpSync(AGENT_BUNDLE, join(OUT, "server", "zcode.cjs"));
const scanned = scanExternalImports(join(OUT, "server"));
log(`scanned external imports: ${scanned.join(", ")}`);
const stagedPackages = stageNodeModules(join(OUT, "server"), [
  ...new Set([...EXTERNAL_DEPENDENCIES, ...scanned]),
]);

log(`node -> ${join(OUT, "node", "node.exe")}`);
mkdirSync(join(OUT, "node"), { recursive: true });
cpSync(NODE_EXE, join(OUT, "node", "node.exe"));

log(`runtime host -> ${join(OUT, "tools", "runtime-host")}`);
mkdirSync(join(OUT, "tools", "runtime-host"), { recursive: true });
cpSync(RUNTIME_HOST, join(OUT, "tools", "runtime-host", "zcode-runtime-host.exe"));

makeIcon(join(OUT, "icon.png"));

const manifest = {
  stagedAt: new Date().toISOString(),
  ui: versionOf(join(WC, "apps", "dcode-ui", "package.json")),
  core: versionOf(join(WC, "package.json")),
  desktop: versionOf(join(APP, "package.json")),
  files: {
    "ui/index.html": sha256(join(OUT, "ui", "index.html")),
    "server/entry-http.js": sha256(join(OUT, "server", "entry-http.js")),
    "server/zcode.cjs": sha256(join(OUT, "server", "zcode.cjs")),
    "node/node.exe": sha256(join(OUT, "node", "node.exe")),
    "tools/runtime-host/zcode-runtime-host.exe": sha256(
      join(OUT, "tools", "runtime-host", "zcode-runtime-host.exe"),
    ),
    "icon.png": sha256(join(OUT, "icon.png")),
  },
  packages: stagedPackages.sort(),
};
writeFileSync(join(OUT, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
log(`manifest: ${join(OUT, "manifest.json")}`);
log(`done: ${OUT}`);
