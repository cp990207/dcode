import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { formatVerificationPlan, PROFILES, selectVerificationPlan } from "./verification-plan.mjs";
import { parseCommand } from "./lib/verification-command.mjs";

const ids = (plan) => plan.map((step) => step.id);

test("docs profile only checks whitespace and does not run product suites", () => {
  const plan = selectVerificationPlan({ profile: "docs", changedFiles: ["README.md"] });
  assert.deepEqual(ids(plan), ["diff-check"]);
});

test("CSS changes select UI build, smoke, UX and visual but not Provider or desktop packaging", () => {
  const plan = selectVerificationPlan({
    profile: "merge",
    changedFiles: ["workbench/apps/dcode-ui/src/styles-redesign.css"],
  });
  const selected = ids(plan);
  for (const id of ["ui-unit", "build-ui", "smoke", "ux", "visual"]) {
    assert.equal(selected.includes(id), true, id);
  }
  // build-ui (build-dcode-ui.sh) already runs the identical tsc -p tsconfig.json --noEmit (ADR-016 dedup).
  assert.equal(selected.includes("ui-typecheck"), false);
  for (const id of ["provider", "resilience", "tool-liveness", "desktop-build", "desktop-test"]) {
    assert.equal(selected.includes(id), false, id);
  }
});

test("merge plan selects focused UX scenarios from changed files", () => {
  const cases = [
    ["workbench/apps/dcode-ui/src/app/HomeView.tsx", "redesign"],
    ["workbench/apps/dcode-ui/src/app/Sidebar.tsx", "workspace"],
    ["workbench/apps/dcode-ui/src/app/ComposerMentionMenu.tsx", "composer-model"],
    ["workbench/apps/dcode-ui/src/app/SettingsPanel.tsx", "panels-statusbar"],
    ["workbench/apps/dcode-ui/src/styles-redesign.css", "responsive-perf"],
    ["workbench/apps/dcode-ui/src/chat/ChatComposer.tsx", "chat"],
  ];
  for (const [file, scenario] of cases) {
    const plan = selectVerificationPlan({ profile: "merge", changedFiles: [file] });
    const pattern = scenario === "chat"
      ? /--scenario [^ ]*chat/
      : new RegExp(`--scenario ${scenario}`);
    assert.match(plan.find((entry) => entry.id === "ux").command, pattern);
  }
  const harness = selectVerificationPlan({ profile: "merge", changedFiles: ["scripts/e2e-ux.mjs"] });
  assert.doesNotMatch(harness.find((entry) => entry.id === "ux").command, /--scenario/);
});

test("E2E harness changes select the suites they can affect", () => {
  const smoke = selectVerificationPlan({ profile: "merge", changedFiles: ["scripts/e2e-smoke.mjs"] });
  assert.equal(ids(smoke).includes("build-ui"), true);
  assert.equal(ids(smoke).includes("smoke"), true);

  const desktop = selectVerificationPlan({ profile: "merge", changedFiles: ["scripts/runtime-build-cache.mjs"] });
  assert.equal(ids(desktop).includes("desktop-build"), true);
  assert.equal(ids(desktop).includes("desktop-test"), true);
  assert.equal(ids(desktop).includes("pipeline-tests"), true);

  for (const file of ["scripts/e2e-ux/refinement.mjs", "scripts/e2e-ui-refinement.sh", "scripts/e2e-ui-redesign.mjs"]) {
    const uiHarness = selectVerificationPlan({ profile: "merge", changedFiles: [file] });
    assert.equal(ids(uiHarness).includes("build-ui"), true, file);
    assert.equal(ids(uiHarness).includes("ux"), true, file);
  }

  const portableCache = selectVerificationPlan({ profile: "merge", changedFiles: ["scripts/lib/portable-test-cache.mjs"] });
  assert.equal(ids(portableCache).includes("desktop-build"), true);
  assert.equal(ids(portableCache).includes("desktop-test"), true);
  assert.equal(ids(portableCache).includes("pipeline-tests"), true);

  const desktopRefinement = selectVerificationPlan({
    profile: "merge",
    changedFiles: ["scripts/e2e-desktop-ui-refinement.mjs"],
  });
  assert.equal(ids(desktopRefinement).includes("desktop-build"), true);
  assert.equal(ids(desktopRefinement).includes("desktop-refinement"), true);
  assert.equal(ids(desktopRefinement).includes("desktop-test"), true);
});

test("validation pipeline changes select their contract tests", () => {
  for (const file of [
    "scripts/verification-plan.mjs",
    "scripts/verify.mjs",
    "scripts/lib/verification-runner.mjs",
    "scripts/test-ux-scenarios.test.mjs",
  ]) {
    const plan = selectVerificationPlan({ profile: "quick", changedFiles: [file] });
    assert.equal(ids(plan).includes("pipeline-tests"), true, file);
  }
});

test("Provider changes add the dedicated Provider suite without visual baselines", () => {
  const plan = selectVerificationPlan({
    profile: "merge",
    changedFiles: ["workbench/apps/dcode-ui/src/app/SettingsPanel.tsx"],
  });
  const selected = ids(plan);
  assert.equal(selected.includes("provider"), true);
  assert.equal(selected.includes("visual"), false);
  assert.equal(selected.includes("desktop-build"), false);
});

test("chat core changes select UI, Provider, resilience and focused chat UX coverage", () => {
  const plan = selectVerificationPlan({
    profile: "merge",
    changedFiles: ["workbench/apps/dcode-desktop/src/chat/ChatService.ts"],
  });
  const selected = ids(plan);
  for (const id of ["ui-unit", "provider", "resilience", "desktop-build", "desktop-test"]) {
    assert.equal(selected.includes(id), true, id);
  }
  assert.equal(selected.includes("ui-typecheck"), false, "desktop-build already runs tsc --noEmit via build-dcode-ui.sh");
  assert.match(plan.find((entry) => entry.id === "ux").command, /--scenario chat/);
});

test("chat fixture and desktop chat E2E select their affected verification surfaces", () => {
  const fixturePlan = selectVerificationPlan({
    profile: "merge",
    changedFiles: ["scripts/e2e-ux/chat-fixture.mjs"],
  });
  const fixtureIds = ids(fixturePlan);
  assert.equal(fixtureIds.includes("visual"), true);
  assert.match(fixturePlan.find((entry) => entry.id === "ux").command, /--scenario chat/);

  const desktopPlan = selectVerificationPlan({
    profile: "merge",
    changedFiles: ["scripts/e2e-desktop-chat.mjs"],
  });
  const desktopIds = ids(desktopPlan);
  for (const id of ["desktop-build", "desktop-test"]) {
    assert.equal(desktopIds.includes(id), true, id);
  }
  assert.match(desktopPlan.find((entry) => entry.id === "desktop-test").command, /--fast/);
});

test("desktop shell changes add one build and one desktop regression instead of UI E2E", () => {
  const plan = selectVerificationPlan({
    profile: "merge",
    changedFiles: ["workbench/apps/dcode-desktop/src/main.ts"],
  });
  const selected = ids(plan);
  assert.equal(selected.includes("desktop-build"), true);
  assert.equal(selected.includes("desktop-test"), true);
  assert.match(plan.find((entry) => entry.id === "desktop-test").command, /--fast/);
  assert.equal(selected.includes("build-ui"), false);
  assert.equal(selected.includes("smoke"), false);
});

test("core patch changes require both boundary self-tests and the real boundary check", () => {
  const plan = selectVerificationPlan({
    profile: "merge",
    changedFiles: ["workbench/patches/zcode-safe-tool-concurrency.patch"],
  });
  const selected = ids(plan);
  assert.equal(selected.includes("core-boundary-tests"), true);
  assert.equal(selected.includes("core-boundary"), true);
  assert.equal(selected.includes("core-runtime"), true);
});

test("release profile runs the complete matrix exactly once", () => {
  const plan = selectVerificationPlan({ profile: "release", changedFiles: [] });
  const selected = ids(plan);
  assert.equal(new Set(selected).size, selected.length);
  assert.equal(selected.includes("build-ui"), false, "desktop build already builds UI");
  assert.doesNotMatch(plan.find((entry) => entry.id === "ux").command, /--scenario/);
  for (const id of [
    "ui-unit",
    "ui-typecheck",
    "lint",
    "architecture",
    "smoke",
    "ux",
    "visual",
    "provider",
    "resilience",
    "tool-liveness",
    "redesign",
    "core-boundary",
    "core-runtime",
    "pipeline-tests",
    "desktop-build",
    "desktop-refinement",
    "desktop-test",
  ]) {
    assert.equal(selected.includes(id), true, id);
  }
});

test("every planned command is accepted by the safe verification parser", () => {
  for (const profile of PROFILES) {
    for (const changedFiles of [
      [],
      ["workbench/apps/dcode-ui/src/styles-redesign.css"],
      ["workbench/patches/zcode-safe-tool-concurrency.patch"],
      ["scripts/e2e-desktop-ui-refinement.mjs"],
    ]) {
      const plan = selectVerificationPlan({ profile, changedFiles });
      for (const entry of plan) {
        assert.doesNotThrow(() => parseCommand(entry.command), `${profile}:${entry.id}`);
      }
    }
  }
});

test("all supported profiles return unique ordered steps", () => {
  for (const profile of PROFILES) {
    const plan = selectVerificationPlan({ profile, changedFiles: ["workbench/apps/dcode-ui/src/app/App.tsx"] });
    assert.equal(new Set(ids(plan)).size, plan.length, profile);
  }
});

test("CLI prints the collected changed-file count", () => {
  const script = fileURLToPath(new URL("./verification-plan.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [script, "--profile", "docs", "--base", "HEAD"], {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /变更文件：\d+/);
});

test("package and desktop profiles run a dir-only build and fast desktop regression under a 300s budget", () => {
  for (const profile of ["package", "desktop"]) {
    const plan = selectVerificationPlan({
      profile,
      changedFiles: ["workbench/apps/dcode-ui/src/app/SettingsPanel.tsx"],
    });
    assert.equal(plan.budgetSeconds, 300);
    const build = plan.find((entry) => entry.id === "desktop-build");
    const testStep = plan.find((entry) => entry.id === "desktop-test");
    assert.ok(build && testStep);
    assert.equal(build.command, "bash scripts/build-desktop.sh dir");
    assert.equal(build.env?.DCODE_SKIP_PUBLISH, "1");
    assert.doesNotMatch(build.command, /\b(?:zip|nsis|portable)\b/);
    assert.match(testStep.command, /--fast/);
    assert.match(testStep.command, /--skip-unit/);
    assert.ok(testStep.cacheOutputs?.some((p) => p.endsWith("win-unpacked/dcode.exe")));
    for (const mandatory of ["diff-check", "ui-unit", "lint", "desktop-build", "desktop-test"]) {
      assert.ok(ids(plan).includes(mandatory), `${profile} missing ${mandatory}`);
    }
    assert.ok(ids(plan).includes("architecture"), `${profile} UI change should include architecture`);
    assert.equal(new Set(ids(plan)).size, ids(plan).length);
    // Estimate budget is consistent with selected steps.
    const sum = plan.reduce((total, entry) => total + entry.estimateSeconds, 0);
    assert.equal(plan.estimatedSeconds, sum);
  }
});

test("package budget explicitly reports deferred suites instead of silently dropping or faking them", () => {
  const changedFiles = [
    "workbench/apps/dcode-ui/src/styles-modern.css",
    "workbench/apps/dcode-ui/src/app/ProviderSettings.tsx",
    "workbench/apps/dcode-ui/src/app/connection.ts",
  ];
  const plan = selectVerificationPlan({ profile: "package", changedFiles, budgetSeconds: 150 });
  const selectedIds = ids(plan);
  assert.ok(plan.deferred.length > 0, "tiny budget must defer at least one optional suite");
  for (const deferred of plan.deferred) {
    assert.equal(selectedIds.includes(deferred.id), false, `deferred suite ${deferred.id} must not be in executable plan`);
  }
  // Mandatory packaging and core boundary checks never deferred even under tiny budgets.
  for (const mandatory of ["desktop-build", "desktop-test", "ui-unit", "lint", "diff-check"]) {
    assert.ok(selectedIds.includes(mandatory), `${mandatory} must never be deferred`);
  }
  const text = formatVerificationPlan(plan, { profile: "package", changedFiles });
  assert.match(text, /因 150s 预算顺延/);
  assert.match(text, /本次未执行、不算已通过/);
  assert.match(text, /--budget-seconds 0/);

  const uncapped = selectVerificationPlan({ profile: "package", changedFiles, budgetSeconds: 0 });
  assert.equal(uncapped.deferred.length, 0);
  for (const id of ["visual", "provider", "resilience", "smoke", "ux"]) {
    assert.ok(ids(uncapped).includes(id), `uncapped package plan should include relevant ${id}`);
  }
});

test("package never pads budget with unrelated suites (pure desktop shell change skips browser UX/visual)", () => {
  const plan = selectVerificationPlan({
    profile: "package",
    changedFiles: ["workbench/apps/dcode-desktop/src/main.ts"],
    budgetSeconds: 0,
  });
  const selected = ids(plan);
  for (const id of ["desktop-build", "desktop-test", "ui-unit"]) {
    assert.ok(selected.includes(id), id);
  }
  for (const id of ["smoke", "ux", "visual", "provider", "resilience"]) {
    assert.equal(selected.includes(id), false, `unrelated ${id} must not run for pure desktop shell change`);
  }
});

test("test-only edits skip packaging and browser E2E in merge and browser E2E in package", () => {
  const mergePlan = selectVerificationPlan({
    profile: "merge",
    changedFiles: ["workbench/apps/dcode-ui/src/app/Foo.test.tsx"],
  });
  for (const id of ["ui-unit", "ui-typecheck", "lint", "core-boundary"]) {
    assert.ok(ids(mergePlan).includes(id), id);
  }
  for (const id of ["desktop-build", "desktop-test", "build-ui", "smoke", "ux", "visual", "provider"]) {
    assert.equal(ids(mergePlan).includes(id), false, `merge should skip ${id} for pure test edit`);
  }

  const scriptTestPlan = selectVerificationPlan({
    profile: "package",
    changedFiles: ["scripts/test-verification-plan.test.mjs"],
    budgetSeconds: 0,
  });
  assert.ok(ids(scriptTestPlan).includes("pipeline-tests"));
  for (const id of ["smoke", "ux", "visual", "provider", "resilience"]) {
    assert.equal(ids(scriptTestPlan).includes(id), false, `script test edit should not select ${id}`);
  }
});

test("merge uses dir-only desktop build and deduplicated contract unit tests", () => {
  const plan = selectVerificationPlan({
    profile: "merge",
    changedFiles: ["workbench/apps/dcode-desktop/src/main.ts"],
  });
  const selected = ids(plan);
  assert.ok(selected.includes("pipeline-tests"));
  assert.ok(selected.includes("desktop-build"));
  assert.equal(plan.find((entry) => entry.id === "desktop-build").command, "bash scripts/build-desktop.sh dir");
  const dt = plan.find((entry) => entry.id === "desktop-test");
  assert.match(dt.command, /--fast/);
  assert.match(dt.command, /--skip-unit/);
});

test("lockfile and sync script changes select boundary and packaging coverage instead of static-only", () => {
  for (const file of ["workbench/lockfile/pnpm-lock.yaml", "workbench/scripts/sync-app.sh", "scripts/core-lockfile.mjs"]) {
    const plan = selectVerificationPlan({ profile: "merge", changedFiles: [file] });
    for (const id of ["core-boundary", "pipeline-tests", "desktop-build", "desktop-test"]) {
      assert.ok(ids(plan).includes(id), `${file} should select ${id}`);
    }
  }
});

test("release profile ignores budget and keeps full desktop and packaged installer coverage", () => {
  const plan = selectVerificationPlan({ profile: "release", changedFiles: [], budgetSeconds: 120 });
  assert.equal(plan.budgetSeconds, 0);
  assert.equal(plan.deferred.length, 0);
  assert.equal(plan.find((entry) => entry.id === "desktop-build").command, "bash scripts/build-desktop.sh");
  assert.match(plan.find((entry) => entry.id === "desktop-test").command, /--skip-unit/);
  assert.doesNotMatch(plan.find((entry) => entry.id === "desktop-test").command, /--fast/);
});

test("doctor script changes select doctor self-test and clean-env changes select pipeline contract tests", () => {
  const doctorPlan = selectVerificationPlan({ profile: "merge", changedFiles: ["scripts/doctor.mjs"] });
  assert.ok(ids(doctorPlan).includes("doctor-test"));
  assert.equal(ids(doctorPlan).includes("desktop-build"), false);
  const cleanEnvPlan = selectVerificationPlan({ profile: "merge", changedFiles: ["scripts/clean-env.sh"] });
  assert.ok(ids(cleanEnvPlan).includes("pipeline-tests"));
});

test("package on core patch changes keeps core-boundary and core-boundary-tests mandatory even under tight budget", () => {
  const plan = selectVerificationPlan({
    profile: "package",
    changedFiles: ["workbench/patches/zcode-safe-tool-concurrency.patch"],
    budgetSeconds: 60,
    runtimeCurrent: true,
  });
  for (const id of ["core-boundary", "core-boundary-tests", "pipeline-tests", "desktop-build", "desktop-test"]) {
    assert.ok(ids(plan).includes(id), id);
  }
});

test("package chosen optional suites keep their focused commands/estimates and never exceed budget unless mandatory alone does", () => {
  const plan = selectVerificationPlan({
    profile: "package",
    changedFiles: ["workbench/apps/dcode-ui/src/app/Composer.tsx"],
    runtimeCurrent: true,
  });
  const ux = plan.find((entry) => entry.id === "ux");
  assert.ok(ux);
  assert.match(ux.command, /--scenario composer-model/);
  assert.ok(plan.estimatedSeconds <= plan.budgetSeconds, `estimated ${plan.estimatedSeconds}s must not exceed ${plan.budgetSeconds}s budget when mandatory fits`);
});
