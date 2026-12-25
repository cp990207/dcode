import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import {
  assertDesktopAgentBundle,
  assertNoPrunedArtifacts,
  computeStageTreeHash,
  isPrunedBuildArtifact,
  makeBrandIcon,
  packageFilter,
  verifyStagedManifest,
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

test("staging manifest accepts a freshly computed tree hash and rejects a mismatched one", () => {
  withTempDir((directory) => {
    for (const file of [
      "ui/index.html",
      "node/node.exe",
      "tools/runtime-host/zcode-runtime-host.exe",
      "icon.png",
      "server/node_modules/node-pty/prebuilds/win32-x64/pty.node",
      "server/node_modules/node-pty/prebuilds/win32-x64/conpty.node",
      "server/node_modules/node-pty/prebuilds/win32-x64/conpty_console_list.node",
      "server/node_modules/node-pty/prebuilds/win32-x64/conpty/conpty.dll",
      "server/node_modules/node-pty/prebuilds/win32-x64/winpty.dll",
      "server/node_modules/ssh2/lib/protocol/crypto/build/Release/sshcrypto.node",
      "server/node_modules/@napi-rs/keyring-win32-x64-msvc/keyring.win32-x64-msvc.node",
      "server/packages/bundled-skills/skills/dynamic-workflows/SKILL.md",
      "server/packages/zcode-guide-plugin/.zcode-plugin/plugin.json",
      "server/packages/node-repl-host/dist/mcp/server.js",
      "server/packages/browser-use-plugin/scripts/browser-client.mjs",
    ]) {
      write(join(directory, file), file);
    }
    const treeHash = computeStageTreeHash(directory);
    write(
      join(directory, "manifest.json"),
      JSON.stringify({ agentBuildMode: "desktop-agent", treeHash, files: {} }),
    );
    assert.doesNotThrow(() => verifyStagedManifest(directory, { expectedTreeHash: treeHash }));
    assert.throws(
      () => verifyStagedManifest(directory, { expectedTreeHash: "mismatch" }),
      /treeHash 不匹配/,
    );
  });
});

test("desktop build entrypoint rebuilds or hash-validates Server and official Agent runtime assets", () => {
  const script = readFileSync(new URL("./build-desktop.sh", import.meta.url), "utf8");
  assert.match(script, /pnpm --filter @zcode\/server build/);
  assert.match(script, /prepare-agent-node-bundle\.mjs/);
  assert.match(script, /runtime-build-cache\.mjs"? check/);
  assert.match(script, /runtime-build-cache\.mjs"? stamp/);
  assert.match(script, /DCODE_FORCE_RUNTIME_BUILD/);
  const desktopBuild = script.indexOf('stage "== 3/6 构建桌面主进程"');
  const desktopCommand = script.indexOf('pnpm --filter @dcode/desktop build', desktopBuild);
  assert.ok(desktopBuild >= 0 && desktopCommand > desktopBuild);
  assert.match(script.slice(desktopBuild, desktopCommand), /cd "\$WC"/);
  assert.match(script, /Windows tar/);
  assert.match(script, /publish-desktop-artifacts\.mjs/);
  assert.match(script, /DCODE_SKIP_PUBLISH/);
  assert.match(script, /--publish never/);
  assert.doesNotMatch(script, /\|\| true/);
});

test("desktop build invokes prepare-agent-node-bundle exactly once", () => {
  const script = readFileSync(new URL("./build-desktop.sh", import.meta.url), "utf8");
  const executableLines = script
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .join("\n");
  assert.equal(executableLines.match(/prepare-agent-node-bundle\.mjs/g)?.length ?? 0, 1);
  assert.doesNotMatch(executableLines, /scripts\/build-desktop-agent-cli\.mjs/);
});

function loadOfficialPluginRuntimeBuilder(source) {
  const start = source.indexOf("function buildOfficialPluginRuntimes()");
  const end = source.indexOf("\nfunction buildOfficialPluginRuntimeForBootstrap", start);
  assert.ok(start >= 0 && end > start, "prepare script must own buildOfficialPluginRuntimes");
  const functionSource = source.slice(start, end);
  return new Function(
    "officialPluginPackages",
    "isBootstrapWithRemote",
    "platformKey",
    "process",
    "repoRoot",
    "resolve",
    "pnpmRunEnv",
    "runCommand",
    "assertOfficialPluginRuntime",
    "buildOfficialPluginRuntimeForBootstrap",
    `${functionSource}\nreturn buildOfficialPluginRuntimes;`,
  );
}

function exerciseOfficialPluginRuntimeBuilder({
  bootstrap = false,
  turbo = false,
  prebuilt = false,
  missing = false,
  platformKey = "win32-x64",
} = {}) {
  const source = readFileSync(
    new URL("../workbench/.work/zcode/packages/desktop/scripts/prepare-agent-node-bundle.mjs", import.meta.url),
    "utf8",
  );
  const createBuilder = loadOfficialPluginRuntimeBuilder(source);
  const plugins = [
    { packageName: "@zcode/runtime-plugin", requiresRuntime: true },
    { packageName: "@zcode/content-plugin", requiresRuntime: false },
  ];
  const commands = [];
  const bootstraps = [];
  const assertions = [];
  const env = {
    ...(turbo ? { ZCODE_DESKTOP_AGENT_BUILD_MODE: "turbo" } : {}),
    ...(prebuilt ? { ZCODE_DESKTOP_AGENT_PREBUILT: "1" } : {}),
  };
  const build = createBuilder(
    plugins,
    bootstrap,
    platformKey,
    { platform: "win32", arch: "x64", env },
    "/repo",
    resolve,
    {},
    (...args) => commands.push(args),
    (plugin) => {
      assertions.push(plugin.packageName);
      if (missing) throw new Error("missing official plugin runtime");
    },
    (plugin) => bootstraps.push(plugin.packageName),
  );
  const run = build;
  return { run, commands, bootstraps, assertions };
}

test("default prepare path reuses plugin runtimes built and verified by the CLI", () => {
  const result = exerciseOfficialPluginRuntimeBuilder();
  assert.doesNotThrow(result.run);
  assert.equal(result.commands.length, 0, "default prepare must not rebuild CLI-built plugin runtimes");
  assert.equal(result.bootstraps.length, 0);
  assert.deepEqual(result.assertions, ["@zcode/runtime-plugin"]);
});

function loadActualOfficialPluginPackages(source) {
  const start = source.indexOf("const browserUseRequiredRuntimePaths = [");
  const end = source.indexOf("\n];\n// 随 CLI", start);
  assert.ok(start >= 0 && end > start, "official plugin package list must remain explicit");
  return new Function(`${source.slice(start, end + 3)}\nreturn officialPluginPackages;`)();
}

test("default prepare verifies all nine actual plugin runtimes without rebuilding them", () => {
  const source = readFileSync(
    new URL("../workbench/.work/zcode/packages/desktop/scripts/prepare-agent-node-bundle.mjs", import.meta.url),
    "utf8",
  );
  const plugins = loadActualOfficialPluginPackages(source);
  const runtimePlugins = plugins.filter((plugin) => plugin.requiresRuntime);
  assert.equal(runtimePlugins.length, 9);
  const commands = [];
  const assertions = [];
  const createBuilder = loadOfficialPluginRuntimeBuilder(source);
  const build = createBuilder(
    plugins,
    false,
    "win32-x64",
    { platform: "win32", arch: "x64", env: {} },
    "/repo",
    resolve,
    {},
    (...args) => commands.push(args),
    (plugin) => assertions.push(plugin.packageName),
    () => assert.fail("default path must not use bootstrap plugin builds"),
  );
  assert.doesNotThrow(build);
  assert.equal(commands.length, 0);
  assert.deepEqual(assertions, runtimePlugins.map((plugin) => plugin.packageName));
});

test("bootstrap prepare path keeps rebuilding and verifying plugin runtimes", () => {
  const result = exerciseOfficialPluginRuntimeBuilder({ bootstrap: true });
  assert.doesNotThrow(result.run);
  assert.equal(result.commands.length, 0);
  assert.deepEqual(result.bootstraps, ["@zcode/runtime-plugin"]);
  assert.deepEqual(result.assertions, ["@zcode/runtime-plugin"]);
});

test("turbo prepare path keeps building and verifying plugin runtimes", () => {
  const result = exerciseOfficialPluginRuntimeBuilder({ turbo: true });
  assert.doesNotThrow(result.run);
  assert.equal(result.commands.length, 1);
  assert.equal(result.commands[0][0], "pnpm");
  assert.equal(result.bootstraps.length, 0);
  assert.deepEqual(result.assertions, ["@zcode/runtime-plugin"]);
});

test("ZCODE_DESKTOP_AGENT_PREBUILT=1 prepare path keeps building plugin runtimes because CLI skipped them", () => {
  const result = exerciseOfficialPluginRuntimeBuilder({ prebuilt: true });
  assert.doesNotThrow(result.run);
  assert.equal(result.commands.length, 1);
  assert.equal(result.commands[0][0], "pnpm");
  assert.equal(result.bootstraps.length, 0);
  assert.deepEqual(result.assertions, ["@zcode/runtime-plugin"]);
});

test("cross-platform prepare path keeps building and verifying plugin runtimes", () => {
  const result = exerciseOfficialPluginRuntimeBuilder({ platformKey: "linux-arm64" });
  assert.doesNotThrow(result.run);
  assert.equal(result.commands.length, 1);
  assert.equal(result.commands[0][0], "pnpm");
  assert.equal(result.bootstraps.length, 0);
  assert.deepEqual(result.assertions, ["@zcode/runtime-plugin"]);
});

test("default prepare path fails closed when a CLI-built plugin artifact is missing", () => {
  const result = exerciseOfficialPluginRuntimeBuilder({ missing: true });
  assert.throws(result.run, /missing official plugin runtime/);
  assert.equal(result.commands.length, 0, "missing artifacts must not trigger an implicit second build");
});

function loadBundleStager(source) {
  const start = source.indexOf("async function stageBundle()");
  const end = source.indexOf("\nfunction stageOfficialPlugins", start);
  assert.ok(start >= 0 && end > start, "prepare script must own stageBundle");
  return new Function(
    "repoRoot",
    "platformKey",
    "process",
    "glmDir",
    "existsSync",
    "resolve",
    "stageAgentBundle",
    `${source.slice(start, end)}\nreturn stageBundle;`,
  );
}

test("same-platform prepare path reuses the bundle already staged by the CLI", async () => {
  const source = readFileSync(
    new URL("../workbench/.work/zcode/packages/desktop/scripts/prepare-agent-node-bundle.mjs", import.meta.url),
    "utf8",
  );
  const calls = [];
  const stage = loadBundleStager(source)(
    "/repo",
    "win32-x64",
    { platform: "win32", arch: "x64" },
    "/repo/packages/desktop/bundled-agents/win32-x64/glm",
    () => true,
    resolve,
    async (options) => calls.push(options),
  );
  await stage();
  assert.equal(calls.length, 0, "same-target bundle staging must not run twice");
});

test("cross-platform prepare path still stages the requested target bundle", async () => {
  const source = readFileSync(
    new URL("../workbench/.work/zcode/packages/desktop/scripts/prepare-agent-node-bundle.mjs", import.meta.url),
    "utf8",
  );
  const calls = [];
  const stage = loadBundleStager(source)(
    "/repo",
    "linux-arm64",
    { platform: "win32", arch: "x64" },
    "/repo/packages/desktop/bundled-agents/linux-arm64/glm",
    () => true,
    resolve,
    async (options) => calls.push(options),
  );
  await stage();
  assert.deepEqual(calls, [{ repoRoot: "/repo", platformKey: "linux-arm64" }]);
});

test("same-platform prepare path restages when the CLI-staged bundle is missing", async () => {
  const source = readFileSync(
    new URL("../workbench/.work/zcode/packages/desktop/scripts/prepare-agent-node-bundle.mjs", import.meta.url),
    "utf8",
  );
  const calls = [];
  const stage = loadBundleStager(source)(
    "/repo",
    "win32-x64",
    { platform: "win32", arch: "x64" },
    "/repo/packages/desktop/bundled-agents/win32-x64/glm",
    () => false,
    resolve,
    async (options) => calls.push(options),
  );
  await stage();
  assert.deepEqual(calls, [{ repoRoot: "/repo", platformKey: "win32-x64" }]);
});

test("default CLI path rebuilds required plugin runtimes before bundling and verifies artifacts", () => {
  const cli = readFileSync(
    new URL("../workbench/.work/zcode/scripts/build-desktop-agent-cli.mjs", import.meta.url),
    "utf8",
  );
  const requiredBlock = cli.match(/const requiredDevPluginRuntimeBuilds = \[[\s\S]*?\n\];/)?.[0];
  assert.ok(requiredBlock, "required plugin runtime list must remain explicit");
  assert.match(requiredBlock, /@zcode\/android-emulator-plugin/);
  assert.match(requiredBlock, /@zcode\/ios-simulator-plugin/);
  assert.match(requiredBlock, /@zcode\/node-repl-host/);
  assert.match(requiredBlock, /@zcode\/browser-use-plugin/);
  assert.match(requiredBlock, /\.\.\.\["documents", "pdf", "presentations", "spreadsheets"\]/);
  assert.match(requiredBlock, /@zcode\/zcode-site-plugin/);
  assert.match(cli, /\.\.\.requiredDevPluginRuntimeBuilds\.map\(\(\{ packageName \}\) => packageName\)/);
  assert.match(
    cli,
    /for \(const filter of defaultBuildFilters\)[\s\S]*?await verifyRequiredDevPluginRuntimeArtifacts\(\);[\s\S]*?"build:desktop-agent"/,
  );
});

test("CLI requiredDevPluginRuntimeBuilds exactly covers prepare's requiresRuntime plugins", () => {
  const cli = readFileSync(
    new URL("../workbench/.work/zcode/scripts/build-desktop-agent-cli.mjs", import.meta.url),
    "utf8",
  );
  const prepareSource = readFileSync(
    new URL("../workbench/.work/zcode/packages/desktop/scripts/prepare-agent-node-bundle.mjs", import.meta.url),
    "utf8",
  );
  const requiredBlock = cli.match(/const requiredDevPluginRuntimeBuilds = \[[\s\S]*?\n\];/)?.[0];
  assert.ok(requiredBlock);
  const cliEntries = new Function(`${requiredBlock}\nreturn requiredDevPluginRuntimeBuilds;`)();
  const cliNames = [...new Set(cliEntries.map((entry) => entry.packageName))].sort();
  const prepareNames = loadActualOfficialPluginPackages(prepareSource)
    .filter((plugin) => plugin.requiresRuntime)
    .map((plugin) => plugin.packageName)
    .sort();
  assert.deepEqual(cliNames, prepareNames, "ADR-011 reuse assumes CLI builds exactly the runtime plugins prepare needs");
});

test("desktop regression provides a fast win-unpacked profile and keeps full portable coverage", () => {
  const script = readFileSync(new URL("./test-desktop.sh", import.meta.url), "utf8");
  assert.match(script, /--fast/);
  assert.match(script, /--skip-unit/);
  assert.match(script, /SKIP_UNIT/);
  assert.match(script, /--fast/);
  assert.match(script, /desktop fast regression PASS/);
  assert.match(script, /DCODE_DESKTOP_EXE="\$PORTABLE"/);
  assert.match(script, /desktop regression PASS/);
  assert.match(script, /test-runtime-build-cache\.test\.mjs/);
  assert.match(script, /test-verification-plan\.test\.mjs/);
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
  const extraResources = config.slice(config.indexOf("extraResources:"), config.indexOf("win:"));
  assert.doesNotMatch(extraResources, /stage\/server/);
  assert.match(config, /afterPack:\s*async[\s\S]*?stage", "server"/);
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

test("main window uses a hidden titlebar without a persistent native app menu", () => {
  const main = readFileSync(
    new URL("../workbench/apps/dcode-desktop/src/main.ts", import.meta.url),
    "utf8",
  );
  const createWindow = main.slice(
    main.indexOf("function createWindow"),
    main.indexOf("async function waitForUiConnection"),
  );
  assert.match(createWindow, /titleBarStyle:\s*["']hidden["']/);
  assert.match(createWindow, /frame:\s*false/);
  assert.match(createWindow, /titleBarOverlay:\s*false/);
  assert.match(createWindow, /autoHideMenuBar:\s*true/);
  assert.match(createWindow, /thickFrame:\s*true/);
  assert.doesNotMatch(createWindow, /thickFrame:\s*false/);
  assert.match(main, /Menu\.setApplicationMenu\(null\)/);
  assert.doesNotMatch(main, /function buildMenu\s*\(/);
  assert.doesNotMatch(main, /Menu\.setApplicationMenu\(Menu\.buildFromTemplate/);
});

test("desktop window command IPC is exposed and covers native window actions", () => {
  const main = readFileSync(
    new URL("../workbench/apps/dcode-desktop/src/main.ts", import.meta.url),
    "utf8",
  );
  const preload = readFileSync(
    new URL("../workbench/apps/dcode-desktop/src/preload.ts", import.meta.url),
    "utf8",
  );
  assert.match(main, /ipcMain\.handle\(["']dcode:window-command["']/);
  assert.match(main, /event\.sender\s*!==\s*mainWindow\.webContents/);
  assert.match(main, /event\.senderFrame\s*!==\s*mainWindow\.webContents\.mainFrame/);
  assert.match(preload, /runWindowCommand/);
  assert.match(preload, /ipcRenderer\.invoke\(["']dcode:window-command["']/);
  for (const command of [
    "minimize",
    "maximize",
    "close",
    "reload",
    "open-logs",
    "zoom-in",
    "zoom-out",
    "zoom-reset",
    "toggle-devtools",
    "quit",
    "edit-undo",
    "edit-redo",
    "edit-cut",
    "edit-copy",
    "edit-paste",
    "edit-select-all",
  ]) {
    assert.match(main, new RegExp(`["']${command}["']`), command);
  }
  assert.match(main, /isMaximized\(\)/);
  assert.match(main, /unmaximize\(\)/);
  assert.match(main, /maximize\(\)/);
  assert.match(main, /toggle-devtools[\s\S]{0,240}app\.isPackaged/);
});

test("desktop icon uses the brand accent and a readable lowercase d silhouette", () => {
  withTempDir((directory) => {
    const requireWc = createRequire(new URL("../workbench/.work/zcode/package.json", import.meta.url));
    const { PNG } = requireWc("pngjs");
    const file = join(directory, "icon.png");
    makeBrandIcon(file);
    const png = PNG.sync.read(readFileSync(file));
    const pixel = (x, y) => {
      const index = (y * png.width + x) * 4;
      return [...png.data.subarray(index, index + 4)];
    };

    assert.equal(png.width, 256);
    assert.equal(png.height, 256);
    assert.deepEqual(pixel(0, 0), [0, 0, 0, 0]);
    assert.deepEqual(pixel(64, 64), [0, 0, 0, 0]);
    assert.deepEqual(pixel(50, 148), [173, 155, 255, 255]);
    assert.deepEqual(pixel(190, 80), [173, 155, 255, 255]);

    let accentPixels = 0;
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const [red, green, blue] = pixel(x * 16 + 8, y * 16 + 8);
        if (red === 173 && green === 155 && blue === 255) accentPixels += 1;
      }
    }
    assert.ok(accentPixels >= 24, `16px icon retained only ${accentPixels} symbol pixels`);
  });
});
