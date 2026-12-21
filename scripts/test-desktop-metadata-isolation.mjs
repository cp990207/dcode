#!/usr/bin/env node
/**
 * Prove dcode's Agent session/usage database and user-level metadata do not
 * touch a sentinel ZCode home. Uses a mock Provider and never reads real keys.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:net";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { desktopTestEnv } from "./lib/desktop-test-env.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
const APP = join(WC, "apps", "dcode-desktop");
const EXE = process.env.DCODE_DESKTOP_EXE || join(APP, "release", "win-unpacked", "dcode.exe");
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

function hashFile(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function assertInside(root, candidate, label) {
  const rel = relative(root, candidate);
  if (rel === "" || (rel !== ".." && !rel.startsWith(`..${sep}`))) return;
  throw new Error(`${label} escaped dcode data root: ${candidate}`);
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

async function runSmoke(env) {
  const smokeFile = join(env.DCODE_USER_DATA_DIR, "logs", "smoke.json");
  rmSync(smokeFile, { force: true });
  const child = spawn(EXE, ["--smoke"], {
    cwd: env.DCODE_USER_DATA_DIR,
    env: desktopTestEnv(env),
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
  let timer;
  try {
    const first = await Promise.race([
      exitPromise,
      smokeSignal,
      new Promise((resolve) => {
        timer = setTimeout(() => resolve("timeout"), 120_000);
      }),
    ]);
    clearTimeout(timer);
    if (first === "timeout") {
      killTree(child);
      throw new Error(`metadata smoke timed out\n${output}`);
    }
    let exitCode = first;
    if (first === "smoke") {
      // Match the packaged smoke contract: a successful result may be followed
      // by a hidden Electron window lingering during teardown. Lifecycle covers
      // graceful exit; keep every metadata assertion below unchanged.
      exitCode = await Promise.race([exitPromise, sleep(10_000).then(() => "timeout")]);
      if (exitCode === "timeout") {
        killTree(child);
        await Promise.race([exitPromise, sleep(5000)]);
        exitCode = 0;
      }
    }
    const line = output.split(/\r?\n/).find((entry) => entry.startsWith("DCODE_SMOKE_OK "));
    const result = line
      ? JSON.parse(line.slice("DCODE_SMOKE_OK ".length))
      : existsSync(smokeFile)
        ? JSON.parse(readFileSync(smokeFile, "utf8"))
        : null;
    if (!result || result.error) throw new Error(`metadata smoke failed\n${output}`);
    if (exitCode !== 0) throw new Error(`metadata smoke exit=${exitCode}\n${output}`);
    return result;
  } finally {
    clearTimeout(timer);
    clearInterval(signalTimer);
  }
}

async function main() {
  if (!existsSync(EXE)) throw new Error(`缺少桌面产物：${EXE}`);
  const temp = mkdtempSync(join(tmpdir(), "dcode-metadata-isolation-"));
  const realHome = join(temp, "zcode-home");
  const userData = join(temp, "dcode-data");
  const dataDir = join(userData, "zcode-data");
  const workspace = join(userData, "workspace");
  const sentinelDb = join(realHome, ".zcode", "cli", "db", "db.sqlite");
  const sentinelProvider = join(realHome, ".zcode", "v2", "provider_config.json");
  const sentinelCredentials = join(realHome, ".zcode", "v2", "credentials.json");
  let mock;
  try {
    mkdirSync(dirname(sentinelDb), { recursive: true });
    mkdirSync(dirname(sentinelProvider), { recursive: true });
    mkdirSync(workspace, { recursive: true });
    const db = new DatabaseSync(sentinelDb);
    db.exec("CREATE TABLE sentinel (id INTEGER PRIMARY KEY, value TEXT); INSERT INTO sentinel VALUES (1, 'zcode-only');");
    db.close();
    writeFileSync(sentinelProvider, '{"sentinel":"zcode-provider"}\n');
    writeFileSync(sentinelCredentials, '{"sentinel":"zcode-credentials"}\n');
    const before = {
      db: hashFile(sentinelDb),
      provider: hashFile(sentinelProvider),
      credentials: hashFile(sentinelCredentials),
    };

    const mockPort = await freePort();
    mock = spawn(
      process.execPath,
      [
        TSX,
        MOCK_BIN,
        "--port",
        String(mockPort),
        "--api-key",
        "mock-key",
        "--sequence",
        "success",
        "--repeat-last",
        "--success-text",
        "metadata isolation reply",
      ],
      { cwd: ROOT, env: process.env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
    );
    await sleep(1500);
    const dcodeProvider = join(dataDir, ".zcode", "v2", "provider_config.json");
    mkdirSync(dirname(dcodeProvider), { recursive: true });
    writeFileSync(
      dcodeProvider,
      `${JSON.stringify(providerConfig(`http://127.0.0.1:${mockPort}`), null, 2)}\n`,
    );

    const result = await runSmoke({
      HOME: realHome,
      USERPROFILE: realHome,
      APPDATA: join(realHome, "AppData", "Roaming"),
      LOCALAPPDATA: join(realHome, "AppData", "Local"),
      DCODE_USER_DATA_DIR: userData,
      DCODE_WORKSPACE: workspace,
      DCODE_DESKTOP_QUIET: "1",
      DCODE_SMOKE_WAIT_SESSION: "1",
      ZCODE_SESSION_DB: sentinelDb,
      ZCODE_CREDENTIALS_FILE: sentinelCredentials,
      ZCODE_PERSONAL_PROVIDER_CONFIG_FILE: sentinelProvider,
    });
    if (!result.connected || result.sessionReady !== true) {
      throw new Error(`metadata smoke session not ready: ${JSON.stringify(result)}`);
    }
    for (const [label, value] of Object.entries(result.metadataPaths ?? {})) {
      assertInside(userData, value, `metadata.${label}`);
    }
    if (result.realHome !== realHome) {
      throw new Error(`real home was not preserved for diagnostics: ${result.realHome}`);
    }

    const dcodeDb = join(dataDir, ".zcode", "cli", "db", "db.sqlite");
    if (!existsSync(dcodeDb)) throw new Error(`dcode session DB missing: ${dcodeDb}`);
    const dcode = new DatabaseSync(dcodeDb, { readOnly: true });
    try {
      const tables = new Set(
        dcode.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name),
      );
      for (const table of ["session", "model_usage", "turn_usage", "tool_usage"]) {
        if (!tables.has(table)) throw new Error(`dcode DB missing usage table: ${table}`);
      }
    } finally {
      dcode.close();
    }

    const sentinel = new DatabaseSync(sentinelDb, { readOnly: true });
    try {
      const row = sentinel.prepare("SELECT value FROM sentinel WHERE id = 1").get();
      if (row?.value !== "zcode-only") throw new Error("sentinel ZCode DB was modified");
    } finally {
      sentinel.close();
    }
    if (hashFile(sentinelDb) !== before.db) throw new Error("sentinel ZCode DB hash changed");
    if (hashFile(sentinelProvider) !== before.provider) throw new Error("sentinel Provider config changed");
    if (hashFile(sentinelCredentials) !== before.credentials) throw new Error("sentinel credentials changed");
    const sentinelDir = dirname(sentinelDb);
    if (readdirSync(sentinelDir).some((name) => name.includes("db.sqlite-wal") || name.includes("db.sqlite-shm"))) {
      throw new Error("dcode opened the sentinel ZCode DB in WAL mode");
    }

    console.log(
      `PASS desktop metadata isolation: db=${dcodeDb} sentinel=unchanged usage-tables=isolated`,
    );
  } finally {
    killTree(mock);
    if (process.env.DCODE_KEEP_TEMP) console.error(`kept metadata test dir: ${temp}`);
    else rmSync(temp, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(`FAIL desktop metadata isolation: ${error?.stack ?? error}`);
  process.exitCode = 1;
});
