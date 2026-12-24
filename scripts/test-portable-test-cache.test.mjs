import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import {
  computePortableIdentity,
  findExtractedDesktopExe,
  inspectPortableCache,
  isPortableExecutable,
  portableCacheRoot,
  portableWorkRoot,
  publishPortableCache,
  warmPortableCache,
} from "./lib/portable-test-cache.mjs";

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function makePayload(root) {
  write(join(root, "dcode.exe"), "portable-electron-v1");
  write(join(root, "resources", "app.asar"), "app-asar-v1");
  write(join(root, "resources", "manifest.json"), '{"ui":"0.18.1","desktop":"0.18.1"}\n');
  write(join(root, "resources", "server", "entry-http.js"), "server-v1\n");
}

async function withFixture(run) {
  const root = mkdtempSync(join(tmpdir(), "dcode-portable-cache-test-"));
  try {
    const portablePath = join(root, "dcode-0.18.1-portable.exe");
    const payload = join(root, "extracted");
    write(portablePath, "portable-stub-v1");
    makePayload(payload);
    return await run({ root, portablePath, payload });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function cacheOptions(root, portablePath, overrides = {}) {
  return {
    portablePath,
    version: "0.18.1",
    cacheRoot: join(root, "cache"),
    platform: "win32",
    arch: "x64",
    ...overrides,
  };
}

test("portable identity keys include portable SHA-256, version, platform and arch", () => {
  return withFixture(({ root, portablePath }) => {
    const first = computePortableIdentity(cacheOptions(root, portablePath));
    assert.match(first.key, /^[a-f0-9]{64}-0\.18\.1-win32-x64$/);
    assert.equal(first.portableSha256.length, 64);
    assert.equal(first.portableBytes, Buffer.byteLength("portable-stub-v1"));

    const otherVersion = computePortableIdentity(cacheOptions(root, portablePath, { version: "0.18.2" }));
    const otherPlatform = computePortableIdentity(cacheOptions(root, portablePath, { platform: "linux" }));
    assert.notEqual(otherVersion.key, first.key);
    assert.notEqual(otherPlatform.key, first.key);

    write(portablePath, "portable-stub-v2");
    const changed = computePortableIdentity(cacheOptions(root, portablePath));
    assert.notEqual(changed.portableSha256, first.portableSha256);
    assert.notEqual(changed.key, first.key);
  });
});

test("portable detection recognizes artifact names but not unpacked dcode.exe", () => {
  assert.equal(isPortableExecutable("dcode-0.18.1-portable.exe"), true);
  assert.equal(isPortableExecutable("portable.exe"), true);
  assert.equal(isPortableExecutable("DCODE-0.18.1-PORTABLE.EXE"), true);
  assert.equal(isPortableExecutable("dcode.exe"), false);
  assert.equal(isPortableExecutable("dcode-0.18.1-win-x64.exe"), false);
});

test("portable work and cache directories default below TEMP/workbench/.work", () => {
  assert.equal(portableWorkRoot(), join(tmpdir(), "workbench", ".work"));
  assert.equal(portableCacheRoot(), join(tmpdir(), "workbench", ".work", "portable-cache"));
});

test("published extraction is reused only while its complete tree is intact", () => {
  return withFixture(({ root, portablePath, payload }) => {
    const options = cacheOptions(root, portablePath);
    assert.equal(inspectPortableCache(options).hit, false);

    const published = publishPortableCache({ ...options, sourceDir: payload });
    assert.equal(published.cacheHit, false);
    assert.equal(published.stub, true);
    assert.equal(existsSync(published.exe), true);
    assert.equal(readFileSync(published.exe, "utf8"), "portable-electron-v1");

    const cached = inspectPortableCache(options);
    assert.equal(cached.hit, true);
    assert.equal(cached.exe, published.exe);
    assert.equal(cached.treeSha256, published.treeSha256);

    write(published.exe, "corrupted-electron");
    const corrupted = inspectPortableCache(options);
    assert.equal(corrupted.hit, false);
    assert.match(corrupted.reason, /tree|integrity|mismatch/i);
  });
});

test("cache reuse rejects portable, version, platform and architecture changes", () => {
  return withFixture(({ root, portablePath, payload }) => {
    const options = cacheOptions(root, portablePath);
    publishPortableCache({ ...options, sourceDir: payload });
    assert.equal(inspectPortableCache(options).hit, true);
    assert.equal(inspectPortableCache({ ...options, version: "0.18.2" }).hit, false);
    assert.equal(inspectPortableCache({ ...options, platform: "linux" }).hit, false);
    assert.equal(inspectPortableCache({ ...options, arch: "arm64" }).hit, false);

    write(portablePath, "portable-stub-v2");
    assert.equal(inspectPortableCache(options).hit, false);
  });
});

test("publishing a new portable identity prunes older cache payloads", () => {
  return withFixture(({ root, portablePath, payload }) => {
    const options = cacheOptions(root, portablePath);
    const first = publishPortableCache({ ...options, sourceDir: payload });
    write(portablePath, "portable-stub-v2");
    const second = publishPortableCache({ ...options, sourceDir: payload });

    assert.equal(existsSync(first.directory), false);
    assert.equal(existsSync(second.directory), true);
    assert.equal(inspectPortableCache(options).hit, true);
  });
});

test("cache operations default beneath the supplied temporary work root", () => {
  return withFixture(({ root, portablePath, payload }) => {
    const options = {
      portablePath,
      version: "0.18.1",
      tempRoot: join(root, "work"),
      platform: "win32",
      arch: "x64",
    };
    const published = publishPortableCache({ ...options, sourceDir: payload });
    assert.equal(published.root, join(root, "work", "workbench", ".work", "portable-cache"));
    assert.equal(inspectPortableCache(options).hit, true);
  });
});

test("cache metadata cannot redirect executable lookup outside its payload", () => {
  return withFixture(({ root, portablePath, payload }) => {
    const options = cacheOptions(root, portablePath);
    const published = publishPortableCache({ ...options, sourceDir: payload });
    const stampPath = join(dirname(dirname(published.exe)), "cache.json");
    const stamp = JSON.parse(readFileSync(stampPath, "utf8"));
    stamp.payload = "../escaped";
    write(stampPath, `${JSON.stringify(stamp)}\n`);

    const inspected = inspectPortableCache(options);
    assert.equal(inspected.hit, false);
    assert.match(inspected.reason, /path|outside|unsafe/i);
  });
});

test("extraction discovery stays inside the controlled temporary root", () => {
  return withFixture(({ root }) => {
    const extractionRoot = join(root, "temp");
    const nested = join(extractionRoot, "nsis-temp", "dcode-0.18.1");
    makePayload(nested);
    write(join(root, "outside", "dcode.exe"), "not-the-portable-payload");
    return findExtractedDesktopExe({ root: extractionRoot }).then((exe) => {
      assert.equal(exe, join(nested, "dcode.exe"));
    });
  });
});

test("warmup runs the portable stub once, preserves extraction, then reuses it", () => {
  return withFixture(({ root, portablePath }) => {
    const options = cacheOptions(root, portablePath, {
      tempRoot: join(root, "work"),
      extractionTimeoutMs: 2_000,
      pollIntervalMs: 10,
    });
    let spawnCalls = 0;
    let killed = 0;
    let spawnedOptions;
    let stubChild;
    const sshTarget = join(root, "real-ssh");
    write(join(sshTarget, "sentinel.txt"), "keep-real-ssh");
    const result = warmPortableCache({
      ...options,
      spawnProcess(file, args, childOptions) {
        spawnCalls += 1;
        assert.equal(file, portablePath);
        assert.deepEqual(args, ["--auto-quit-ms=0"]);
        spawnedOptions = childOptions;
        const extractionRoot = childOptions.env.TEMP;
        assert.equal(childOptions.env.TMP, extractionRoot);
        assert.equal(childOptions.env.USERPROFILE, join(childOptions.cwd, "home"));
        assert.equal(childOptions.env.HOME, join(childOptions.cwd, "home"));
        assert.ok(extractionRoot.startsWith(options.tempRoot));
        makePayload(join(extractionRoot, "nsis-temp", "dcode-0.18.1"));
        mkdirSync(join(childOptions.cwd, "zcode-data"), { recursive: true });
        symlinkSync(sshTarget, join(childOptions.cwd, "zcode-data", ".ssh"), "junction");
        write(
          join(childOptions.cwd, "logs", "desktop.log"),
          `startup complete ${JSON.stringify({ processStartedAt: Date.now() + 1_000, connected: true })}\n`,
        );
        const child = new EventEmitter();
        child.stdout = new EventEmitter();
        child.stderr = new EventEmitter();
        child.exitCode = null;
        child.pid = 424242;
        stubChild = child;
        return child;
      },
      killProcess(child) {
        killed += 1;
        setTimeout(() => {
          child.exitCode = 0;
          child.emit("exit", 0);
        }, 50);
      },
    });

    return result.then((warmed) => {
      assert.equal(spawnCalls, 1);
      assert.equal(killed, 1);
      assert.equal(stubChild.exitCode, 0);
      assert.equal(warmed.cacheHit, false);
      assert.equal(warmed.stub, true);
      assert.ok(warmed.extractionMs >= 25, JSON.stringify(warmed));
      assert.equal(existsSync(spawnedOptions.cwd), false);
      assert.equal(readFileSync(join(sshTarget, "sentinel.txt"), "utf8"), "keep-real-ssh");
      assert.equal(existsSync(warmed.exe), true);
      return warmPortableCache({
        ...options,
        spawnProcess() {
          spawnCalls += 1;
          throw new Error("cache hit must not spawn portable");
        },
      });
    }).then((cached) => {
      assert.equal(spawnCalls, 1);
      assert.equal(cached.cacheHit, true);
      assert.equal(cached.stub, false);
    });
  });
});

test("failed warmup cleans the stub process and temporary extraction directory", () => {
  return withFixture(({ root, portablePath }) => {
    const options = cacheOptions(root, portablePath, {
      tempRoot: join(root, "work"),
      extractionTimeoutMs: 100,
      pollIntervalMs: 10,
    });
    let killed = 0;
    let spawnedOptions;
    return warmPortableCache({
      ...options,
      spawnProcess(file, args, childOptions) {
        spawnedOptions = childOptions;
        write(
          join(childOptions.cwd, "logs", "desktop.log"),
          `startup complete ${JSON.stringify({ processStartedAt: Date.now(), connected: true })}\n`,
        );
        const child = new EventEmitter();
        child.stdout = new EventEmitter();
        child.stderr = new EventEmitter();
        child.exitCode = null;
        child.pid = 424242;
        return child;
      },
      killProcess(child) {
        killed += 1;
        child.exitCode = 0;
        child.emit("exit", 0);
      },
    }).then(
      () => assert.fail("warmup should fail when portable did not extract dcode.exe"),
      (error) => {
        assert.match(error.message, /extracted dcode\.exe/i);
        assert.equal(killed, 1);
        assert.equal(existsSync(spawnedOptions.cwd), false);
      },
    );
  });
});
