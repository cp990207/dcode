import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import { createServer } from "node:net";
import type { DesktopResources } from "./paths";
import { serverLogFile, tail } from "./logger";

export interface ServerStartOptions {
  resources: DesktopResources;
  dataDir: string;
  workspaceDir: string;
  logDir: string;
  onLog?: (line: string) => void;
}

export interface ServerHandle {
  child: ChildProcess;
  port: number;
  origin: string;
  token: string;
  logFile: string;
  stop: () => Promise<void>;
  onExit: (listener: (code: number | null) => void) => void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function findFreePort(): Promise<number> {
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

function appendServerLog(file: string, chunk: Buffer | string, onLog?: (line: string) => void): void {
  const text = chunk.toString();
  try {
    appendFileSync(file, text);
  } catch {
    /* ignore log write failures */
  }
  for (const line of text.split(/\r?\n/).filter(Boolean)) onLog?.(line);
}

async function waitForHealth(
  origin: string,
  token: string,
  child: ChildProcess,
  timeoutMs: number,
): Promise<any> {
  const deadline = Date.now() + timeoutMs;
  let lastError = "";
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited before ready (code ${child.exitCode})`);
    }
    try {
      const response = await fetch(`${origin}/api/server-info`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (response.ok) return response.json();
      lastError = `HTTP ${response.status}`;
    } catch (cause) {
      lastError = cause instanceof Error ? cause.message : String(cause);
    }
    await sleep(300);
  }
  throw new Error(`Server health check timed out: ${lastError}`);
}

async function stopChild(child: ChildProcess | undefined): Promise<void> {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32" && child.pid) {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
      windowsHide: true,
      stdio: "ignore",
    });
  } else {
    child.kill("SIGTERM");
  }
  await Promise.race([
    new Promise<void>((resolve) => child.once("exit", () => resolve())),
    sleep(2500),
  ]);
  if (child.exitCode === null) {
    try {
      child.kill("SIGKILL");
    } catch {
      /* already gone */
    }
  }
}

/**
 * Spawn the ZCode HTTP server with Electron-as-Node, authenticate it, and wait
 * for `/api/server-info`. Port selection retries only on address conflicts; a
 * missing module or runtime host fails fast with the log tail.
 */
export async function startServer(options: ServerStartOptions): Promise<ServerHandle> {
  mkdirSync(options.dataDir, { recursive: true });
  mkdirSync(options.workspaceDir, { recursive: true });
  mkdirSync(options.logDir, { recursive: true });
  const logFile = serverLogFile(options.logDir);

  let lastFailure = "";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const port = await findFreePort();
    const origin = `http://127.0.0.1:${port}`;
    const token = randomBytes(32).toString("base64url");
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      PORT: String(port),
      ZCODE_SERVER_HOST: "127.0.0.1",
      ZCODE_SERVER_AUTH_TOKEN: token,
      ZCODE_WEB_STATIC_ROOT: options.resources.ui,
      ZCODE_SERVER_WORKSPACE: options.workspaceDir,
      ZCODE_DATA_BASE_DIR: options.dataDir,
      ZCODE_RUNTIME_HOST_PATH: options.resources.runtimeHost,
      ZCODE_AGENT_SERVER_COMMAND: options.resources.nodeExe,
      ZCODE_AGENT_SERVER_ARGS_JSON: JSON.stringify([
        options.resources.agentBundle,
        "app-server",
        "--stdio",
      ]),
      ZCODE_AGENT_SERVER_CWD: options.workspaceDir,
    };

    const child = spawn(options.resources.nodeExe, [options.resources.serverEntry], {
      cwd: options.resources.server,
      env,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout?.on("data", (chunk) => appendServerLog(logFile, chunk, options.onLog));
    child.stderr?.on("data", (chunk) => appendServerLog(logFile, chunk, options.onLog));

    try {
      await waitForHealth(origin, token, child, 45_000);
      appendFileSync(logFile, `[desktop] server ready ${origin}\n`);
      return {
        child,
        port,
        origin,
        token,
        logFile,
        stop: () => stopChild(child),
        onExit: (listener) => child.once("exit", (code) => listener(code)),
      };
    } catch (cause) {
      lastFailure = cause instanceof Error ? cause.message : String(cause);
      await stopChild(child);
      const logTail = tail(logFile, 30);
      const conflict = /EADDRINUSE|address already in use/i.test(logTail);
      appendFileSync(
        logFile,
        `[desktop] start attempt ${attempt + 1} failed: ${lastFailure}${conflict ? " (port conflict)" : ""}\n`,
      );
      if (!conflict) {
        throw new Error(`${lastFailure}\n${logTail}`);
      }
    }
  }
  throw new Error(`Server failed to start after 3 attempts: ${lastFailure}`);
}
