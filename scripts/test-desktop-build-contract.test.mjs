import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import {
  assertDesktopAgentBundle,
  assertNoPrunedArtifacts,
  computeStageTreeHash,
  isPrunedBuildArtifact,
  packageFilter,
} from "./stage-desktop-resources.mjs";

function withTempDir(run) {
  const directory = mkdtempSync(join(tmpdir(), "dcode-stage-contract-"));
  try {
    return run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

test("prunes only explicit debug and intermediate extensions", () => {
  for (const extension of [".map", ".pdb", ".obj", ".iobj", ".ipdb", ".tlog"]) {
    assert.equal(isPrunedBuildArtifact(`asset${extension}`), true, extension);
  }
  for (const extension of [".node", ".dll", ".exe", ".wasm", ".js", ".json"]) {
    assert.equal(isPrunedBuildArtifact(`asset${extension}`), false, extension);
  }
});

test("node-pty filter keeps win32-x64 runtime and removes other platforms/build trees", () => {
  const packageDir = join(tmpdir(), "node-pty");
  const filter = packageFilter("node-pty", packageDir, join(tmpdir(), "stage"));
  assert.equal(filter(join(packageDir, "prebuilds/win32-x64/pty.node")), true);
  assert.equal(filter(join(packageDir, "prebuilds/win32-x64/conpty/conpty.dll")), true);
  assert.equal(filter(join(packageDir, "prebuilds/linux-x64/pty.node")), false);
  assert.equal(filter(join(packageDir, "build/Release/pty.node")), false);
  assert.equal(filter(join(packageDir, "binding.gyp")), false);
});

test("ssh2 filter keeps native Release binary but removes obj/src/test artifacts", () => {
  const packageDir = join(tmpdir(), "ssh2");
  const filter = packageFilter("ssh2", packageDir, join(tmpdir(), "stage"));
  assert.equal(
    filter(join(packageDir, "lib/protocol/crypto/build/Release/sshcrypto.node")),
    true,
  );
  assert.equal(filter(join(packageDir, "lib/protocol/crypto/build/Release/sshcrypto.pdb")), false);
  assert.equal(filter(join(packageDir, "lib/protocol/crypto/build/Release/obj/binding.obj")), false);
  assert.equal(filter(join(packageDir, "lib/protocol/crypto/src/binding.cc")), false);
  assert.equal(filter(join(packageDir, "test/unit.js")), false);
});

test("desktop agent bundle rejects sourcemap files and sourceMappingURL comments", () => {
  withTempDir((directory) => {
    const bundle = join(directory, "zcode.cjs");
    write(bundle, "console.log('ok');\n");
    assert.doesNotThrow(() => assertDesktopAgentBundle(bundle));
    write(`${bundle}.map`, "{}");
    assert.throws(() => assertDesktopAgentBundle(bundle), /sourcemap/);
    rmSync(`${bundle}.map`);
    write(bundle, "console.log('ok');\n//# sourceMappingURL=zcode.cjs.map\n");
    assert.throws(() => assertDesktopAgentBundle(bundle), /sourceMappingURL/);
  });
});

test("staging scan rejects debug artifacts but accepts native runtime files", () => {
  withTempDir((directory) => {
    write(join(directory, "pty.node"), "native");
    assert.doesNotThrow(() => assertNoPrunedArtifacts(directory));
    write(join(directory, "conpty.pdb"), "debug");
    assert.throws(() => assertNoPrunedArtifacts(directory), /调试\/中间文件/);
    rmSync(join(directory, "conpty.pdb"));
    assert.doesNotThrow(() => assertNoPrunedArtifacts(directory));
  });
});

test("stage tree hash is deterministic and changes when runtime content changes", () => {
  withTempDir((directory) => {
    write(join(directory, "ui/index.html"), "<div id=\"root\"></div>");
    write(join(directory, "server/entry-http.js"), "console.log('server');");
    write(join(directory, "server/zcode.cjs"), "console.log('agent');");
    write(join(directory, "node/node.exe"), "node");
    write(join(directory, "tools/runtime-host/zcode-runtime-host.exe"), "host");
    write(join(directory, "icon.png"), "icon");
    const first = computeStageTreeHash(directory);
    assert.equal(computeStageTreeHash(directory), first);
    write(join(directory, "server/zcode.cjs"), "console.log('agent2');");
    assert.notEqual(computeStageTreeHash(directory), first);
    assert.equal(existsSync(join(directory, "server/zcode.cjs")), true);
  });
});

test("desktop build entrypoint rebuilds Server and official Agent runtime assets", () => {
  const script = readFileSync(new URL("./build-desktop.sh", import.meta.url), "utf8");
  assert.match(script, /pnpm --filter @zcode\/server build/);
  assert.match(script, /prepare-agent-node-bundle\.mjs/);
  assert.match(script, /Windows tar/);
  assert.match(script, /publish-desktop-artifacts\.mjs/);
  assert.match(script, /--publish never/);
  assert.doesNotMatch(script, /\|\| true/);
});

test("desktop staging keeps official plugins and bundled skills beside zcode.cjs", () => {
  const script = readFileSync(new URL("./stage-desktop-resources.mjs", import.meta.url), "utf8");
  assert.match(script, /bundled-agents/);
  assert.match(script, /copyDir\(AGENT_RUNTIME_DIR, join\(OUT, "server"\)/);
  assert.match(script, /server\/packages\/bundled-skills\/skills\/dynamic-workflows\/SKILL\.md/);
  assert.match(script, /server\/packages\/zcode-guide-plugin\/\.zcode-plugin\/plugin\.json/);
  assert.match(script, /server\/packages\/node-repl-host\/dist\/mcp\/server\.js/);
});

test("portable target keeps one Electron splash and avoids the 7z double write", () => {
  const config = readFileSync(
    new URL("../workbench/apps/dcode-desktop/electron-builder.config.cjs", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(config, /splashImage\s*:/);
  assert.match(config, /useZip:\s*true/);
  assert.match(config, /src\/startup\.html/);
  assert.match(config, /stage", "server"/);
  assert.match(config, /packaged desktop capability asset missing/);
});

test("startup splash exposes one transparent visual surface around the card", () => {
  const main = readFileSync(
    new URL("../workbench/apps/dcode-desktop/src/main.ts", import.meta.url),
    "utf8",
  );
  const splash = main.slice(
    main.indexOf("function createSplashWindow"),
    main.indexOf("function createWindow"),
  );
  assert.match(splash, /frame:\s*false/);
  assert.match(splash, /alwaysOnTop:\s*true/);
  assert.match(splash, /transparent:\s*true/);
  assert.match(splash, /backgroundColor:\s*["']#00000000["']/);

  const html = readFileSync(
    new URL("../workbench/apps/dcode-desktop/src/startup.html", import.meta.url),
    "utf8",
  );
  assert.match(html, /html,\s*body\s*\{[^}]*background:\s*transparent/s);
  assert.match(html, /body\s*\{[^}]*background:\s*transparent/s);
  assert.doesNotMatch(html, /--bg\s*:/);
  assert.match(html, /\.card\s*\{[^}]*background:\s*var\(--surface\)/s);
});

test("app shell locks document scrolling and contains conversation overscroll", () => {
  const css = readFileSync(
    new URL("../workbench/apps/dcode-ui/src/styles.css", import.meta.url),
    "utf8",
  );
  assert.match(css, /html,\s*body,\s*#root\s*\{[^}]*overflow:\s*hidden/s);
  assert.match(css, /\.app\s*\{[^}]*overflow:\s*hidden/s);
  assert.match(css, /\.conversation,\s*\.trace\s*\{[^}]*overscroll-behavior:\s*contain/s);
});
