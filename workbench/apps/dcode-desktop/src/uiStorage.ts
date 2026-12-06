import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const KEY_PREFIX = "dcode-";
const MAX_KEY_LENGTH = 512;
const MAX_VALUE_BYTES = 256 * 1024;

export interface DesktopUiStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): boolean;
  removeItem(key: string): boolean;
}

function validKey(key: string): boolean {
  return typeof key === "string" && key.startsWith(KEY_PREFIX) && key.length <= MAX_KEY_LENGTH;
}

function parseValues(raw: string): Record<string, string> {
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (validKey(key) && typeof value === "string" && Buffer.byteLength(value) <= MAX_VALUE_BYTES) {
      values[key] = value;
    }
  }
  return values;
}

/**
 * Main-process owner for renderer preferences. The desktop server uses a
 * random port, so origin-scoped localStorage cannot survive restarts. Keep the
 * file format deliberately small and reject keys outside the dcode namespace.
 */
export function createUiStorage(file: string): DesktopUiStorage {
  let values: Record<string, string> | null = null;

  const load = (): Record<string, string> => {
    if (values) return values;
    values = {};
    try {
      if (existsSync(file)) values = parseValues(readFileSync(file, "utf8"));
    } catch {
      // A corrupt preference file must not prevent the app from starting.
      values = {};
    }
    return values;
  };

  const persist = (): boolean => {
    const current = load();
    const temp = `${file}.${process.pid}.tmp`;
    try {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(temp, `${JSON.stringify(current, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
      renameSync(temp, file);
      return true;
    } catch {
      try {
        rmSync(temp, { force: true });
      } catch {
        /* best-effort temp cleanup */
      }
      return false;
    }
  };

  return {
    getItem(key) {
      if (!validKey(key)) return null;
      return load()[key] ?? null;
    },
    setItem(key, value) {
      if (!validKey(key) || typeof value !== "string" || Buffer.byteLength(value) > MAX_VALUE_BYTES) {
        return false;
      }
      const current = load();
      const previous = current[key];
      current[key] = value;
      if (persist()) return true;
      if (previous === undefined) delete current[key];
      else current[key] = previous;
      return false;
    },
    removeItem(key) {
      if (!validKey(key)) return false;
      const current = load();
      const previous = current[key];
      if (previous === undefined) return true;
      delete current[key];
      if (persist()) return true;
      current[key] = previous;
      return false;
    },
  };
}
