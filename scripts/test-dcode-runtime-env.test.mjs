import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  buildDcodeRuntimeEnv,
  prepareDcodeHome,
  resolveDcodeRuntimePaths,
} from "../workbench/apps/dcode-desktop/src/dcode-runtime-env.mjs";

function withTempDir(run) {
  const directory = mkdtempSync(join(tmpdir(), "dcode-runtime-env-"));
  try {
    return run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test("resolves every ZCode metadata path below the dcode data root", () => {
  withTempDir((directory) => {
    const dataDir = join(directory, "data");
    const paths = resolveDcodeRuntimePaths(dataDir);
    assert.equal(paths.storageDir, join(dataDir, ".zcode"));
    assert.equal(paths.sessionDbPath, join(dataDir, ".zcode", "cli", "db", "db.sqlite"));
    assert.equal(paths.logDir, join(dataDir, ".zcode", "cli", "log"));
    assert.equal(paths.mailboxRoot, join(dataDir, ".zcode", "mailbox"));
    assert.equal(paths.credentialsFile, join(dataDir, ".zcode", "v2", "credentials.json"));
    assert.equal(paths.providerConfigFile, join(dataDir, ".zcode", "v2", "provider_config.json"));
  });
});

test("overrides inherited ZCode paths and HOME without touching the caller env", () => {
  withTempDir((directory) => {
    const dataDir = join(directory, "data");
    const realHome = join(directory, "real-home");
    const source = {
      HOME: realHome,
      USERPROFILE: realHome,
      ZCODE_DATA_BASE_DIR: join(realHome, "wrong-data"),
      zcode_storage_dir: join(realHome, "wrong-storage"),
      ZCODE_SESSION_DB_PATH: join(realHome, "wrong.sqlite"),
      ZCODE_SESSION_DB: join(realHome, "legacy.sqlite"),
      ZCODE_LOG_DIR: join(realHome, "wrong-log"),
      ZCODE_MAILBOX_ROOT: join(realHome, "wrong-mailbox"),
      ZCODE_CREDENTIALS_FILE: join(realHome, "wrong-credentials.json"),
      ZCODE_PERSONAL_PROVIDER_CONFIG_FILE: join(realHome, "wrong-provider.json"),
      ZCODE_BUILTIN_PROVIDER_CONFIG_FILE: join(realHome, "wrong-builtin.json"),
      ZCODE_SERVER_ROOT: join(realHome, "wrong-server"),
      ZCODE_HOME: join(realHome, "wrong-home"),
      ZCODE_DESKTOP_HOME_DIR: join(realHome, "wrong-desktop-home"),
    };
    const result = buildDcodeRuntimeEnv({ dataDir, env: source, realHome });
    assert.equal(result.env.HOME, dataDir);
    assert.equal(result.env.USERPROFILE, dataDir);
    assert.equal(result.env.DCODE_REAL_HOME, realHome);
    assert.equal(result.env.ZCODE_STORAGE_DIR, join(dataDir, ".zcode"));
    assert.equal(result.env.ZCODE_SESSION_DB_PATH, join(dataDir, ".zcode", "cli", "db", "db.sqlite"));
    assert.equal(result.env.ZCODE_LOG_DIR, join(dataDir, ".zcode", "cli", "log"));
    assert.equal(result.env.ZCODE_MAILBOX_ROOT, join(dataDir, ".zcode", "mailbox"));
    assert.equal(result.env.ZCODE_CREDENTIALS_FILE, join(dataDir, ".zcode", "v2", "credentials.json"));
    assert.equal(result.env.ZCODE_PERSONAL_PROVIDER_CONFIG_FILE, join(dataDir, ".zcode", "v2", "provider_config.json"));
    assert.equal(result.env.ZCODE_SESSION_DB, undefined);
    assert.equal(result.env.zcode_storage_dir, undefined);
    assert.equal(result.env.ZCODE_BUILTIN_PROVIDER_CONFIG_FILE, undefined);
    assert.equal(result.env.ZCODE_SERVER_ROOT, undefined);
    assert.equal(source.HOME, realHome);
    assert.equal(source.ZCODE_SESSION_DB, join(realHome, "legacy.sqlite"));
  });
});

test("shell wrapper unsets inherited ZCode aliases before exporting safe paths", () => {
  withTempDir((directory) => {
    const dataDir = join(directory, "data");
    const wrapper = new URL("./dcode-runtime-env.mjs", import.meta.url);
    const result = spawnSync(
      process.execPath,
      [fileURLToPath(wrapper), "--data-dir", dataDir, "--keep-home", "--shell"],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          ZCODE_SESSION_DB: join(directory, "sentinel.sqlite"),
          zcode_session_db: join(directory, "sentinel-lower.sqlite"),
          ZCODE_MAILBOX_ROOT: join(directory, "sentinel-mailbox"),
        },
      },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /unset -- 'ZCODE_SESSION_DB'/);
    if (process.platform !== "win32") {
      assert.match(result.stdout, /unset -- 'zcode_session_db'/);
    }
    assert.match(result.stdout, /unset -- 'ZCODE_MAILBOX_ROOT'/);
    assert.match(result.stdout, /export ZCODE_SESSION_DB_PATH=/);
    assert.match(result.stdout, /export ZCODE_MAILBOX_ROOT=/);
    assert.doesNotMatch(result.stdout, /export ZCODE_SESSION_DB=/);
  });
});

test("private home preserves safe tool links but never links .zcode", () => {
  withTempDir((directory) => {
    const realHome = join(directory, "real-home");
    const dataDir = join(directory, "data");
    mkdirSync(join(realHome, ".ssh"), { recursive: true });
    mkdirSync(join(realHome, ".zcode"), { recursive: true });
    writeFileSync(join(realHome, ".gitconfig"), "[user]\nname = sentinel\n");
    writeFileSync(join(realHome, ".zcode", "sentinel.txt"), "do-not-link");
    prepareDcodeHome(dataDir, realHome);
    assert.equal(existsSync(join(dataDir, ".ssh")), true);
    assert.equal(readFileSync(join(dataDir, ".gitconfig"), "utf8"), "[user]\nname = sentinel\n");
    assert.equal(existsSync(join(dataDir, ".zcode")), false);
  });
});
