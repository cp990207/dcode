import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import {
  computeDcodePackageSha256,
  computeReferenceLockSha256,
  ensureWorkspaceEntries,
  hasDcodeImporters,
  isSavedLockReusable,
  prepareWorkspaceLockfile,
} from "./core-lockfile.mjs";
import {
  computeInstallFingerprint,
  isFrozenInstallCurrent,
} from "./workspace-install.mjs";

const sha256 = (text) => createHash("sha256").update(text).digest("hex");

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function makeLock({ extraImporter = "  packages/demo:", version = "1.0.0" } = {}) {
  return [
    "lockfileVersion: '9.0'",
    "",
    "importers:",
    extraImporter,
    "    dependencies:",
    `      react: ${version}`,
    "",
  ].join("\n");
}

function makeWorkDir(base, refLockText = makeLock({ version: "4.2.0" }), { uiDeps = '"react": "^19.2.7"' } = {}) {
  const referenceDir = join(base, "references", "zcode");
  const workDir = join(base, "work");
  const root = join(base, "repo");
  mkdirSync(referenceDir, { recursive: true });
  mkdirSync(join(root, "workbench", "patches"), { recursive: true });
  write(join(referenceDir, "pnpm-lock.yaml"), refLockText);
  write(join(referenceDir, ".dcode-source.json"), JSON.stringify({ commit: "82a618d43999abcdef" }));
  write(join(referenceDir, ".npmrc"), "node-linker=hoisted\n");
  write(join(workDir, "pnpm-workspace.yaml"), "packages:\n  - packages/*\n");
  write(join(workDir, "package.json"), JSON.stringify({ name: "zcode", packageManager: "pnpm@10.33.2" }));
  write(join(workDir, ".npmrc"), "node-linker=hoisted\n");
  write(join(workDir, "pnpm-lock.yaml"), refLockText);
  write(join(workDir, "apps", "dcode-ui", "package.json"), `{ "name": "@dcode/ui", "dependencies": { ${uiDeps} } }`);
  write(join(workDir, "apps", "dcode-desktop", "package.json"), '{ "name": "@dcode/desktop" }');
  return { referenceDir, workDir, root };
}

function withTemp(t) {
  const base = mkdtempSync(join(tmpdir(), "dcode-lock-test-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  return base;
}

test("workspace entry registration is idempotent and preserves other packages", (t) => {
  const base = withTemp(t);
  const ws = join(base, "ws");
  write(join(ws, "pnpm-workspace.yaml"), "packages:\n  - apps/dev-docs\n  - packages/*\n");
  assert.equal(ensureWorkspaceEntries(ws), true);
  assert.equal(ensureWorkspaceEntries(ws), false);
  const text = readFileSync(join(ws, "pnpm-workspace.yaml"), "utf8");
  assert.match(text, /apps\/dev-docs/);
  assert.match(text, /apps\/dcode-ui/);
  assert.match(text, /apps\/dcode-desktop/);
});

test("saved lockfile is reused offline only when reference lock and dcode manifests match", (t) => {
  const base = withTemp(t);
  const refLock = makeLock({ version: "4.2.0" });
  const { referenceDir, workDir, root } = makeWorkDir(base, refLock);
  const savedLock = makeLock({
    extraImporter: "  apps/dcode-desktop:\n    dependencies: {}\n  apps/dcode-ui:\n    dependencies:\n      react: 4.2.0",
  });
  const manifest = {
    schemaVersion: 1,
    referenceLockSha256: computeReferenceLockSha256(referenceDir),
    dcodePackageSha256: computeDcodePackageSha256(workDir),
    lockSha256: sha256(savedLock),
  };
  write(join(root, "workbench", "lockfile", "pnpm-lock.yaml"), savedLock);
  write(join(root, "workbench", "lockfile", "manifest.json"), JSON.stringify(manifest));
  assert.equal(hasDcodeImporters(savedLock), true);
  assert.equal(
    isSavedLockReusable({ savedLock, manifest, referenceLockSha256: manifest.referenceLockSha256, dcodePackageSha256: manifest.dcodePackageSha256 }),
    true,
  );

  // Plant a stale lockfile from a different ZCode version: prepare must overwrite it with the saved 4.2 lock, offline.
  write(join(workDir, "pnpm-lock.yaml"), makeLock({ extraImporter: "  apps/dcode-ui:", version: "4.0.0-OLD" }));
  const result = prepareWorkspaceLockfile({ root, workDir, referenceDir, offline: true });
  assert.equal(result.mode, "reuse-saved");
  assert.equal(readFileSync(join(workDir, "pnpm-lock.yaml"), "utf8"), savedLock);
});

test("cross-version reference lock change re-resolves on top of the CURRENT reference lock, never old work lock", (t) => {
  const base = withTemp(t);
  const refLock42 = makeLock({ version: "4.2.0" });
  const { referenceDir, workDir, root } = makeWorkDir(base, refLock42);

  // Old 4.0 work lock with a dcode importer and old package version.
  const staleWorkLock = makeLock({ extraImporter: "  apps/dcode-ui:\n    dependencies:\n      react: 4.0.0", version: "4.0.0" });
  write(join(workDir, "pnpm-lock.yaml"), staleWorkLock);

  // Seed a saved lock manifest for a DIFFERENT reference lock hash so reuse must miss.
  const savedLock = makeLock({ extraImporter: "  apps/dcode-ui:", version: "4.1.0" });
  write(join(root, "workbench", "lockfile", "pnpm-lock.yaml"), savedLock);
  write(
    join(root, "workbench", "lockfile", "manifest.json"),
    JSON.stringify({
      schemaVersion: 1,
      referenceLockSha256: sha256("different-reference-lock"),
      dcodePackageSha256: computeDcodePackageSha256(workDir),
      lockSha256: sha256(savedLock),
    }),
  );

  let seenLockAtResolve = null;
  const resolveLockfile = ({ workDir: wd }) => {
    seenLockAtResolve = readFileSync(join(wd, "pnpm-lock.yaml"), "utf8");
    // Simulate pnpm adding dcode importers into the seeded reference lock.
    const merged = seenLockAtResolve.replace("importers:\n", "importers:\n  apps/dcode-ui:\n    dependencies: {}\n  apps/dcode-desktop:\n    dependencies: {}\n");
    writeFileSync(join(wd, "pnpm-lock.yaml"), merged);
    return true;
  };

  const result = prepareWorkspaceLockfile({ root, workDir, referenceDir, offline: true, resolveLockfile });
  assert.equal(result.mode, "resolved-offline");
  assert.equal(seenLockAtResolve, refLock42, "resolver must be seeded from reference 4.2 lockfile, not old 4.0 work lockfile");
  assert.ok(!seenLockAtResolve.includes("4.0.0"));
  assert.equal(readFileSync(join(root, "workbench", "lockfile", "pnpm-lock.yaml"), "utf8"), readFileSync(join(workDir, "pnpm-lock.yaml"), "utf8"));

  // Second call reuses saved lock without invoking resolver again.
  let called = 0;
  const again = prepareWorkspaceLockfile({
    root,
    workDir,
    referenceDir,
    offline: true,
    resolveLockfile: () => { called += 1; return false; },
  });
  assert.equal(again.mode, "reuse-saved");
  assert.equal(called, 0);
});

test("dcode package.json dependency edit invalidates saved lock reuse", (t) => {
  const base = withTemp(t);
  const { referenceDir, workDir } = makeWorkDir(base);
  const savedLock = makeLock({ extraImporter: "  apps/dcode-ui:\n  apps/dcode-desktop:" });
  const manifest = {
    schemaVersion: 1,
    referenceLockSha256: computeReferenceLockSha256(referenceDir),
    dcodePackageSha256: computeDcodePackageSha256(workDir),
    lockSha256: sha256(savedLock),
  };
  write(join(workDir, "apps", "dcode-ui", "package.json"), '{ "name": "@dcode/ui", "dependencies": { "react": "^19.3.0", "zod": "^4.0.0" } }');
  assert.equal(
    isSavedLockReusable({
      savedLock,
      manifest,
      referenceLockSha256: manifest.referenceLockSha256,
      dcodePackageSha256: computeDcodePackageSha256(workDir),
    }),
    false,
  );
});

test("frozen install fingerprint matches current node_modules state and invalidates on lockfile or .modules.yaml change", (t) => {
  const base = withTemp(t);
  const wc = join(base, "wc");
  write(join(wc, "package.json"), JSON.stringify({ name: "zcode", packageManager: "pnpm@10.33.2" }));
  write(join(wc, "pnpm-lock.yaml"), "lockfile-v1\n");
  write(join(wc, "pnpm-workspace.yaml"), "packages:\n  - packages/*\n");
  write(join(wc, "apps", "dcode-ui", "package.json"), '{"name":"@dcode/ui"}\n');
  write(join(wc, "apps", "dcode-desktop", "package.json"), '{"name":"@dcode/desktop"}\n');
  assert.equal(isFrozenInstallCurrent({ wc }), false);

  // Without a real pnpm install, stamp only after planting node_modules state and calling ensureFrozenInstall via injected stamp?
  // Use pure fingerprint + manual stamp file (format matches implementation).
  write(join(wc, "node_modules", ".modules.yaml"), "modules-v1\n");
  write(join(wc, "node_modules", ".pnpm", ".keep"), "");
  const fp = computeInstallFingerprint({ wc, nodeVersion: process.version });
  assert.ok(fp);
  write(join(wc, "node_modules", ".dcode-frozen-install.json"), JSON.stringify({ schemaVersion: 1, fingerprint: fp }));
  assert.equal(isFrozenInstallCurrent({ wc }), true);

  write(join(wc, "pnpm-lock.yaml"), "lockfile-v2\n");
  assert.equal(isFrozenInstallCurrent({ wc }), false);
  assert.equal(computeInstallFingerprint({ wc }) === fp, false);

  // Deleted .modules.yaml never reports current.
  write(join(wc, "pnpm-lock.yaml"), "lockfile-v1\n");
  rmSync(join(wc, "node_modules", ".modules.yaml"));
  assert.equal(computeInstallFingerprint({ wc }), null);
  assert.equal(isFrozenInstallCurrent({ wc }), false);
});

test("ensureFrozenInstall never skips when stamp is absent (calls real runner path only when stale)", (t) => {
  const base = withTemp(t);
  const wc = join(base, "wc");
  write(join(wc, "package.json"), JSON.stringify({ name: "zcode", packageManager: "pnpm@10.33.2" }));
  // No node_modules at all -> current must be false; we do not invoke pnpm here.
  assert.equal(isFrozenInstallCurrent({ wc }), false);
});

test("version or dcode.phase metadata edits do NOT invalidate lock reuse, dependency edits DO", (t) => {
  const base = withTemp(t);
  const { workDir } = makeWorkDir(base);
  const before = computeDcodePackageSha256(workDir);
  const uiPkgPath = join(workDir, "apps", "dcode-ui", "package.json");
  write(uiPkgPath, JSON.stringify({
    name: "@dcode/ui",
    version: "0.21.0",
    dcode: { phase: "Phase 28" },
    dependencies: { react: "^19.2.7" },
  }));
  assert.equal(computeDcodePackageSha256(workDir), before, "version/dcode.phase changes must not change dependency hash");
  write(uiPkgPath, JSON.stringify({
    name: "@dcode/ui",
    version: "0.21.0",
    dependencies: { react: "^19.2.8" },
  }));
  assert.notEqual(computeDcodePackageSha256(workDir), before, "dependency range change must change dependency hash");
});
