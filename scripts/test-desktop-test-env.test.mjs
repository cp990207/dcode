import assert from "node:assert/strict";
import test from "node:test";
import { desktopTestEnv } from "./lib/desktop-test-env.mjs";

test("desktop test env supplies an isolated credential secret by default", () => {
  const previous = process.env.ZCODE_CREDENTIAL_SECRET;
  const previousFile = process.env.ZCODE_CREDENTIAL_SECRET_FILE;
  try {
    delete process.env.ZCODE_CREDENTIAL_SECRET;
    delete process.env.ZCODE_CREDENTIAL_SECRET_FILE;
    const env = desktopTestEnv();
    assert.ok(String(env.ZCODE_CREDENTIAL_SECRET).length >= 32);
    assert.equal(env.ZCODE_CREDENTIAL_SECRET_FILE, undefined);
  } finally {
    if (previous === undefined) delete process.env.ZCODE_CREDENTIAL_SECRET;
    else process.env.ZCODE_CREDENTIAL_SECRET = previous;
    if (previousFile === undefined) delete process.env.ZCODE_CREDENTIAL_SECRET_FILE;
    else process.env.ZCODE_CREDENTIAL_SECRET_FILE = previousFile;
  }
});

test("desktop test env preserves explicit credential secret sources", () => {
  const explicit = desktopTestEnv({ ZCODE_CREDENTIAL_SECRET: "explicit-test-secret" });
  assert.equal(explicit.ZCODE_CREDENTIAL_SECRET, "explicit-test-secret");
  const file = desktopTestEnv({ ZCODE_CREDENTIAL_SECRET_FILE: "C:\\test\\secret.txt" });
  assert.equal(file.ZCODE_CREDENTIAL_SECRET_FILE, "C:\\test\\secret.txt");
  assert.equal(file.ZCODE_CREDENTIAL_SECRET, undefined);
});

test("desktop test env removes ELECTRON_RUN_AS_NODE case-insensitively", () => {
  const previous = process.env.ELECTRON_RUN_AS_NODE;
  const previousMixed = process.env.Electron_Run_As_Node;
  try {
    process.env.ELECTRON_RUN_AS_NODE = "1";
    process.env.Electron_Run_As_Node = "1";
    const env = desktopTestEnv({ DCODE_DESKTOP_QUIET: "1" });
    assert.equal(Object.keys(env).some((key) => key.toLowerCase() === "electron_run_as_node"), false);
    assert.equal(env.DCODE_DESKTOP_QUIET, "1");
  } finally {
    if (previous === undefined) delete process.env.ELECTRON_RUN_AS_NODE;
    else process.env.ELECTRON_RUN_AS_NODE = previous;
    if (previousMixed === undefined) delete process.env.Electron_Run_As_Node;
    else process.env.Electron_Run_As_Node = previousMixed;
  }
});
