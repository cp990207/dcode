import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { publishDesktopArtifacts } from "./publish-desktop-artifacts.mjs";

function withTempDir(run) {
  const directory = mkdtempSync(join(tmpdir(), "dcode-publish-"));
  try {
    return run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function write(path, content) {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, content);
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

test("publishes requested artifacts and win-unpacked with a verifiable manifest", () => {
  withTempDir((directory) => {
    const source = join(directory, "source");
    const output = join(directory, "release");
    write(join(source, "dcode-0.14.0-portable.exe"), "portable");
    write(join(source, "dcode-0.14.0-win-x64.zip"), "zip");
    write(join(source, "win-unpacked", "dcode.exe"), "unpacked");
    write(join(source, "win-unpacked", "resources", "manifest.json"), '{"ok":true}\n');

    const manifest = publishDesktopArtifacts({
      version: "0.14.0",
      targets: ["portable", "zip"],
      source,
      output,
      now: () => new Date("2026-12-09T00:00:00.000Z"),
    });

    assert.equal(manifest.publishedAt, "2026-12-09T00:00:00.000Z");
    assert.deepEqual(manifest.requestedTargets, ["portable", "zip"]);
    assert.deepEqual(manifest.publishedTargets, ["portable", "zip", "dir"]);
    assert.equal(readFileSync(join(output, "dcode-0.14.0-portable.exe"), "utf8"), "portable");
    assert.equal(readFileSync(join(output, "dcode-0.14.0-win-x64.zip"), "utf8"), "zip");
    assert.equal(readFileSync(join(output, "win-unpacked", "dcode.exe"), "utf8"), "unpacked");
    assert.equal(existsSync(join(output, "manifest.json")), true);

    const portable = manifest.files.find((file) => file.target === "portable");
    assert.equal(portable.bytes, 8);
    assert.equal(portable.sha256, sha256("portable"));
    const unpacked = manifest.files.find((file) => file.target === "dir");
    assert.equal(unpacked.entry, "win-unpacked/dcode.exe");
    assert.equal(unpacked.entrySha256, sha256("unpacked"));
    assert.match(unpacked.treeHash, /^[a-f0-9]{64}$/);
    assert.deepEqual(JSON.parse(readFileSync(join(output, "manifest.json"), "utf8")), manifest);
  });
});

test("fails instead of publishing a partial manifest when a requested artifact is missing", () => {
  withTempDir((directory) => {
    const source = join(directory, "source");
    const output = join(directory, "release");
    mkdirSync(source, { recursive: true });
    mkdirSync(output, { recursive: true });
    writeFileSync(join(output, "manifest.json"), '{"stale":true}\n');
    assert.throws(
      () => publishDesktopArtifacts({ version: "0.14.0", targets: ["portable"], source, output }),
      /missing desktop artifact/,
    );
    assert.equal(existsSync(join(output, "manifest.json")), false);
  });
});

test("rejects unsafe versions and unknown targets", () => {
  withTempDir((directory) => {
    assert.throws(
      () => publishDesktopArtifacts({ version: "../escape", targets: ["portable"], source: directory, output: directory }),
      /safe non-empty/,
    );
    assert.throws(
      () => publishDesktopArtifacts({ version: "0.14.0", targets: ["unknown"], source: directory, output: directory }),
      /unknown desktop target/,
    );
  });
});
