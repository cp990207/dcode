import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runVerificationPlan, VERIFICATION_ROOT } from "./lib/verification-runner.mjs";
import { findRepositoryNode, parseCommand, repositoryEnvironment, resolveCommand } from "./lib/verification-command.mjs";
import { collectRepositorySnapshot } from "./lib/verification-input.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const quote = (value) => JSON.stringify(value);

function write(path, content, mode) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, mode ? { mode } : undefined);
}

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "dcode-verify-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const wc = join(root, "workbench", ".work", "zcode");
  mkdirSync(wc, { recursive: true });
  write(join(root, ".gitignore"), "ignored/\ntrace.txt\ncount.txt\npnpm-args.json\nbin/\n");
  write(join(root, "tracked.txt"), "tracked-v1\n");
  execFileSync("git", ["init", "--quiet"], { cwd: root });
  execFileSync("git", ["config", "user.email", "verify@example.invalid"], { cwd: root });
  execFileSync("git", ["config", "user.name", "Verification Test"], { cwd: root });
  execFileSync("git", ["add", "."], { cwd: root });
  execFileSync("git", ["commit", "--quiet", "-m", "fixture"], { cwd: root });
  const reportPath = join(root, "artifacts", "verification", "latest.json");
  return { root, wc, reportPath };
}

const step = (id, script, extra = {}) => ({
  id,
  command: `node ${quote(script)} ${id}`,
  cwd: null,
  reason: id,
  estimateSeconds: 1,
  ...extra,
});

async function run(t, options = {}) {
  const paths = fixture(t);
  const script = join(paths.root, "runner.mjs");
  write(
    script,
    [
      'import { appendFileSync } from "node:fs";',
      'const [name] = process.argv.slice(2);',
      'appendFileSync("trace.txt", `start:${name}\\n`);',
      'console.log(`stdout:${name}`);',
      'console.error(`stderr:${name}`);',
      'if (name === "failure") { appendFileSync("trace.txt", `end:${name}\\n`); process.exit(7); }',
      'if (name === "count") { const fs = await import("node:fs"); const n = fs.existsSync("count.txt") ? Number(fs.readFileSync("count.txt", "utf8")) : 0; fs.writeFileSync("count.txt", String(n + 1)); }',
      'if (name === "slow") await new Promise((resolve) => setTimeout(resolve, 80));',
      'appendFileSync("trace.txt", `end:${name}\\n`);',
      "",
    ].join("\n"),
  );
  const plan = typeof options.plan === "function" ? options.plan(paths.root, script) : options.plan ?? [step("first", script), step("second", script)];
  const report = await runVerificationPlan({
    ...paths,
    script,
    cache: false,
    stdout: { write() {} },
    stderr: { write() {} },
    ...options,
    plan,
  });
  return { ...paths, script, report, plan };
}

test("runs the selected plan sequentially and records complete evidence", async (t) => {
  const { root, report, reportPath } = await run(t, {
    environment: { ...process.env, DCODE_VERIFY_TEST: "fixture" },
    plan: (root, script) => [
      step("first", script, { cwd: root }),
      step("slow", script, { cwd: root }),
      step("last", script, { cwd: root }),
    ],
  });
  assert.equal(report.status, "passed", JSON.stringify(report.steps, null, 2));
  assert.deepEqual(report.steps.map((entry) => entry.status), ["passed", "passed", "passed"]);
  assert.deepEqual(report.steps.map((entry) => entry.id), ["first", "slow", "last"]);
  assert.equal(readFileSync(join(root, "trace.txt"), "utf8"), "start:first\nend:first\nstart:slow\nend:slow\nstart:last\nend:last\n");
  assert.equal(report.commit, execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim());
  assert.match(report.treeHash, /^[a-f0-9]{40}$/);
  assert.equal(report.dirty, true);
  assert.equal(report.profile, "merge");
  assert.equal(report.owner, "development");
  assert.equal(report.summary.executed, 3);
  for (const entry of report.steps) {
    assert.equal(entry.exitCode, 0);
    assert.equal(entry.cwd, root);
    assert.ok(Date.parse(entry.startedAt) <= Date.parse(entry.endedAt));
    assert.ok(entry.durationMs >= 0);
    assert.match(entry.outputTail, /stdout:/);
    assert.match(entry.outputTail, /stderr:/);
    assert.equal(existsSync(entry.logPath), true);
    assert.match(readFileSync(entry.logPath, "utf8"), /stdout:/);
    assert.equal(entry.logSha256, createHash("sha256").update(readFileSync(entry.logPath)).digest("hex"));
    assert.equal(entry.inputFingerprint, report.inputFingerprint);
    assert.deepEqual(entry.env.overrides, {});
    assert.match(entry.env.sha256, /^[a-f0-9]{64}$/);
    assert.ok(entry.env.inheritedKeyNames.some((key) => key.toLowerCase() === "path"));
    assert.ok(entry.env.inheritedKeyNames.includes("DCODE_VERIFY_TEST"));
    assert.ok(entry.execution.executable);
    assert.ok(Array.isArray(entry.execution.args));
  }
  assert.equal(existsSync(reportPath), true);
  assert.deepEqual(JSON.parse(readFileSync(reportPath, "utf8")), report);
});

test("a failed command streams both outputs, persists evidence and stops the plan", async (t) => {
  const paths = fixture(t);
  const script = join(paths.root, "runner.mjs");
  write(script, 'console.log("visible-stdout"); console.error("visible-stderr"); process.exit(7);\n');
  const never = join(paths.root, "never-ran.txt");
  const thirdScript = join(paths.root, "third.mjs");
  write(thirdScript, `require("node:fs").writeFileSync(${JSON.stringify(never)}, "bad");\n`);
  const captured = [];
  const report = await runVerificationPlan({
    ...paths,
    plan: [step("failure", script), step("never", thirdScript)],
    cache: false,
    stdout: { write: (value) => captured.push(String(value)) },
    stderr: { write: (value) => captured.push(String(value)) },
  });
  assert.equal(report.status, "failed");
  assert.equal(report.exitCode, 7);
  assert.equal(report.steps[0].status, "failed");
  assert.equal(report.steps[0].exitCode, 7);
  assert.equal(report.steps[1].status, "skipped");
  assert.equal(report.steps[1].skipReason, "previous step failed");
  assert.equal(existsSync(never), false);
  assert.match(captured.join(""), /visible-stdout/);
  assert.match(captured.join(""), /visible-stderr/);
  assert.equal(JSON.parse(readFileSync(paths.reportPath, "utf8")).exitCode, 7);
});

test("reuses only matching passed evidence and invalidates command, environment and source changes", async (t) => {
  const { root, script, report, reportPath } = await run(t, {
    cache: true,
    environment: { ...process.env, DCODE_VERIFY_TEST: "one" },
    plan: (root, script) => [step("count", script, { cwd: root })],
  });
  assert.equal(report.status, "passed");
  assert.equal(report.steps[0].cache.hit, false);
  const firstEvidence = report.steps[0];

  const hit = await runVerificationPlan({
    root,
    wc: join(root, "workbench", ".work", "zcode"),
    reportPath,
    plan: [step("count", script, { cwd: root })],
    cache: true,
    environment: { ...process.env, DCODE_VERIFY_TEST: "one" },
    stdout: { write() {} },
    stderr: { write() {} },
  });
  assert.equal(hit.steps[0].status, "reused", JSON.stringify({ cache: hit.steps[0].cache, before: firstEvidence.inputFingerprint, after: hit.steps[0].inputFingerprint }));
  assert.equal(hit.steps[0].cache.hit, true);
  assert.equal(hit.steps[0].cache.source.reportPath, firstEvidence.evidence.reportPath);
  assert.equal(hit.steps[0].cache.source.logPath, firstEvidence.logPath);
  assert.equal(hit.steps[0].cache.source.logSha256, firstEvidence.logSha256);
  assert.equal(readFileSync(join(root, "count.txt"), "utf8"), "1");

  for (const change of [
    { plan: [step("count", script, { cwd: root, env: { DCODE_VERIFY_TEST: "two" } })] },
    { plan: [{ ...step("count", script, { cwd: root }), command: `node ${quote(script)} count --changed` }] },
  ]) {
    const changed = await runVerificationPlan({
      root,
      wc: join(root, "workbench", ".work", "zcode"),
      reportPath,
      cache: true,
      environment: { ...process.env, DCODE_VERIFY_TEST: "one" },
      stdout: { write() {} },
      stderr: { write() {} },
      ...change,
    });
    assert.equal(changed.steps[0].status, "passed");
    assert.equal(changed.steps[0].cache.hit, false);
  }
  assert.equal(readFileSync(join(root, "count.txt"), "utf8"), "3");

  write(join(root, "tracked.txt"), "tracked-v2\n");
  const stale = await runVerificationPlan({
    root,
    wc: join(root, "workbench", ".work", "zcode"),
    reportPath,
    plan: [step("count", script, { cwd: root })],
    cache: true,
    environment: { ...process.env, DCODE_VERIFY_TEST: "one" },
    stdout: { write() {} },
    stderr: { write() {} },
  });
  assert.equal(stale.steps[0].cache.hit, false);
  assert.notEqual(stale.inputFingerprint, hit.inputFingerprint);
  assert.equal(readFileSync(join(root, "count.txt"), "utf8"), "4");
});

test("cache ignores harness-only environment noise but reacts to toolchain-relevant changes", async (t) => {
  const { root, script, reportPath, report } = await run(t, {
    cache: true,
    environment: { ...process.env, DSH_SESSION_ID: "session-one", EFC_TEST_NOISE: "one", DCODE_VERIFY_TEST: "stable" },
    plan: (root, script) => [step("count", script, { cwd: root })],
  });
  assert.equal(report.steps[0].cache.hit, false);
  const common = {
    root,
    wc: join(root, "workbench", ".work", "zcode"),
    reportPath,
    plan: [step("count", script, { cwd: root })],
    cache: true,
    stdout: { write() {} },
    stderr: { write() {} },
  };
  const reused = await runVerificationPlan({
    ...common,
    environment: { ...process.env, DSH_SESSION_ID: "session-two", EFC_TEST_NOISE: "two", DCODE_VERIFY_TEST: "stable" },
  });
  assert.equal(reused.steps[0].cache.hit, true);
  assert.equal(readFileSync(join(root, "count.txt"), "utf8"), "1");

  const changedToolchain = await runVerificationPlan({
    ...common,
    environment: { ...process.env, DSH_SESSION_ID: "session-two", DCODE_VERIFY_TEST: "stable", DCODE_RUNTIME_HOST_PATH: "different-host.exe" },
  });
  assert.equal(changedToolchain.steps[0].cache.hit, false);
  assert.equal(readFileSync(join(root, "count.txt"), "utf8"), "2");
});

test("no-cache and fresh both force execution and failed evidence is never reused", async (t) => {
  const paths = fixture(t);
  const script = join(paths.root, "count.mjs");
  write(script, 'import fs from "node:fs";const n=fs.existsSync("count.txt")?Number(fs.readFileSync("count.txt","utf8")):0;fs.writeFileSync("count.txt",String(n+1));if(process.env.FAIL_VERIFY)process.exit(9);console.log("count",n+1);\n');
  const common = {
    ...paths,
    plan: [step("count", script)],
    cache: true,
    environment: { ...process.env, FAIL_VERIFY: "1" },
    stdout: { write() {} },
    stderr: { write() {} },
  };
  const failed = await runVerificationPlan(common);
  assert.equal(failed.exitCode, 9);
  const retry = await runVerificationPlan({ ...common, environment: { ...process.env } });
  assert.equal(retry.steps[0].cache.hit, false);
  assert.equal(retry.steps[0].status, "passed");
  for (const [option, overrides] of [["no-cache", { noCache: true }], ["fresh", { fresh: true }]]) {
    const forced = await runVerificationPlan({ ...common, ...overrides, environment: { ...process.env } });
    assert.equal(forced.steps[0].cache.hit, false, JSON.stringify({ option, cache: forced.steps[0].cache, status: forced.steps[0].status }));
    assert.equal(forced.steps[0].status, "passed");
  }
  assert.equal(readFileSync(join(paths.root, "count.txt"), "utf8"), "4");
});

test("evidence records effective environment hashes without exposing secret override values", async (t) => {
  const paths = fixture(t);
  const script = join(paths.root, "env.mjs");
  write(script, 'if(process.env.API_KEY!=="real-secret")process.exit(8);console.log("env-ok");\n');
  const report = await runVerificationPlan({
    ...paths,
    plan: [step("env", script, { env: { API_KEY: "real-secret", VISIBLE_SETTING: "yes" } })],
    cache: false,
    stdout: { write() {} },
    stderr: { write() {} },
  });
  assert.equal(report.status, "passed", JSON.stringify(report.steps));
  assert.equal(report.steps[0].env.overrides.API_KEY, "<redacted>");
  assert.equal(report.steps[0].env.overrides.VISIBLE_SETTING, "yes");
  assert.equal(JSON.stringify(report).includes("real-secret"), false);
});

test("release build and desktop commands default fresh but can be explicitly configured for reuse", async (t) => {
  const { root, script, report, reportPath } = await run(t, {
    profile: "release",
    cache: true,
    plan: (root, script) => [step("ui-unit", script), step("desktop-build", script), step("desktop-test", script)],
  });
  assert.deepEqual(report.steps.map((entry) => entry.status), ["passed", "passed", "passed"]);
  const common = {
    root,
    wc: join(root, "workbench", ".work", "zcode"),
    reportPath,
    profile: "release",
    plan: [step("ui-unit", script), step("desktop-build", script), step("desktop-test", script)],
    cache: true,
    stdout: { write() {} },
    stderr: { write() {} },
  };
  const fresh = await runVerificationPlan(common);
  assert.deepEqual(fresh.steps.map((entry) => entry.status), ["reused", "passed", "passed"]);
  assert.equal(fresh.steps[1].cache.reason, "release-critical");
  const configured = await runVerificationPlan({ ...common, cacheRelease: true });
  assert.deepEqual(configured.steps.map((entry) => entry.status), ["reused", "reused", "reused"]);
});

test("corrupt cache index or missing source log causes a safe miss", async (t) => {
  const paths = fixture(t);
  const script = join(paths.root, "ok.mjs");
  write(script, 'console.log("ok");\n');
  const options = {
    ...paths,
    plan: [step("ok", script)],
    cache: true,
    stdout: { write() {} },
    stderr: { write() {} },
  };
  const first = await runVerificationPlan(options);
  rmSync(first.steps[0].logPath);
  const second = await runVerificationPlan(options);
  assert.equal(second.steps[0].cache.hit, false);
  assert.equal(second.steps[0].status, "passed");
  const cachePath = join(paths.root, "artifacts", "verification", "cache.json");
  write(cachePath, "not-json");
  const third = await runVerificationPlan(options);
  assert.equal(third.steps[0].cache.hit, false);
});

test("Windows resolves pnpm to its Node entry without cmd.exe and passes metacharacters literally", { skip: process.platform !== "win32" }, async (t) => {
  const { root } = fixture(t);
  const reportPath = join(root, "artifacts", "verification", "latest.json");
  const bin = join(root, "bin");
  write(join(bin, "pnpm.cmd"), '@echo off\r\n');
  write(
    join(bin, "node_modules", "pnpm", "bin", "pnpm.cjs"),
    'require("node:fs").writeFileSync("pnpm-args.json", JSON.stringify(process.argv.slice(2))); console.log("pnpm-ok");\n',
  );
  const environment = { ...process.env, PATH: `${bin};${process.env.PATH ?? process.env.Path ?? ""}` };
  delete environment.DCODE_NODE_EXE;
  delete environment.DCODE_PNPM;
  const parsed = parseCommand('pnpm check "semi;touch injected"');
  assert.deepEqual(parsed.args, ["check", "semi;touch injected"]);
  assert.throws(() => parseCommand("pnpm check & echo injected"), /unsafe|metacharacter|operator/i);
  const invocation = resolveCommand(parsed, { environment, platform: "win32", root });
  assert.equal(invocation.executable, process.execPath);
  assert.equal(invocation.args[0], join(bin, "node_modules", "pnpm", "bin", "pnpm.cjs"));
  const report = await runVerificationPlan({
    root,
    wc: join(root, "workbench", ".work", "zcode"),
    reportPath,
    plan: [{ id: "pnpm", command: 'pnpm check "semi;touch injected"', cwd: root }],
    cache: false,
    environment,
    stdout: { write() {} },
    stderr: { write() {} },
  });
  assert.equal(report.status, "passed", JSON.stringify(report.steps));
  assert.deepEqual(JSON.parse(readFileSync(join(root, "pnpm-args.json"), "utf8")), ["check", "semi;touch injected"]);
});

test("Windows direct commands prefer the repository Node/corepack toolchain and inject it into PATH", { skip: process.platform !== "win32" }, () => {
  const node = findRepositoryNode(ROOT);
  assert.ok(node, "repository toolchain must be installed");
  assert.match(node, /node-v24\.23\.0-win-x64[\\/]node\.exe$/);
  const resolved = resolveCommand(parseCommand("pnpm --filter @dcode/ui test"), { root: ROOT });
  assert.equal(resolved.executable, node);
  assert.equal(resolved.args[0], join(ROOT, ".tools", "node-v24.23.0-win-x64", "node_modules", "corepack", "dist", "pnpm.js"));
  assert.deepEqual(resolveCommand(parseCommand("node scripts/check.mjs"), { root: ROOT }).executable, node);
  const environment = repositoryEnvironment({ root: ROOT });
  assert.equal(environment.nodeExecutable, node);
  assert.equal(environment.environment.PATH.split(";")[0], dirname(node));
  assert.equal(environment.environment.PATH.split(";")[1], join(ROOT, ".tools", "bin"));
});

test("runtime fingerprint reuse detects source changes made during a command and never caches them", async (t) => {
  const paths = fixture(t);
  const packagePath = join(paths.wc, "package.json");
  write(packagePath, '{"name":"runtime-v1"}\n');
  const first = collectRepositorySnapshot({ ...paths, evidenceDirectory: join(paths.root, "artifacts", "verification") });
  const reused = collectRepositorySnapshot({ ...paths, evidenceDirectory: join(paths.root, "artifacts", "verification"), runtimeState: first.runtimeState });
  assert.equal(reused.runtimeFingerprint, first.runtimeFingerprint);
  assert.equal(reused.inputFingerprint, first.inputFingerprint);
  write(packagePath, '{"name":"runtime-v2"}\n');
  const changed = collectRepositorySnapshot({ ...paths, evidenceDirectory: join(paths.root, "artifacts", "verification"), runtimeState: reused.runtimeState });
  assert.notEqual(changed.runtimeFingerprint, first.runtimeFingerprint);

  const script = join(paths.root, "mutate.mjs");
  write(script, 'import fs from "node:fs";if(process.env.MUTATE_RUNTIME)fs.writeFileSync("workbench/.work/zcode/package.json", JSON.stringify({name:"runtime-v3"})); console.log("ok");\n');
  const options = {
    ...paths,
    plan: [step("runtime", script)],
    cache: true,
    environment: { ...process.env, MUTATE_RUNTIME: "1" },
    stdout: { write() {} },
    stderr: { write() {} },
  };
  const mutated = await runVerificationPlan(options);
  assert.equal(mutated.status, "passed");
  assert.equal(mutated.steps[0].cache.reason, "input-changed-during-command");
  assert.equal(mutated.inputChanged, true);
  const cachePath = join(paths.root, "artifacts", "verification", "cache.json");
  if (existsSync(cachePath)) assert.equal(Object.keys(JSON.parse(readFileSync(cachePath, "utf8")).entries).length, 0);
  const stable = await runVerificationPlan({ ...options, environment: { ...process.env } });
  assert.equal(stable.steps[0].cache.hit, false);
  assert.equal(stable.steps[0].cache.reason, "not-found");
  const hit = await runVerificationPlan({ ...options, environment: { ...process.env } });
  assert.equal(hit.steps[0].status, "reused");
});

test("bash runs as an executable argument list and unsafe shell operators are rejected", () => {
  const parsed = parseCommand('bash scripts/check.sh "two words"');
  assert.deepEqual(parsed, { command: "bash", args: ["scripts/check.sh", "two words"] });
  assert.throws(() => parseCommand("bash scripts/check.sh && echo injected"), /unsafe|metacharacter|operator/i);
  assert.throws(() => parseCommand("bash scripts/check.sh\nrm -rf x"), /unsafe|metacharacter|operator/i);
});

test("CLI writes a custom --report path", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "dcode-verify-cli-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const reportPath = join(directory, "custom-report.json");
  const script = fileURLToPath(new URL("./verify.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [script, "--profile", "docs", "--base", "HEAD", "--fresh", "--report", reportPath], {
    cwd: ROOT,
    encoding: "utf8",
    timeout: 60000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(existsSync(reportPath), true, result.stdout);
  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  assert.equal(report.status, "passed");
  assert.equal(report.steps[0].status, "passed");
  assert.equal(report.cache.enabled, false);
});

test("nested executor modules resolve the repository root, not scripts/", () => {
  assert.equal(VERIFICATION_ROOT, ROOT);
});

test("CLI supports --report, --fresh and --no-cache and rejects unknown arguments", () => {
  const script = fileURLToPath(new URL("./verify.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [script, "--help"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /--report/);
  assert.match(result.stdout, /--fresh/);
  assert.match(result.stdout, /--no-cache/);
  assert.match(result.stdout, /--cache-release/);
  const invalid = spawnSync(process.execPath, [script, "--bogus"], { cwd: ROOT, encoding: "utf8" });
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /unknown argument/);
});

test("cache critical policy separates local dir/fast runs from compressed installers and full regression", async () => {
  const mod = await import("./lib/verification-cache.mjs");
  {
    assert.equal(mod.isReleaseCritical({ id: "desktop-build", command: "bash scripts/build-desktop.sh dir", env: { DCODE_SKIP_PUBLISH: "1" } }), false);
    assert.equal(mod.isReleaseCritical({ id: "desktop-build", command: "bash scripts/build-desktop.sh zip dir", env: { DCODE_SKIP_PUBLISH: "1" } }), true);
    assert.equal(mod.isReleaseCritical({ id: "desktop-build", command: "bash scripts/build-desktop.sh dir", env: {} }), true);
    assert.equal(mod.isReleaseCritical({ id: "desktop-build", command: "bash scripts/build-desktop.sh", env: { DCODE_SKIP_PUBLISH: "1" } }), true);
    assert.equal(mod.isReleaseCritical({ id: "desktop-build", command: "node runner.mjs desktop-build" }), true);
    assert.equal(mod.isReleaseCritical({ id: "build-ui", command: "bash scripts/build-dcode-ui.sh" }), false);
    assert.equal(mod.isReleaseCritical({ id: "desktop-test", command: "bash scripts/test-desktop.sh --fast --skip-unit" }), false);
    assert.equal(mod.isReleaseCritical({ id: "desktop-test", command: "bash scripts/test-desktop.sh --skip-unit" }), true);
  }
});

test("cache output sentinels block reuse when declared artifacts are deleted or modified", async (t) => {
  const { findCachedEvidence, writeCacheEntry } = await import("./lib/verification-cache.mjs");
  const { root } = fixture(t);
  const evidenceDirectory = join(root, "artifacts", "verification");
  const runDir = join(evidenceDirectory, "runs", "fixture-run");
  mkdirSync(runDir, { recursive: true });
  const logPath = join(runDir, "01-build-ui.log");
  writeFileSync(logPath, "build ok\n");
  const logSha = createHash("sha256").update(readFileSync(logPath)).digest("hex");
  const reportPath = join(runDir, "report.json");
  const sentinelRel = "out-cache-test/sentinel.txt";
  const sentinelAbs = join(root, sentinelRel);
  write(join(root, ".gitignore"), "out-cache-test/\n");
  write(sentinelAbs, "artifact-v1\n");
  const cacheKey = "cache-key-sentinel-test";
  const record = {
    id: "build-ui",
    cacheKey,
    status: "passed",
    exitCode: 0,
    logSha256: logSha,
    logPath,
    outputTail: "build ok\n",
    durationMs: 10,
    endedAt: new Date().toISOString(),
    evidence: { reportPath },
  };
  writeFileSync(reportPath, JSON.stringify({ status: "passed", runId: "fixture-run", steps: [record] }));
  writeCacheEntry({ evidenceDirectory, cacheKey, step: record, cacheOutputs: [sentinelRel], root });

  const lookup = () => findCachedEvidence({ evidenceDirectory, cacheKey, releaseCritical: false, cacheRelease: false, cacheOutputs: [sentinelRel], root });
  assert.ok(lookup().entry, "matching sentinel should allow reuse");

  writeFileSync(sentinelAbs, "artifact-v2-changed\n");
  assert.equal(lookup().entry, null);
  assert.equal(lookup().reason, "cache-outputs-changed-or-missing");

  writeFileSync(sentinelAbs, "artifact-v1\n");
  rmSync(sentinelAbs);
  assert.equal(lookup().entry, null, "deleted artifact must force a fresh run");
});

test("sanitizeHostShellEnvironment strips WorkBuddy shell shims and preserves toolchain TEMP", async (t) => {
  const { sanitizeHostShellEnvironment, findWindowsBash: findBash } = await import("./lib/verification-command.mjs");
  const { root } = fixture(t);
  const bashExe = join(root, "PortableGit", "bin", "bash.exe");
  write(bashExe, "");
  const env = {
    PATH: `D://workbuddy//sandbox-center-runtime-kit//shim//safe-bin;${join(root, "PortableGit", "mingw64", "bin")};C://Windows//System32`,
    TEMP: "C://Users//test//AppData//Local//Temp",
    TMP: "C://Users//test//AppData//Local//Temp",
    BASH_ENV: "C://shim//bash-env.sh",
    "BASH_FUNC_rm%%": "() { echo shim; }",
    CODEBUDDY_SAFE_DELETE_ENABLED: "1",
    CODEBUDDY_MCP_CONFIG: "x".repeat(15000),
    NODE_OPTIONS: '--require="D:/shim/sandbox-center-runtime-kit/node-language-shim.cjs" --max-old-space-size=4096',
  };
  const clean = sanitizeHostShellEnvironment(env, "win32");
  assert.equal(clean.BASH_ENV, undefined);
  assert.equal(clean["BASH_FUNC_rm%%"], undefined);
  assert.equal(clean.CODEBUDDY_MCP_CONFIG, undefined);
  assert.equal(clean.CODEBUDDY_SAFE_DELETE_ENABLED, undefined);
  assert.equal(clean.TEMP, env.TEMP);
  assert.equal(clean.TMPDIR, "/tmp");
  assert.equal(clean.NODE_OPTIONS, "--max-old-space-size=4096");
  assert.ok(!clean.PATH.includes("safe-bin"));

  // PortableGit mingw64/bin layout resolves to PortableGit/bin/bash.exe even without DCODE_BASH.
  const gitExe = join(root, "PortableGit", "mingw64", "bin", "git.exe");
  write(gitExe, "");
  mkdirSync(dirname(bashExe), { recursive: true });
  writeFileSync(bashExe, "");
  assert.equal(findBash({ PATH: dirname(gitExe) }), bashExe);
});
