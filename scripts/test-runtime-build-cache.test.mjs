import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import {
  computeRuntimeFingerprint,
  isRuntimeBuildCurrent,
  writeRuntimeBuildStamp,
} from "./runtime-build-cache.mjs";

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function withFixture(run) {
  const root = mkdtempSync(join(tmpdir(), "dcode-runtime-cache-"));
  const wc = join(root, "workbench", ".work", "zcode");
  try {
    write(join(root, "workbench", "patches", "core.patch"), "patch-v1\n");
    write(join(wc, ".dcode-source.json"), '{"commit":"core-v1"}\n');
    write(join(wc, "package.json"), '{"packageManager":"pnpm@10.33.2"}\n');
    write(join(wc, "pnpm-lock.yaml"), "lockfile-v1\n");
    write(join(wc, "packages", "server", "src", "entry.ts"), "export const server = 1;\n");
    write(join(wc, "packages", "bundled-skills", "skills", "dynamic-workflows", "SKILL.md"), "skill-v1\n");
    write(join(wc, "scripts", "prepare-runtime.sh"), "runtime-v1\n");
    write(join(wc, "apps", "zcode-cli", "packages", "cli", "src", "main.ts"), "export const cli = 1;\n");
    write(join(wc, "packages", "server", "dist", "entry-http.js"), "server-dist\n");
    write(join(wc, "apps", "zcode-cli", "packages", "cli", "dist", "zcode.cjs"), "cli-dist\n");
    write(
      join(wc, "packages", "desktop", "bundled-agents", `${process.platform}-${process.arch}`, "glm", "zcode.cjs"),
      "bundled-dist\n",
    );
    write(
      join(wc, "packages", "desktop", "bundled-agents", `${process.platform}-${process.arch}`, "glm", "packages", "bundled-skills", "skills", "dynamic-workflows", "SKILL.md"),
      "skill\n",
    );
    write(
      join(wc, "packages", "desktop", "bundled-agents", `${process.platform}-${process.arch}`, "glm", "packages", "zcode-guide-plugin", ".zcode-plugin", "plugin.json"),
      "{}\n",
    );
    write(
      join(wc, "packages", "desktop", "bundled-agents", `${process.platform}-${process.arch}`, "glm", "packages", "node-repl-host", "dist", "mcp", "server.js"),
      "node-repl\n",
    );
    write(
      join(wc, "packages", "desktop", "bundled-agents", `${process.platform}-${process.arch}`, "glm", "packages", "browser-use-plugin", "scripts", "browser-client.mjs"),
      "browser-client\n",
    );
    return run({ root, wc });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("runtime cache is stale without a stamp and current after a matching stamp", () => {
  withFixture(({ root, wc }) => {
    assert.equal(isRuntimeBuildCurrent({ root, wc }), false);
    writeRuntimeBuildStamp({ root, wc });
    assert.equal(isRuntimeBuildCurrent({ root, wc }), true);
  });
});

test("runtime cache invalidates when Server or CLI source changes", () => {
  withFixture(({ root, wc }) => {
    writeRuntimeBuildStamp({ root, wc });
    const before = computeRuntimeFingerprint({ root, wc });
    write(join(wc, "packages", "server", "src", "entry.ts"), "export const server = 2;\n");
    const afterServer = computeRuntimeFingerprint({ root, wc });
    assert.notEqual(afterServer, before);
    assert.equal(isRuntimeBuildCurrent({ root, wc }), false);

    writeRuntimeBuildStamp({ root, wc });
    write(join(wc, "apps", "zcode-cli", "packages", "cli", "src", "main.ts"), "export const cli = 2;\n");
    assert.notEqual(computeRuntimeFingerprint({ root, wc }), afterServer);
    assert.equal(isRuntimeBuildCurrent({ root, wc }), false);
  });
});

test("runtime cache invalidates when documentation or shell runtime assets change", () => {
  withFixture(({ root, wc }) => {
    writeRuntimeBuildStamp({ root, wc });
    write(join(wc, "packages", "bundled-skills", "skills", "dynamic-workflows", "SKILL.md"), "skill-v2\n");
    assert.equal(isRuntimeBuildCurrent({ root, wc }), false);

    writeRuntimeBuildStamp({ root, wc });
    write(join(wc, "scripts", "prepare-runtime.sh"), "runtime-v2\n");
    assert.equal(isRuntimeBuildCurrent({ root, wc }), false);
  });
});

test("runtime cache invalidates when a core patch or lockfile changes", () => {
  withFixture(({ root, wc }) => {
    writeRuntimeBuildStamp({ root, wc });
    write(join(root, "workbench", "patches", "core.patch"), "patch-v2\n");
    assert.equal(isRuntimeBuildCurrent({ root, wc }), false);

    writeRuntimeBuildStamp({ root, wc });
    write(join(wc, "pnpm-lock.yaml"), "lockfile-v2\n");
    assert.equal(isRuntimeBuildCurrent({ root, wc }), false);
  });
});

test("runtime cache invalidates when a required build output is missing", () => {
  withFixture(({ root, wc }) => {
    writeRuntimeBuildStamp({ root, wc });
    rmSync(join(wc, "apps", "zcode-cli", "packages", "cli", "dist", "zcode.cjs"));
    assert.equal(isRuntimeBuildCurrent({ root, wc }), false);
  });
});

test("runtime cache invalidates when a stamped build output is modified", () => {
  withFixture(({ root, wc }) => {
    writeRuntimeBuildStamp({ root, wc });
    write(join(wc, "apps", "zcode-cli", "packages", "cli", "dist", "zcode.cjs"), "corrupted-dist\n");
    assert.equal(isRuntimeBuildCurrent({ root, wc }), false);
  });
});

test("runtime cache invalidates when a bundled capability asset is missing", () => {
  withFixture(({ root, wc }) => {
    writeRuntimeBuildStamp({ root, wc });
    rmSync(
      join(
        wc,
        "packages",
        "desktop",
        "bundled-agents",
        `${process.platform}-${process.arch}`,
        "glm",
        "packages",
        "bundled-skills",
        "skills",
        "dynamic-workflows",
        "SKILL.md",
      ),
    );
    assert.equal(isRuntimeBuildCurrent({ root, wc }), false);
  });
});
