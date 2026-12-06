import {
  copyFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  symlinkSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, parse } from "node:path";

const PRIVATE_HOME_DIRECTORIES = [".ssh", ".gnupg", ".aws", ".kube", ".docker"];
const PRIVATE_HOME_FILES = [
  ".gitconfig",
  ".bashrc",
  ".bash_profile",
  ".profile",
  ".zshrc",
  ".npmrc",
  ".pypirc",
  ".netrc",
  ".curlrc",
];
const PATH_ENV_KEYS = [
  "ZCODE_DATA_BASE_DIR",
  "ZCODE_STORAGE_DIR",
  "ZCODE_SESSION_DB_PATH",
  "ZCODE_SESSION_DB",
  "ZCODE_LOG_DIR",
  "ZCODE_CREDENTIALS_FILE",
  "ZCODE_PERSONAL_PROVIDER_CONFIG_FILE",
  "ZCODE_BUILTIN_PROVIDER_CONFIG_FILE",
  "ZCODE_BUILTIN_PROVIDER_BUNDLED_CONFIG_FILE",
  "ZCODE_SERVER_ROOT",
  "ZCODE_SERVER_RUNTIME_ROOT",
  "ZCODE_MAILBOX_ROOT",
  "ZCODE_HOME",
  "ZCODE_DESKTOP_HOME_DIR",
];

export const DCODE_RUNTIME_ENV_KEYS = Object.freeze([
  ...PATH_ENV_KEYS,
  "HOME",
  "USERPROFILE",
  "HOMEDRIVE",
  "HOMEPATH",
  "DCODE_REAL_HOME",
  "NODE_ENV",
  "ZCODE_RUNTIME_ENV",
]);

function pathKey(value) {
  return process.platform === "win32"
    ? value.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase()
    : value;
}

export function resolveDcodeRuntimePaths(dataDir) {
  const storageDir = join(dataDir, ".zcode");
  return {
    dataBaseDir: dataDir,
    storageDir,
    sessionDbPath: join(storageDir, "cli", "db", "db.sqlite"),
    logDir: join(storageDir, "cli", "log"),
    mailboxRoot: join(storageDir, "mailbox"),
    credentialsFile: join(storageDir, "v2", "credentials.json"),
    providerConfigFile: join(storageDir, "v2", "provider_config.json"),
    telemetryHome: storageDir,
    desktopHomeDir: dataDir,
  };
}

/**
 * ZCode still has user-level MCP/skills/commands/plugin paths that only read
 * HOME/USERPROFILE. Give the dcode runtime a private home, but keep common tool
 * credentials/config reachable without ever linking the .zcode directory.
 */
export function prepareDcodeHome(dataDir, realHome = homedir()) {
  if (pathKey(dataDir) === pathKey(realHome)) return;
  mkdirSync(dataDir, { recursive: true });
  const linkDirectory = (name) => {
    const source = join(realHome, name);
    const target = join(dataDir, name);
    if (!existsSync(source) || existsSync(target)) return;
    try {
      mkdirSync(dirname(target), { recursive: true });
      symlinkSync(source, target, process.platform === "win32" ? "junction" : "dir");
    } catch {
      // Optional tool configuration must not block startup.
    }
  };
  const linkFile = (name) => {
    const source = join(realHome, name);
    const target = join(dataDir, name);
    if (!existsSync(source) || existsSync(target)) return;
    try {
      mkdirSync(dirname(target), { recursive: true });
      linkSync(source, target);
    } catch {
      try {
        copyFileSync(source, target);
      } catch {
        // Optional tool configuration must not block startup.
      }
    }
  };
  for (const name of PRIVATE_HOME_DIRECTORIES) linkDirectory(name);
  for (const name of PRIVATE_HOME_FILES) linkFile(name);
}

function deleteEnvCaseInsensitive(env, key) {
  for (const candidate of Object.keys(env)) {
    if (candidate.toUpperCase() === key.toUpperCase()) delete env[candidate];
  }
}

export function buildDcodeRuntimeEnv({ dataDir, env = process.env, realHome = homedir(), isolateHome = true }) {
  const next = { ...env };
  for (const key of PATH_ENV_KEYS) deleteEnvCaseInsensitive(next, key);
  const paths = resolveDcodeRuntimePaths(dataDir);
  if (isolateHome) prepareDcodeHome(dataDir, realHome);
  const parsed = parse(dataDir);
  Object.assign(next, {
    ...(isolateHome
      ? {
          HOME: dataDir,
          USERPROFILE: dataDir,
          ...(process.platform === "win32"
            ? {
                HOMEDRIVE: parsed.root.replace(/[\\/]+$/, ""),
                HOMEPATH: dataDir.slice(parsed.root.length),
              }
            : {}),
        }
      : {}),
    DCODE_REAL_HOME: realHome,
    NODE_ENV: "production",
    ZCODE_RUNTIME_ENV: "production",
    ZCODE_DATA_BASE_DIR: paths.dataBaseDir,
    ZCODE_STORAGE_DIR: paths.storageDir,
    ZCODE_SESSION_DB_PATH: paths.sessionDbPath,
    ZCODE_LOG_DIR: paths.logDir,
    ZCODE_MAILBOX_ROOT: paths.mailboxRoot,
    ZCODE_CREDENTIALS_FILE: paths.credentialsFile,
    ZCODE_PERSONAL_PROVIDER_CONFIG_FILE: paths.providerConfigFile,
    ZCODE_HOME: paths.telemetryHome,
    ZCODE_DESKTOP_HOME_DIR: paths.desktopHomeDir,
  });
  return { env: next, paths, realHome };
}
