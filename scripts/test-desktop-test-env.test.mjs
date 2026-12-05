import assert from "node:assert/strict";
import test from "node:test";
import { desktopTestEnv } from "./lib/desktop-test-env.mjs";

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
