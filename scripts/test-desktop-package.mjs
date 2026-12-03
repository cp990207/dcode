#!/usr/bin/env node
/**
 * Packaged desktop smoke: run win-unpacked/dcode.exe --smoke with an isolated
 * userData + local mock provider, then assert the UI connected and quit cleanly.
 */
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
const APP = join(WC, "apps", "dcode-desktop");
const EXE =
  process.env.DCODE_DESKTOP_EXE || join(APP, "release", "win-unpacked", "dcode.exe");
const UI_PKG = join(ROOT, "workbench", "apps", "dcode-ui", "package.json");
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

async function main() {
  if (!existsSync(EXE)) throw new Error(`缺少打包产物：${EXE}（先运行 bash scripts/build-desktop.sh）`);
  const runDir = join(ROOT, "workbench", ".work", `desktop-package-${Date.now()}`);
  const dataDir = join(runDir, "zcode-data", ".zcode", "v2");
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(join(runDir, "workspace"), { recursive: true });

  const mockPort = await freePort();
  const mock = spawn(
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

  const child = spawn(EXE, ["--smoke"], {
    cwd: runDir,
    env: {
      ...process.env,
      DCODE_USER_DATA_DIR: runDir,
      DCODE_WORKSPACE: join(runDir, "workspace"),
      DCODE_DESKTOP_QUIET: "1",
    },
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk.toString()));
  child.stderr.on("data", (chunk) => (output += chunk.toString()));

  const exitCode = await Promise.race([
    new Promise((resolve) => child.once("exit", resolve)),
    sleep(120_000).then(() => "timeout"),
  ]);
  killTree(mock);
  if (exitCode === "timeout") {
    killTree(child);
    throw new Error(`packaged smoke timed out\n${output}`);
  }
  const line = output.split(/\r?\n/).find((entry) => entry.startsWith("DCODE_SMOKE_OK "));
  let result;
  if (line) {
    result = JSON.parse(line.slice("DCODE_SMOKE_OK ".length));
  } else {
    // The portable stub does not forward the child's stdout; the app writes
    // the same result to userData/logs/smoke.json before exiting.
    const smokeFile = join(runDir, "logs", "smoke.json");
    if (!existsSync(smokeFile)) {
      throw new Error(`packaged smoke failed (exit=${exitCode})\n${output}\n${mockLog}`);
    }
    result = JSON.parse(readFileSync(smokeFile, "utf8"));
    if (result.error) throw new Error(`packaged smoke error: ${result.error}\n${output}`);
  }
  const uiVersion = JSON.parse(readFileSync(UI_PKG, "utf8")).version;
  if (!result.serverReady || !result.windowLoaded || !result.connected) {
    throw new Error(`packaged smoke result incomplete: ${JSON.stringify(result)}`);
  }
  if (!result.packaged) throw new Error("packaged smoke did not report app.isPackaged");
  if (result.version !== uiVersion) {
    throw new Error(`UI version mismatch: packaged=${result.version} source=${uiVersion}`);
  }
  if (exitCode !== 0) throw new Error(`packaged app exited code=${exitCode}\n${output}`);
  rmSync(runDir, { recursive: true, force: true });
  console.log(
    `PASS desktop package: exe=${EXE} app=${result.appVersion} ui=${result.version} connected=true`,
  );
}

main().catch((error) => {
  console.error(`FAIL desktop package: ${error?.stack ?? error}`);
  process.exitCode = 1;
});
