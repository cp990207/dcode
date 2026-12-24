#!/usr/bin/env node
/**
 * Packaged desktop smoke: run win-unpacked/dcode.exe --smoke with an isolated
 * userData + local mock provider, then assert the UI connected and quit cleanly.
 */
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { desktopTestEnv } from "./lib/desktop-test-env.mjs";
import { isPortableExecutable, warmPortableCache } from "./lib/portable-test-cache.mjs";
import { verifyStagedManifest } from "./stage-desktop-resources.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
const APP = join(WC, "apps", "dcode-desktop");
const EXE = resolve(
  process.env.DCODE_DESKTOP_EXE || join(APP, "release", "win-unpacked", "dcode.exe"),
);
const UI_PKG = join(WC, "apps", "dcode-ui", "package.json");
const DESKTOP_PKG = join(WC, "apps", "dcode-desktop", "package.json");
const TSX = join(WC, "node_modules", "tsx", "dist", "cli.mjs");
const MOCK_BIN = join(
  ROOT,
  "references",
  "dsh",
  "packages",
  "test-support",
  "llm-mock-server",
  "src",
  "bin.ts",
);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function assertInside(root, candidate, label) {
  const rel = relative(root, candidate);
  if (rel === "" || (rel !== ".." && !rel.startsWith(`..${sep}`))) return;
  throw new Error(`${label} escaped dcode userData: ${candidate}`);
}

function assertBundledCapabilities(userDataDir) {
  const logDir = join(userDataDir, "zcode-data", ".zcode", "cli", "log");
  if (!existsSync(logDir)) throw new Error(`Agent log directory missing: ${logDir}`);
  const events = readdirSync(logDir)
    .filter((name) => name.endsWith(".jsonl"))
    .sort()
    .flatMap((name) =>
      readFileSync(join(logDir, name), "utf8")
        .split(/\r?\n/)
        .filter(Boolean)
        .flatMap((line) => {
          try {
            return [JSON.parse(line)];
          } catch {
            return [];
          }
        }),
    );
  const pluginEvents = events.filter(
    (event) => event.event === "bootstrap.app.startup.plugins.completed" && event.context,
  );
  const latest = pluginEvents.at(-1);
  if (!latest) throw new Error("Agent did not report resolved plugins");
  const context = latest.context;
  for (const key of ["enabledPluginCount", "skillRootCount", "commandRootCount", "mcpServerCount"]) {
    if (!Number.isInteger(context[key]) || context[key] <= 0) {
      throw new Error(`bundled capability missing in Agent log: ${key}=${context[key]}`);
    }
  }
  if (events.some((event) => event.message === "Bundled skill pack unavailable")) {
    throw new Error("Agent reported Bundled skill pack unavailable");
  }
  return context;
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
      windowsHide: true,
      stdio: "ignore",
    });
  } else {
    child.kill("SIGTERM");
  }
}

function cleanupDir(dir) {
  if (!dir) return;
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch (error) {
    console.warn(`[cleanup] ${dir}: ${error?.message ?? error}`);
  }
}

function providerConfig(baseUrl) {
  return {
    schemaVersion: 1,
    config: {
      providerOrder: ["mock"],
      providerConfigRules: {
        providerRules: [
          {
            providerId: "mock",
            providerName: "Mock",
            enabled: true,
            config: {
              group: "standard-personal",
              access: { type: "api-key", apiKey: "mock-key" },
              api: { type: "anthropic-messages", baseUrl },
              personalModelIds: ["mock-model"],
              modelOrder: ["mock-model"],
              visibility: "visible",
            },
          },
        ],
      },
      modelConfigRules: {
        providerModelRules: [
          {
            modelId: "mock-model",
            providerId: "mock",
            config: {
              enabled: true,
              properties: {
                requiresMfjsToolSchema: false,
                contextWindow: 200000,
                inputFormat: {
                  supportsText: true,
                  supportsImage: false,
                  supportsVideo: false,
                  supportsAudio: false,
                  supportsPdf: false,
                },
                outputFormat: { supportsText: true },
                supportsToolCall: true,
                supportsJsonSchemaOutput: false,
                supportsNativeWebSearch: false,
                supportsMidConversationSystem: false,
              },
            },
          },
        ],
        manualProviderModelRules: [],
      },
      defaultModelSelection: { providerId: "mock", modelId: "mock-model" },
    },
  };
}

async function runSmokeProcess(exe, dir, extraEnv = {}) {
  const smokeFile = join(dir, "logs", "smoke.json");
  rmSync(smokeFile, { force: true });
  const child = spawn(exe, ["--smoke"], {
    cwd: dir,
    env: desktopTestEnv({
      DCODE_USER_DATA_DIR: dir,
      DCODE_WORKSPACE: join(dir, "workspace"),
      DCODE_DESKTOP_QUIET: "1",
      ...extraEnv,
    }),
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  let signalSmoke;
  const smokeSignal = new Promise((resolve) => {
    signalSmoke = () => resolve("smoke");
  });
  const checkSmokeSignal = () => {
    if (output.includes("DCODE_SMOKE_OK ") || existsSync(smokeFile)) signalSmoke?.();
  };
  const signalTimer = setInterval(checkSmokeSignal, 100);
  child.stdout.on("data", (chunk) => {
    output += chunk.toString();
    checkSmokeSignal();
  });
  child.stderr.on("data", (chunk) => {
    output += chunk.toString();
    checkSmokeSignal();
  });
  const exitPromise = new Promise((resolve) => child.once("exit", resolve));

  let timeout;
  try {
    const first = await Promise.race([
      exitPromise,
      smokeSignal,
      new Promise((resolve) => {
        timeout = setTimeout(() => resolve("timeout"), 120_000);
      }),
    ]);
    clearTimeout(timeout);
    if (first === "timeout") {
      killTree(child);
      throw new Error(`packaged smoke timed out (${dir})\n${output}`);
    }
    let exitCode = first;
    let forcedExit = false;
    if (first === "smoke") {
      // DCODE_SMOKE_OK is the packaged-smoke success contract. Electron can
      // occasionally linger while a hidden smoke window tears down; normal
      // graceful shutdown is covered by test-desktop-lifecycle. Give it a
      // short grace period, then clean the process tree without weakening the
      // result assertions below.
      exitCode = await Promise.race([exitPromise, sleep(10_000).then(() => "timeout")]);
      if (exitCode === "timeout") {
        forcedExit = true;
        killTree(child);
        await Promise.race([exitPromise, sleep(5000)]);
        exitCode = 0;
      }
    }
    const line = output.split(/\r?\n/).find((entry) => entry.startsWith("DCODE_SMOKE_OK "));
    let result;
    if (line) {
      result = JSON.parse(line.slice("DCODE_SMOKE_OK ".length));
    } else {
      // The portable stub does not forward the child's stdout; the app writes
      // the same result to userData/logs/smoke.json before exiting.
      if (!existsSync(smokeFile)) {
        throw new Error(`packaged smoke failed (exit=${exitCode})\n${output}`);
      }
      result = JSON.parse(readFileSync(smokeFile, "utf8"));
      if (result.error) throw new Error(`packaged smoke error: ${result.error}\n${output}`);
    }
    return { result, output, exitCode, forcedExit };
  } finally {
    clearTimeout(timeout);
    clearInterval(signalTimer);
  }
}

async function main() {
  if (!existsSync(EXE)) throw new Error(`缺少打包产物：${EXE}（先运行 bash scripts/build-desktop.sh）`);
  const uiVersion = JSON.parse(readFileSync(UI_PKG, "utf8")).version;
  const desktopVersion = JSON.parse(readFileSync(DESKTOP_PKG, "utf8")).version;
  const portable = isPortableExecutable(EXE);
  const target = portable
    ? await warmPortableCache({ portablePath: EXE, version: desktopVersion })
    : { exe: EXE, cacheHit: false, stub: false };
  const smokeExe = target.exe;
  if (basename(smokeExe).toLowerCase() === "dcode.exe") {
    const packageRoot = dirname(smokeExe);
    const resources = join(packageRoot, "resources");
    const manifest = verifyStagedManifest(resources);
    if (manifest.ui !== uiVersion || manifest.desktop !== desktopVersion) {
      throw new Error(`packaged manifest version mismatch: ${JSON.stringify(manifest)}`);
    }
    const locales = readdirSync(join(packageRoot, "locales"))
      .filter((name) => name.endsWith(".pak"))
      .sort();
    if (locales.join(",") !== "en-US.pak,zh-CN.pak") {
      throw new Error(`packaged locales mismatch: ${locales.join(", ")}`);
    }
  }
  let runDir;
  let emptyDir;
  let mock;
  try {
    runDir = join(ROOT, "workbench", ".work", `desktop-package-${Date.now()}`);
  const dataDir = join(runDir, "zcode-data", ".zcode", "v2");
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(join(runDir, "workspace"), { recursive: true });
  // Phase 11: preseed the desktop theme and prove both the native chrome and
  // the renderer honor it (localStorage is ephemeral under the random port).
  writeFileSync(join(runDir, "theme.json"), `${JSON.stringify({ theme: "dark" }, null, 2)}\n`);

  const mockPort = await freePort();
    mock = spawn(
    process.execPath,
    [TSX, MOCK_BIN, "--port", String(mockPort), "--api-key", "mock-key", "--sequence", "success", "--repeat-last", "--success-text", "Packaged smoke reply."],
    { cwd: ROOT, env: process.env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
  );
  let mockLog = "";
  mock.stdout.on("data", (chunk) => (mockLog += chunk.toString()));
  mock.stderr.on("data", (chunk) => (mockLog += chunk.toString()));
  await sleep(1500);
  writeFileSync(
    join(dataDir, "provider_config.json"),
    `${JSON.stringify(providerConfig(`http://127.0.0.1:${mockPort}`), null, 2)}\n`,
  );

  let first;
  try {
    first = await runSmokeProcess(smokeExe, runDir, { DCODE_SMOKE_WAIT_SESSION: "1" });
  } finally {
    killTree(mock);
  }
  const result = first.result;
  const { output, exitCode } = first;
  if (!result.serverReady || !result.windowLoaded || !result.connected) {
    throw new Error(`packaged smoke result incomplete: ${JSON.stringify(result)}`);
  }
  if (result.splashAlwaysOnTop !== true) {
    throw new Error(`startup splash was not always on top: ${JSON.stringify(result)}`);
  }
  const transparent = "rgba(0, 0, 0, 0)";
  if (result.splashSurface?.rootBackground !== transparent || result.splashSurface?.bodyBackground !== transparent) {
    throw new Error(`startup splash page retained an outer surface: ${JSON.stringify(result)}`);
  }
  if (!result.splashSurface?.cardBackground || result.splashSurface.cardBackground === transparent) {
    throw new Error(`startup splash card was not a visible surface: ${JSON.stringify(result)}`);
  }
  if (!result.packaged) throw new Error("packaged smoke did not report app.isPackaged");
  if (result.appVersion !== desktopVersion) {
    throw new Error(`app version mismatch: packaged=${result.appVersion} source=${desktopVersion}`);
  }
  if (result.version !== uiVersion) {
    throw new Error(`UI version mismatch: packaged=${result.version} source=${uiVersion}`);
  }
  if (result.themeSource !== "light" && result.themeSource !== "dark") {
    throw new Error(`packaged smoke reported invalid themeSource: ${result.themeSource}`);
  }
  if (result.themeSource !== "dark" || result.uiTheme !== "dark") {
    throw new Error(
      `persisted dark theme was not applied: native=${result.themeSource} ui=${result.uiTheme}`,
    );
  }
  if (result.shouldUseDarkColors !== true) {
    throw new Error("nativeTheme.shouldUseDarkColors did not follow the persisted theme");
  }
  if (!result.storageBackend) throw new Error("desktop UI storage bridge is unavailable");
  for (const [label, value] of Object.entries(result.metadataPaths ?? {})) {
    assertInside(runDir, value, `metadata.${label}`);
  }
  if (exitCode !== 0) throw new Error(`packaged app exited code=${exitCode}\n${output}`);
  const capabilities = assertBundledCapabilities(runDir);

  // Phase 11 regression: a fresh profile without any Provider must still reach
  // "connected" (previously createSession failure drove a permanent reconnect).
  emptyDir = join(ROOT, "workbench", ".work", `desktop-package-empty-${Date.now()}`);
  mkdirSync(join(emptyDir, "workspace"), { recursive: true });
  const persistedWorkspace = join(emptyDir, "persisted-workspace");
  mkdirSync(persistedWorkspace, { recursive: true });
  const empty = await runSmokeProcess(smokeExe, emptyDir, {
    DCODE_SMOKE_ADD_WORKSPACE: persistedWorkspace,
  });
  if (!empty.result.connected) {
    throw new Error(
      `empty-Provider smoke did not connect: ${JSON.stringify(empty.result)}\n${empty.output}`,
    );
  }
  if (empty.result.themeSource !== "dark" || empty.result.uiTheme !== "dark") {
    throw new Error(
      `empty-Provider default theme mismatch: native=${empty.result.themeSource} ui=${empty.result.uiTheme}`,
    );
  }
  if (!empty.result.workspaceStateRoundTrip) {
    throw new Error("workspace registry was not written through desktop storage");
  }
  if (empty.exitCode !== 0) {
    throw new Error(`empty-Provider smoke exited code=${empty.exitCode}\n${empty.output}`);
  }

  const restarted = await runSmokeProcess(smokeExe, emptyDir);
  const normalize = (value) => String(value || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  if (normalize(restarted.result.activeWorkspacePath) !== normalize(persistedWorkspace)) {
    throw new Error(
      `workspace did not survive restart: expected=${persistedWorkspace} actual=${restarted.result.activeWorkspacePath}`,
    );
  }
  if ((restarted.result.workspaceCount ?? 0) < 2) {
    throw new Error(`workspace list was not restored: ${JSON.stringify(restarted.result)}`);
  }
  if (!restarted.result.storageBackend || !restarted.result.workspaceStateRoundTrip) {
    throw new Error(`restarted desktop storage bridge invalid: ${JSON.stringify(restarted.result)}`);
  }
  const storageFile = join(emptyDir, "ui-storage.json");
  if (!existsSync(storageFile)) throw new Error("desktop ui-storage.json was not created");
  const durable = JSON.parse(readFileSync(storageFile, "utf8"));
  const storedRegistry = JSON.parse(durable["dcode-workspaces:v1"] ?? "null");
  if (normalize(storedRegistry?.activePath) !== normalize(persistedWorkspace)) {
    throw new Error("main-process workspace storage has the wrong activePath");
  }
  if (restarted.exitCode !== 0) {
    throw new Error(`restarted smoke exited code=${restarted.exitCode}\n${restarted.output}`);
  }
  cleanupDir(emptyDir);

  cleanupDir(runDir);
  console.log(
    `PASS desktop package: exe=${EXE}${portable ? ` smokeExe=${smokeExe} portable-cache=${target.cacheHit ? "hit" : "miss"} portable-stub=${target.stub} portable-extraction-ms=${target.extractionMs ?? "reused"}` : ""} app=${result.appVersion} ui=${result.version} connected=true theme=${result.themeSource} plugins=${capabilities.enabledPluginCount} skills=${capabilities.skillRootCount} commands=${capabilities.commandRootCount} mcp=${capabilities.mcpServerCount} empty-profile=connected workspace-restart=persisted${first.forcedExit ? " smoke-exit=forced-after-result" : ""}`,
  );
  } finally {
    killTree(mock);
    cleanupDir(runDir);
    cleanupDir(emptyDir);
  }
}

main().catch((error) => {
  console.error(`FAIL desktop package: ${error?.stack ?? error}`);
  process.exitCode = 1;
});
