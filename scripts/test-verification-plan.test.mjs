import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { PROFILES, selectVerificationPlan } from "./verification-plan.mjs";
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
  for (const id of ["ui-unit", "ui-typecheck", "build-ui", "smoke", "ux", "visual"]) {
    assert.equal(selected.includes(id), true, id);
  }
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
  for (const id of ["ui-unit", "ui-typecheck", "provider", "resilience", "desktop-build", "desktop-test"]) {
    assert.equal(selected.includes(id), true, id);
  }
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
