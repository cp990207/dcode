import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
} from "node:fs";
import { join } from "node:path";

const MAX_LOG_BYTES = 5 * 1024 * 1024;

export interface DesktopLogger {
  file: string;
  info: (message: string, fields?: Record<string, unknown>) => void;
  error: (message: string, fields?: Record<string, unknown>) => void;
}

function rotate(file: string): void {
  if (!existsSync(file)) return;
  try {
    if (statSync(file).size <= MAX_LOG_BYTES) return;
    renameSync(file, `${file}.1`);
  } catch {
    /* Logging must never block startup. */
  }
}

function format(message: string, fields?: Record<string, unknown>): string {
  const suffix = fields ? ` ${JSON.stringify(fields)}` : "";
  return `[${new Date().toISOString()}] ${message}${suffix}\n`;
}

export function createLogger(dir: string, name: string): DesktopLogger {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, name);
  rotate(file);
  return {
    file,
    info(message, fields) {
      const line = format(message, fields);
      try {
        appendFileSync(file, line);
      } catch {
        /* ignore */
      }
      if (!process.env.DCODE_DESKTOP_QUIET) process.stdout.write(line);
    },
    error(message, fields) {
      const line = format(message, fields);
      try {
        appendFileSync(file, line);
      } catch {
        /* ignore */
      }
      process.stderr.write(line);
    },
  };
}

export function serverLogFile(logDir: string): string {
  mkdirSync(logDir, { recursive: true });
  const file = join(logDir, "server.log");
  rotate(file);
  return file;
}

export function tail(file: string, lines = 20): string {
  try {
    return readFileSync(file, "utf8").split(/\r?\n/).slice(-lines).join("\n");
  } catch {
    return "";
  }
}
