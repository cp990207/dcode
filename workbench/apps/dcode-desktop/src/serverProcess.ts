import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { buildDcodeRuntimeEnv } from "./dcode-runtime-env.mjs";
import type { DesktopResources } from "./paths";
import { serverLogFile, tail } from "./logger";

export type ServerStartStage = "preparing" | "spawning" | "health-check" | "ready" | "retry";

export interface ServerStartOptions {
  resources: DesktopResources;
  dataDir: string;
  workspaceDir: string;
  logDir: string;
  onLog?: (line: string) => void;
  onProgress?: (stage: ServerStartStage, detail: string) => void;
  signal?: AbortSignal;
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

export function buildServerEnvironment(
  options: ServerStartOptions,
  port: number,
  token: string,
): NodeJS.ProcessEnv {
  const { env } = buildDcodeRuntimeEnv({
    dataDir: options.dataDir,
    env: process.env,
    realHome: homedir(),
  });
  return {
    ...env,
    PORT: String(port),
    ZCODE_SERVER_HOST: "127.0.0.1",
    ZCODE_SERVER_AUTH_TOKEN: token,
    ZCODE_WEB_STATIC_ROOT: options.resources.ui,
    ZCODE_SERVER_WORKSPACE: options.workspaceDir,
    ZCODE_RUNTIME_HOST_PATH: options.resources.runtimeHost,
    ZCODE_AGENT_SERVER_COMMAND: options.resources.nodeExe,
    ZCODE_AGENT_SERVER_ARGS_JSON: JSON.stringify([
      options.resources.agentBundle,
      "app-server",
      "--stdio",
    ]),
    ZCODE_AGENT_SERVER_CWD: options.workspaceDir,
  };
}

export function readLastServerPort(logFile: string): number | undefined {
  try {
    const matches = [...readFileSync(logFile, "utf8").matchAll(/\[desktop\] server ready http:\/\/127\.0\.0\.1:(\d+)/g)];
    const candidate = Number(matches.at(-1)?.[1]);
    return Number.isInteger(candidate) && candidate > 0 && candidate <= 65535 ? candidate : undefined;
  } catch {
    return undefined;
  }
}

function listenOn(port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      const address = server.address();
      const actual = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(actual));
    });
  });
}

export async function findFreePort(preferredPort?: number): Promise<number> {
  if (preferredPort) {
    try {
      return await listenOn(preferredPort);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EADDRINUSE") throw error;
    }
  }
  return listenOn(0);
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

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new Error("Server startup aborted");
}

async function waitForHealth(
  origin: string,
  token: string,
  child: ChildProcess,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<any> {
  const deadline = Date.now() + timeoutMs;
  let lastError = "";
  while (Date.now() < deadline) {
    throwIfAborted(signal);
    if (child.exitCode !== null) {
      throw new Error(`Server exited before ready (code ${child.exitCode})`);
    }
    try {
      const response = await fetch(`${origin}/api/server-info`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        signal: signal
          ? AbortSignal.any([signal, AbortSignal.timeout(1000)])
          : AbortSignal.timeout(1000),
      });
      if (response.ok) return response.json();
      lastError = `HTTP ${response.status}`;
    } catch (cause) {
      lastError = cause instanceof Error ? cause.message : String(cause);
    }
    await sleep(100);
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
  options.onProgress?.("preparing", "准备 dcode 独立数据目录与本地运行环境");
  mkdirSync(options.dataDir, { recursive: true });
  mkdirSync(options.workspaceDir, { recursive: true });
  mkdirSync(options.logDir, { recursive: true });
  const previousLog = join(options.logDir, "server.log");
  const preferredPort =
    readLastServerPort(previousLog) ?? readLastServerPort(`${previousLog}.1`);
  const logFile = serverLogFile(options.logDir);

  let lastFailure = "";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    throwIfAborted(options.signal);
    const port = await findFreePort(attempt === 0 ? preferredPort : undefined);
    throwIfAborted(options.signal);
    const origin = `http://127.0.0.1:${port}`;
    const token = randomBytes(32).toString("base64url");
    options.onProgress?.(
      "spawning",
      attempt === 0 ? "启动本地 ZCode 服务" : `端口冲突，正在重试（${attempt + 1}/3）`,
    );
    const env = buildServerEnvironment(options, port, token);

    const child = spawn(options.resources.nodeExe, [options.resources.serverEntry], {
      cwd: options.resources.server,
      env,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout?.on("data", (chunk) => appendServerLog(logFile, chunk, options.onLog));
    child.stderr?.on("data", (chunk) => appendServerLog(logFile, chunk, options.onLog));

    try {
      options.onProgress?.("health-check", "等待本地服务通过健康检查");
      await waitForHealth(origin, token, child, 45_000, options.signal);
      throwIfAborted(options.signal);
      appendFileSync(logFile, `[desktop] server ready ${origin}\n`);
      options.onProgress?.("ready", "本地服务已就绪");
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
      throwIfAborted(options.signal);
      const logTail = tail(logFile, 30);
      const conflict = /EADDRINUSE|address already in use/i.test(logTail);
      appendFileSync(
        logFile,
        `[desktop] start attempt ${attempt + 1} failed: ${lastFailure}${conflict ? " (port conflict)" : ""}\n`,
      );
      options.onProgress?.("retry", lastFailure);
      if (!conflict) {
        throw new Error(`${lastFailure}\n${logTail}`);
      }
    }
  }
  throw new Error(`Server failed to start after 3 attempts: ${lastFailure}`);
}
