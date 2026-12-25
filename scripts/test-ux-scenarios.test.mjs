import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  FULL_UX_FLOW,
  UX_SCENARIOS,
  UX_SCENARIO_PHASES,
  formatUxScenarioList,
  parseUxScenarioArgs,
  selectUxScenarioFlow,
} from "./e2e-ux/planner.mjs";

const scenarioNames = UX_SCENARIOS.map((scenario) => scenario.name);

test("scenario registry exposes the seven stable UX scenario names", () => {
  assert.deepEqual(scenarioNames, [
    "redesign",
    "workspace",
    "composer-model",
    "panels-statusbar",
    "responsive-perf",
    "refinement",
    "chat",
  ]);
  assert.equal(new Set(scenarioNames).size, scenarioNames.length);
  for (const scenario of UX_SCENARIOS) {
    assert.ok(scenario.description.length > 0, scenario.name);
    assert.ok(UX_SCENARIO_PHASES[scenario.name].length > 0, scenario.name);
  }
});

test("default and all select the original full flow", () => {
  assert.deepEqual(selectUxScenarioFlow(), FULL_UX_FLOW);
  assert.deepEqual(selectUxScenarioFlow(["all"]), FULL_UX_FLOW);
  assert.deepEqual(selectUxScenarioFlow(["redesign,all"]), FULL_UX_FLOW);
});

test("scenario selection accepts repeated and comma-separated values and removes duplicates", () => {
  assert.deepEqual(selectUxScenarioFlow(["redesign", "composer-model,responsive-perf"]), [
    "redesign",
    "composer-model",
    "responsive-perf",
  ]);
  assert.deepEqual(selectUxScenarioFlow(["workspace", "workspace"]), [
    "workspace-session",
    "workspace-management",
  ]);
});

test("scenario selection always preserves canonical full-flow order", () => {
  assert.deepEqual(selectUxScenarioFlow(["responsive-perf,workspace", "composer-model,redesign"]), [
    "redesign",
    "workspace-session",
    "composer-model",
    "workspace-management",
    "responsive-perf",
  ]);
});

test("scenario selection rejects unknown names and malformed CLI values", () => {
  assert.throws(() => selectUxScenarioFlow(["missing"]), /未知 UX 场景.*missing/);
  assert.throws(() => selectUxScenarioFlow(["all,missing"]), /未知 UX 场景.*missing/);
  assert.throws(() => parseUxScenarioArgs(["--scenario"]), /--scenario 缺少值/);
  assert.throws(() => parseUxScenarioArgs(["--scenario="]), /--scenario 缺少值/);
  assert.throws(() => parseUxScenarioArgs(["--scenario", "redesign,,workspace"]), /空场景/);
  assert.throws(() => parseUxScenarioArgs(["--unknown"]), /未知参数.*--unknown/);
});

test("CLI parser supports list mode and --scenario=value", () => {
  assert.deepEqual(parseUxScenarioArgs(["--list-scenarios"]), {
    listScenarios: true,
    scenarioValues: [],
  });
  assert.deepEqual(parseUxScenarioArgs(["--scenario=redesign", "--scenario", "workspace,composer-model"]), {
    listScenarios: false,
    scenarioValues: ["redesign", "workspace,composer-model"],
  });
  assert.match(formatUxScenarioList(), /redesign\s+—/);
  assert.match(formatUxScenarioList(), /responsive-perf\s+—/);
});

test("full flow is exactly the ordered union of scenario phases", () => {
  const phases = Object.values(UX_SCENARIO_PHASES).flat();
  assert.equal(new Set(phases).size, phases.length);
  assert.deepEqual([...phases].sort(), [...FULL_UX_FLOW].sort());
  assert.deepEqual(FULL_UX_FLOW, [
    "redesign",
    "workspace-session",
    "composer-model",
    "workspace-management",
    "panels-statusbar",
    "responsive-perf",
    "refinement",
    "chat",
  ]);
});

test("list mode prints scenarios without starting the E2E server", () => {
  const script = fileURLToPath(new URL("./e2e-ux.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [script, "--list-scenarios"], {
    encoding: "utf8",
    timeout: 10000,
  });
  assert.equal(result.status, 0, result.stderr);
  for (const name of scenarioNames) assert.match(result.stdout, new RegExp(`^${name} —`, "m"));
  assert.doesNotMatch(result.stdout, /启动 server|场景 reset/);
});

test("shell wrapper forwards scenario arguments", async () => {
  const shell = await readFile(new URL("./e2e-ux.sh", import.meta.url), "utf8");
  assert.match(shell, /exec node scripts\/e2e-ux\.mjs "\$@"/);
});

test("every full-flow phase has an importable scenario runner", async () => {
  const runners = {
    redesign: ["redesign.mjs", "runRedesign"],
    "workspace-session": ["workspace-session.mjs", "runWorkspaceSession"],
    "composer-model": ["composer-model.mjs", "runComposerModel"],
    "workspace-management": ["workspace-management.mjs", "runWorkspaceManagement"],
    "panels-statusbar": ["panels-statusbar.mjs", "runPanelsStatusbar"],
    "responsive-perf": ["responsive-perf.mjs", "runResponsivePerf"],
    refinement: ["refinement.mjs", "runRefinement"],
    chat: ["chat.mjs", "runChat"],
  };
  assert.deepEqual(Object.keys(runners), FULL_UX_FLOW);
  for (const phase of FULL_UX_FLOW) {
    const [file, exportName] = runners[phase];
    const path = fileURLToPath(new URL(`./e2e-ux/${file}`, import.meta.url));
    assert.equal(existsSync(path), true, path);
    const module = await import(pathToFileURL(path));
    assert.equal(typeof module[exportName], "function", `${phase}:${exportName}`);
  }
});

test("legacy full-flow assertion blocks are preserved byte-for-byte after indentation normalization", async () => {
  const manifest = JSON.parse(
    await readFile(new URL("./e2e-ux/legacy-flow.json", import.meta.url), "utf8"),
  );
  assert.deepEqual(Object.keys(manifest.phases), FULL_UX_FLOW.filter((phase) => manifest.phases[phase]));
  for (const phase of FULL_UX_FLOW) {
    if (!manifest.phases[phase]) continue;
    const source = await readFile(
      new URL(`./e2e-ux/${manifest.phases[phase].file}`, import.meta.url),
      "utf8",
    );
    const begin = `// BEGIN LEGACY ${phase}`;
    const end = `// END LEGACY ${phase}`;
    const startIndex = source.indexOf(begin);
    const endIndex = source.indexOf(end, startIndex);
    assert.ok(startIndex >= 0 && endIndex > startIndex, `${phase} legacy markers missing`);
    const legacyLines = source
      .slice(startIndex + begin.length, endIndex)
      .split(/\r?\n/)
      .map((line) => line.trimStart());
    if (legacyLines[0] === "") legacyLines.shift();
    if (legacyLines.at(-1) === "") legacyLines.pop();
    const legacy = legacyLines.join("\n");
    const digest = createHash("sha256").update(legacy).digest("hex");
    assert.equal(digest, manifest.phases[phase].sha256, `${phase} legacy flow changed`);
  }
});
