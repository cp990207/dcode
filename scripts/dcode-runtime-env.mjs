#!/usr/bin/env node
import { resolve } from "node:path";
import {
  buildDcodeRuntimeEnv,
  DCODE_RUNTIME_ENV_KEYS,
} from "../workbench/apps/dcode-desktop/src/dcode-runtime-env.mjs";

const dataIndex = process.argv.indexOf("--data-dir");
if (dataIndex < 0 || !process.argv[dataIndex + 1]) {
  console.error("usage: node scripts/dcode-runtime-env.mjs --data-dir <dir> --shell");
  process.exitCode = 2;
} else {
  const dataDir = resolve(process.argv[dataIndex + 1]);
  const { env } = buildDcodeRuntimeEnv({ dataDir, isolateHome: !process.argv.includes("--keep-home") });
  const quote = (value) => `'${String(value).replace(/'/g, `'\\''`)}'`;
  const managed = new Set(DCODE_RUNTIME_ENV_KEYS.map((key) => key.toUpperCase()));
  // `buildDcodeRuntimeEnv` removes inherited aliases case-insensitively from its
  // returned env, but eval() cannot delete keys that are not re-exported. Emit
  // explicit unsets first so ZCode-only aliases cannot bypass the dcode paths.
  for (const key of Object.keys(process.env).sort()) {
    if (managed.has(key.toUpperCase())) console.log(`unset -- ${quote(key)}`);
  }
  for (const key of DCODE_RUNTIME_ENV_KEYS) {
    if (env[key] !== undefined) console.log(`export ${key}=${quote(env[key])}`);
  }
}
