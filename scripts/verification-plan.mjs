#!/usr/bin/env node
/**
 * Risk-based verification planner without running test commands (ADR-016).
 *
 * Profiles:
 *   docs     git diff --check only
 *   quick    dev loop: affected unit/type/static checks + build-ui/smoke/focused UX when runtime UI changed
 *   merge    pre-merge gate by change surface; dir-only desktop build + fast desktop regression
 *   package  everyday packaging check with 300s default budget (explicit deferrals, never silent)
 *   desktop  alias of package (previously built zip+nsis+portable and ran full desktop tests ~11m)
 *   release  full release matrix (zip/nsis/portable, full UX/visual, full desktop) — ignores budget
 */
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
const UI_DIST_OUTPUTS = [
  "workbench/.work/zcode/apps/dcode-ui/dist/index.html",
  "workbench/.work/zcode/apps/dcode-ui/dist/version.json",
];
const WIN_UNPACKED_OUTPUTS = [
  "workbench/.work/zcode/apps/dcode-desktop/release/win-unpacked/dcode.exe",
];

export const PROFILES = ["docs", "quick", "merge", "package", "desktop", "release"];
export const DEFAULT_PACKAGE_BUDGET_SECONDS = 300;

// Union of script/pipeline contract unit tests. Runs once per plan; test-desktop.sh
// is invoked with --skip-unit in planned runs so these never execute twice.
export const PIPELINE_TEST_COMMAND =
  "node --test scripts/test-portable-test-cache.test.mjs scripts/test-publish-desktop-artifacts.test.mjs scripts/test-runtime-build-cache.test.mjs scripts/test-ux-scenarios.test.mjs scripts/test-verification-plan.test.mjs scripts/test-core-lockfile.test.mjs scripts/test-desktop-test-env.test.mjs scripts/test-dcode-runtime-env.test.mjs scripts/verify.test.mjs scripts/test-desktop-build-contract.test.mjs";

// Fast contract subset for UI/desktop/patch changes that do not touch the verification runner itself
// (skips verify.test.mjs, which spawns nested verification runs ~30s).
export const PIPELINE_TEST_FAST_COMMAND =
  "node --test scripts/test-portable-test-cache.test.mjs scripts/test-publish-desktop-artifacts.test.mjs scripts/test-runtime-build-cache.test.mjs scripts/test-ux-scenarios.test.mjs scripts/test-verification-plan.test.mjs scripts/test-core-lockfile.test.mjs scripts/test-desktop-test-env.test.mjs scripts/test-dcode-runtime-env.test.mjs scripts/test-desktop-build-contract.test.mjs";

const STEP_DEFINITIONS = {
  "diff-check": {
    command: "git diff --check",
    cwd: ROOT,
    reason: "Whitespace 与冲突标记",
    estimateSeconds: 1,
  },
  "ui-unit": {
    command: "pnpm --filter @dcode/ui test",
    cwd: WC,
    reason: "UI 全量单测（成本低）",
    estimateSeconds: 11,
  },
  "ui-typecheck": {
    command: "pnpm --filter @dcode/ui exec tsc -p tsconfig.json --noEmit",
    cwd: WC,
    reason: "UI 类型检查（仅无 build 步骤时单跑；build 内部已含 tsc --noEmit）",
    estimateSeconds: 16,
  },
  lint: {
    command: "pnpm lint",
    cwd: WC,
    reason: "Lint 与仓库级静态规则",
    estimateSeconds: 3,
  },
  architecture: {
    command: "pnpm architecture:check --changed",
    cwd: WC,
    reason: "架构边界",
    estimateSeconds: 16,
  },
  "core-boundary-tests": {
    command: "bash scripts/test-core-boundary.sh",
    cwd: ROOT,
    reason: "核心边界反证自测",
    estimateSeconds: 11,
  },
  "core-boundary": {
    command: "bash scripts/verify-core-boundary.sh",
    cwd: ROOT,
    reason: "核心源码与补丁哈希",
    estimateSeconds: 14,
  },
  "core-runtime": {
    command: "bash scripts/test-safe-tool-concurrency.sh",
    cwd: ROOT,
    reason: "安全工具并发、Bash 权限与 Hook 生命周期聚焦回归",
    estimateSeconds: 42,
  },
  "pipeline-tests": {
    command: PIPELINE_TEST_COMMAND,
    cwd: ROOT,
    reason: "验证/构建/安装/锁文件契约与缓存单测并集（计划内只跑一次）",
    estimateSeconds: 37,
  },
  "doctor-test": {
    command: "bash scripts/test-doctor.sh",
    cwd: ROOT,
    reason: "doctor 体检脚本 JSON 契约与缺失工作副本反证",
    estimateSeconds: 3,
  },
  "build-ui": {
    command: "bash scripts/build-dcode-ui.sh",
    cwd: ROOT,
    reason: "生成 E2E 所需 UI dist（安装指纹未变时跳过重复 install）",
    estimateSeconds: 28,
    cacheOutputs: UI_DIST_OUTPUTS,
  },
  smoke: {
    command: "bash scripts/e2e-smoke.sh",
    cwd: ROOT,
    reason: "核心会话/工具/审批闭环",
    estimateSeconds: 32,
  },
  ux: {
    command: "bash scripts/e2e-ux.sh",
    cwd: ROOT,
    reason: "布局、输入、模式、工作区与响应式（full）",
    estimateSeconds: 110,
  },
  visual: {
    command: "bash scripts/e2e-visual.sh",
    cwd: ROOT,
    reason: "确定性视觉基线（当前 108 张）",
    estimateSeconds: 78,
  },
  provider: {
    command: "bash scripts/e2e-provider.sh",
    cwd: ROOT,
    reason: "Provider 配置、Key、连接与编辑",
    estimateSeconds: 55,
  },
  resilience: {
    command: "bash scripts/e2e-resilience.sh",
    cwd: ROOT,
    reason: "杀进程、重连与会话恢复",
    estimateSeconds: 28,
  },
  "tool-liveness": {
    command: "bash scripts/e2e-tool-liveness.sh",
    cwd: ROOT,
    reason: "真实 Bash 长任务与后台取消",
    estimateSeconds: 45,
  },
  redesign: {
    command: "node scripts/e2e-ui-redesign.mjs",
    cwd: ROOT,
    reason: "无项目/非 Git/无模型诚实首启",
    estimateSeconds: 5,
  },
  "desktop-build": {
    command: "bash scripts/build-desktop.sh",
    cwd: ROOT,
    reason: "正式发布桌面构建（zip+nsis+portable 压缩并发布根目录 release）",
    estimateSeconds: 385,
  },
  "desktop-refinement": {
    command: "node scripts/e2e-desktop-ui-refinement.mjs",
    cwd: ROOT,
    reason: "真实 Electron 三档 DPI 与紧凑密度几何",
    estimateSeconds: 74,
  },
  "desktop-test": {
    command: "bash scripts/test-desktop.sh",
    cwd: ROOT,
    reason: "桌面完整回归（含 full portable）",
    estimateSeconds: 275,
  },
};

const CANONICAL_ORDER = [
  "diff-check",
  "pipeline-tests",
  "ui-unit",
  "ui-typecheck",
  "lint",
  "architecture",
  "core-boundary-tests",
  "core-boundary",
  "core-runtime",
  "desktop-build",
  "desktop-test",
  "doctor-test",
  "build-ui",
  "smoke",
  "ux",
  "visual",
  "provider",
  "resilience",
  "tool-liveness",
  "redesign",
  "desktop-refinement",
];

function step(id, overrides = {}) {
  const definition = STEP_DEFINITIONS[id];
  return { id, ...definition, ...overrides };
}

function desktopBuildDirStep(estimateSeconds) {
  return step("desktop-build", {
    command: "bash scripts/build-desktop.sh dir",
    env: { DCODE_SKIP_PUBLISH: "1" },
    cacheOutputs: WIN_UNPACKED_OUTPUTS,
    estimateSeconds,
    reason: estimateSeconds <= 110
      ? "一次 dir 桌面构建（运行时缓存命中；同时生成 UI dist 与 tsc 类型检查；只产 win-unpacked）"
      : "一次 dir 桌面构建（运行时缓存未命中，需重建 Server/CLI；同时生成 UI dist；只产 win-unpacked）",
  });
}

function desktopTestFastStep() {
  return step("desktop-test", {
    command: "bash scripts/test-desktop.sh --fast --skip-unit",
    cacheOutputs: WIN_UNPACKED_OUTPUTS,
    estimateSeconds: 105,
    reason: "桌面快速回归（win-unpacked 启动/chat/烟测/重启；契约单测已由 pipeline-tests 跑一次）",
  });
}

function desktopTestFullStep() {
  return step("desktop-test", {
    command: "bash scripts/test-desktop.sh --skip-unit",
    reason: "桌面完整回归（full portable；契约单测已由 pipeline-tests 跑一次）",
  });
}

function isTestOnlyFile(file) {
  if (/^scripts\/[^/]+\.test\.mjs$/.test(file)) return true;
  if (file.startsWith("workbench/apps/") && /\.(?:test|spec)\.(?:ts|tsx|js|mjs)$/.test(file)) return true;
  return false;
}

function matches(file, pattern) {
  return pattern.test(file);
}

function classify(file) {
  const ui =
    file.startsWith("workbench/apps/dcode-ui/") ||
    file.startsWith("scripts/e2e-ux/") ||
    /^scripts\/(?:build-dcode-ui\.sh|e2e-(?:smoke|ux|visual)\.(?:mjs|sh)|e2e-ui-(?:refinement\.sh|redesign\.mjs))$/.test(file);
  const desktop =
    file.startsWith("workbench/apps/dcode-desktop/") ||
    file === "scripts/e2e-desktop-chat.mjs" ||
    file === "scripts/e2e-desktop-ui-refinement.mjs" ||
    file === "scripts/lib/portable-test-cache.mjs" ||
    /^scripts\/(?:build-desktop|stage-desktop-resources|test-desktop(?:-[^/]+)?|publish-desktop-artifacts|runtime-build-cache)\.(?:mjs|sh)$/.test(file);
  const core =
    file.startsWith("workbench/patches/") ||
    file.startsWith("workbench/lockfile/") ||
    file.startsWith("workbench/scripts/") ||
    file === "references/LOCK.md" ||
    file === "scripts/test-safe-tool-concurrency.sh" ||
    file.endsWith("apply-core-patches.sh") ||
    file.endsWith("verify-core-boundary.sh") ||
    file.endsWith("test-core-boundary.sh") ||
    file === "scripts/core-lockfile.mjs" ||
    file === "scripts/workspace-install.mjs";
  const pipeline =
    /^scripts\/[^/]+\.test\.mjs$/.test(file) ||
    /^scripts\/(?:lib\/verification-(?:cache|command|input|runner)|verification-plan|verify|core-lockfile|workspace-install|rehearse-upgrade)\.mjs$/.test(file) ||
    file === "scripts/rehearse-upgrade.sh" ||
    file === "scripts/clean-env.sh" ||
    file.endsWith("workbench/scripts/sync-app.sh") ||
    file === "scripts/lib/portable-test-cache.mjs";
  const doctor = /^scripts\/(?:doctor\.(?:mjs|sh)|test-doctor\.sh)$/.test(file);
  const chat =
    file.startsWith("workbench/apps/dcode-ui/src/chat/") ||
    file.startsWith("workbench/apps/dcode-desktop/src/chat/") ||
    file === "scripts/e2e-ux/chat.mjs" ||
    file === "scripts/e2e-ux/chat-fixture.mjs" ||
    file === "scripts/e2e-desktop-chat.mjs";
  return {
    ui,
    desktop: desktop || file.startsWith("workbench/scripts/") || file.startsWith("workbench/lockfile/") || file === "scripts/core-lockfile.mjs" || file === "scripts/workspace-install.mjs",
    core,
    pipeline,
    doctor,
    chat,
    visual:
      (ui &&
        matches(
          file,
          /(?:styles?|styles-[^/]+|BrandMark|Icon|layout|public\/|\.css$)/i,
        )) ||
      file === "scripts/e2e-ux/chat-fixture.mjs" ||
      file.endsWith("e2e-visual.mjs") ||
      file.endsWith("e2e-visual.sh"),
    provider:
      (ui && matches(file, /(?:Provider|Settings|connection|model)/i)) ||
      (chat && matches(file, /(?:ProviderSettingsBridge|ModelAdapter|SearchAdapter|ChatService|ChatSettings)/i)) ||
      file.endsWith("e2e-provider.mjs") ||
      file.endsWith("e2e-provider.sh"),
    resilience:
      (ui && matches(file, /(?:connection|useZCodeSession|reconnect|session|App\.tsx)/i)) ||
      (chat && matches(file, /(?:ChatService|ChatStore|useChat|main\.ts|preload)/i)) ||
      file.endsWith("e2e-resilience.mjs") ||
      file.endsWith("e2e-resilience.sh"),
    tool:
      (ui && matches(file, /(?:Tool|Bash|background|liveness)/i)) ||
      file.endsWith("e2e-tool-liveness.mjs") ||
      file.endsWith("e2e-tool-liveness.sh"),
    redesign:
      (ui &&
        matches(
          file,
          /(?:HomeView|ModeRail|modeState|useModeState|ComposerMention|DetailPanel|commands|CommandPalette|ShortcutHelp|editorFocus|workspaceFiles|workspacePaths)/i,
        )) ||
      chat ||
      file.endsWith("e2e-ui-redesign.mjs"),
  };
}

const UX_SCENARIO_RULES = [
  { name: "redesign", pattern: /(?:HomeView|ModeRail|modeState|useModeState|DetailPanel|commands|CommandPalette|ShortcutHelp|editorFocus|workspaceFiles|workspacePaths)/i },
  { name: "workspace", pattern: /(?:Sidebar|workspace|session|archive|useZCodeSession)/i },
  { name: "composer-model", pattern: /(?:Composer|model|Provider|palette)/i },
  { name: "panels-statusbar", pattern: /(?:Settings|Statusbar|Context|SessionInsights|Plan|Interaction|Tool)/i },
  { name: "responsive-perf", pattern: /(?:styles?|layout|responsive|perf|\.css$)/i },
  { name: "refinement", pattern: /(?:refinement|tokens|styles-modern|BrandMark|Icon)/i },
  { name: "chat", pattern: /(?:Chat|chat|SearchControl|SourceDrawer)/i },
];
const UX_SCENARIO_ORDER = UX_SCENARIO_RULES.map((rule) => rule.name);
const FULL_UX_ESTIMATE_SECONDS = STEP_DEFINITIONS.ux.estimateSeconds;

function uxStep(files) {
  // Chat fixture changes affect only the chat scenario and chat visual targets.
  if (files.length > 0 && files.every((file) => file === "scripts/e2e-ux/chat-fixture.mjs")) {
    return step("ux", {
      command: "bash scripts/e2e-ux.sh --scenario chat",
      reason: "UX 场景：chat",
      estimateSeconds: 20,
    });
  }
  if (files.some((file) => /(?:^|\/)App\.tsx$/.test(file) || /^scripts\/e2e-ux(?:\.|\.sh|\/)/.test(file))) {
    return step("ux");
  }
  const selected = new Set();
  for (const file of files) {
    for (const rule of UX_SCENARIO_RULES) {
      if (rule.pattern.test(file)) selected.add(rule.name);
    }
  }
  if (selected.size === 0) return step("ux");
  const scenarios = UX_SCENARIO_ORDER.filter((name) => selected.has(name));
  return step("ux", {
    command: `bash scripts/e2e-ux.sh --scenario ${scenarios.join(",")}`,
    reason: `UX 场景：${scenarios.join(", ")}`,
    estimateSeconds: Math.max(15, Math.round((FULL_UX_ESTIMATE_SECONDS * scenarios.length) / UX_SCENARIO_ORDER.length) + 8),
  });
}

function orderedByPlan(idsSet, order) {
  return order.filter((id) => idsSet.has(id)).map((id) => id);
}

function attachMeta(plan, { deferred = [], budgetSeconds = 0 } = {}) {
  Object.defineProperties(plan, {
    deferred: { value: deferred, enumerable: false },
    budgetSeconds: { value: budgetSeconds, enumerable: false },
    estimatedSeconds: {
      value: plan.reduce((sum, entry) => sum + (entry.estimateSeconds ?? 0), 0),
      enumerable: false,
    },
  });
  return plan;
}

function pipelineTestsStep({ full }) {
  return full
    ? step("pipeline-tests")
    : step("pipeline-tests", {
        command: PIPELINE_TEST_FAST_COMMAND,
        estimateSeconds: 3,
        reason: "快速契约单测子集（不含 verify.test.mjs，验证执行器未变更时无需重跑）",
      });
}

function selectPackagePlan({ files, any, runtimeAny, budgetSeconds, runtimeCurrent, corePatchChanged }) {
  const budget = budgetSeconds === undefined || budgetSeconds === null
    ? DEFAULT_PACKAGE_BUDGET_SECONDS
    : Number(budgetSeconds);
  if (!Number.isFinite(budget) || budget < 0) throw new Error(`budgetSeconds must be a non-negative number, got ${budgetSeconds}`);
  const effectiveBudget = budget === 0 ? 0 : budget;

  const mandatoryIds = new Set(["diff-check", "ui-unit", "lint"]);
  if (runtimeAny("ui") || runtimeAny("desktop")) mandatoryIds.add("architecture");
  // Full core source hash (14s over ~35k files) only on core/lock changes in package; sync-app always checks patch hashes.
  if (any("core")) mandatoryIds.add("core-boundary");
  if (corePatchChanged) mandatoryIds.add("core-boundary-tests");
  if (any("pipeline") || runtimeAny("desktop") || any("core")) mandatoryIds.add("pipeline-tests");
  mandatoryIds.add("desktop-build");
  mandatoryIds.add("desktop-test");

  const baseStep = (id) => {
    if (id === "desktop-build") return desktopBuildDirStep(runtimeCurrent ? 98 : 240);
    if (id === "desktop-test") return desktopTestFastStep();
    if (id === "pipeline-tests") return pipelineTestsStep({ full: any("pipeline") });
    return step(id);
  };

  let mandatoryEstimate = 0;
  for (const id of mandatoryIds) mandatoryEstimate += baseStep(id).estimateSeconds;

  // Only suites relevant to the changed surfaces are eligible — we never fill
  // budget with unrelated suites. Smaller priority = higher priority.
  const optional = [];
  const addOptional = (id, priority, overrideStep) => {
    if (mandatoryIds.has(id)) return;
    optional.push({ step: overrideStep ?? step(id), priority });
  };
  if (any("core")) addOptional("core-runtime", 10);
  if (runtimeAny("ui") || runtimeAny("chat")) addOptional("smoke", 20);
  if (runtimeAny("ui") || runtimeAny("chat")) {
    addOptional("ux", 25, uxStep(files));
  }
  if (runtimeAny("redesign")) addOptional("redesign", 28);
  if (files.some((file) => classify(file).doctor)) addOptional("doctor-test", 26);
  if (runtimeAny("resilience")) addOptional("resilience", 32);
  if (runtimeAny("provider")) addOptional("provider", 40);
  if (runtimeAny("visual")) addOptional("visual", 45);
  if (runtimeAny("tool")) addOptional("tool-liveness", 42);
  if (files.includes("scripts/e2e-desktop-ui-refinement.mjs")) addOptional("desktop-refinement", 55);

  optional.sort((a, b) => a.priority - b.priority || CANONICAL_ORDER.indexOf(a.step.id) - CANONICAL_ORDER.indexOf(b.step.id));

  const chosenOptionalSteps = new Map();
  const deferred = [];
  let runningEstimate = mandatoryEstimate;
  for (const candidate of optional) {
    const cost = candidate.step.estimateSeconds ?? 0;
    if (effectiveBudget === 0 || runningEstimate + cost <= effectiveBudget) {
      chosenOptionalSteps.set(candidate.step.id, candidate.step);
      runningEstimate += cost;
    } else {
      deferred.push(candidate.step);
    }
  }

  const finalIds = new Set([...mandatoryIds, ...chosenOptionalSteps.keys()]);
  const plan = orderedByPlan(finalIds, CANONICAL_ORDER).map((id) => chosenOptionalSteps.get(id) ?? baseStep(id));
  return attachMeta(plan, { deferred, budgetSeconds: effectiveBudget });
}

export function selectVerificationPlan({ profile = "merge", changedFiles = [], budgetSeconds, runtimeCurrent = false } = {}) {
  if (!PROFILES.includes(profile)) throw new Error(`unknown verification profile: ${profile}`);
  const files = [...new Set(changedFiles.map((file) => file.replaceAll("\\", "/")))].sort();
  if (profile === "docs") return attachMeta([step("diff-check")]);
  if (profile === "release") {
    const releaseIds = [
      "diff-check",
      "pipeline-tests",
      "ui-unit",
      "ui-typecheck",
      "lint",
      "architecture",
      "core-boundary-tests",
      "core-runtime",
      "core-boundary",
      "desktop-build",
      "doctor-test",
      "desktop-refinement",
      "smoke",
      "ux",
      "visual",
      "provider",
      "resilience",
      "tool-liveness",
      "redesign",
      "desktop-test",
    ];
    return attachMeta(releaseIds.map((id) => (id === "desktop-test" ? desktopTestFullStep() : step(id))));
  }

  const classes = files.map(classify);
  const any = (key) => classes.some((entry) => entry[key]);
  // Runtime surfaces ignore pure test-file edits so test-only tweaks never force packaging or browser E2E.
  const runtimeFiles = files.filter((file) => !isTestOnlyFile(file));
  const runtimeClasses = runtimeFiles.map(classify);
  const runtimeAny = (key) => runtimeClasses.some((entry) => entry[key]);
  const workbenchAppsTestOnly = files.some((file) => file.startsWith("workbench/apps/") && isTestOnlyFile(file));
  const uiUnitNeeded = any("ui") || any("chat") || workbenchAppsTestOnly;

  const productChanged = files.some(
    (file) =>
      file.startsWith("workbench/") ||
      file.startsWith("scripts/") ||
      file.startsWith("references/"),
  );
  if (!productChanged) return attachMeta([step("diff-check")]);

  if (profile === "package" || profile === "desktop") {
    return selectPackagePlan({
      files: runtimeFiles,
      any,
      runtimeAny,
      budgetSeconds,
      runtimeCurrent: Boolean(runtimeCurrent),
      corePatchChanged: files.some((file) => file.startsWith("workbench/patches/") || file.endsWith("verify-core-boundary.sh")),
    });
  }

  // Shared static/core base for quick and merge (ui-typecheck deduped into build's tsc --noEmit when building).
  const selected = new Map();
  const push = (entry) => { if (!selected.has(entry.id)) selected.set(entry.id, entry); };
  push(step("diff-check"));
  if (uiUnitNeeded) push(step("ui-unit"));
  push(step("lint"), step("architecture"));
  if (any("core")) push(step("core-boundary-tests"));
  push(step("core-boundary"));

  if (profile === "quick") {
    if (any("pipeline")) push(pipelineTestsStep({ full: true }));
    if (any("core")) push(step("core-runtime"));
    if (classes.some((entry) => entry.doctor)) push(step("doctor-test"));
    if (runtimeAny("ui") || any("chat")) {
      push(step("build-ui")); // build-dcode-ui.sh runs tsc -p tsconfig.json --noEmit before vite build
      push(step("smoke"));
      push(uxStep(runtimeFiles));
    } else if (uiUnitNeeded) {
      push(step("ui-typecheck")); // no build step in quick -> run tsc explicitly
    }
    const order = [
      "diff-check", "ui-unit", "ui-typecheck", "lint", "architecture",
      "core-boundary-tests", "core-boundary", "pipeline-tests", "core-runtime",
      "build-ui", "doctor-test", "smoke", "ux",
    ];
    return attachMeta(order.filter((id) => selected.has(id)).map((id) => selected.get(id)));
  }

  // merge profile: risk-based, dir-only packaging when desktop affected.
  if (any("pipeline") || runtimeAny("desktop") || any("core")) push(pipelineTestsStep({ full: any("pipeline") }));
  if (any("doctor")) push(step("doctor-test"));
  const desktopAffected = runtimeAny("desktop");
  const uiRuntimeAffected = runtimeAny("ui") || any("chat");
  if (desktopAffected) {
    push(desktopBuildDirStep(runtimeCurrent ? 98 : 240)); // build also runs UI tsc --noEmit
  } else if (uiRuntimeAffected) {
    push(step("build-ui")); // build-dcode-ui.sh runs tsc --noEmit
  } else if (uiUnitNeeded) {
    push(step("ui-typecheck"));
  }
  if (any("core")) push(step("core-runtime"));

  if (uiRuntimeAffected) {
    push(step("smoke"));
    push(uxStep(runtimeFiles));
    if (runtimeAny("visual")) push(step("visual"));
    if (runtimeAny("provider")) push(step("provider"));
    if (runtimeAny("resilience")) push(step("resilience"));
    if (runtimeAny("tool")) push(step("tool-liveness"));
    if (runtimeAny("redesign")) push(step("redesign"));
  }
  if (desktopAffected) {
    if (files.includes("scripts/e2e-desktop-ui-refinement.mjs")) push(step("desktop-refinement"));
    push(desktopTestFastStep());
  }

  const mergeOrder = [
    "diff-check", "pipeline-tests", "ui-unit", "ui-typecheck", "lint", "architecture",
    "core-boundary-tests", "core-boundary", "core-runtime", "desktop-build", "build-ui", "doctor-test",
    "smoke", "ux", "visual", "provider", "resilience", "tool-liveness", "redesign",
    "desktop-refinement", "desktop-test",
  ];
  return attachMeta(mergeOrder.filter((id) => selected.has(id)).map((id) => selected.get(id)));
}

export function collectChangedFiles({ base = "main" } = {}) {
  const run = (args) =>
    execFileSync("git", args, { cwd: ROOT, encoding: "utf8" })
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  return [
    ...new Set([
      ...run(["diff", "--name-only", "--diff-filter=ACMRTUXB", `${base}...HEAD`]),
      ...run(["diff", "--name-only", "--diff-filter=ACMRTUXB"]),
      ...run(["ls-files", "--others", "--exclude-standard"]),
    ]),
  ].sort();
}

export function formatVerificationPlan(plan, { profile, changedFiles, budgetSeconds } = {}) {
  const budget = plan.budgetSeconds ?? budgetSeconds ?? 0;
  const deferred = plan.deferred ?? [];
  const lines = [`验证配置：${profile}`, `变更文件：${changedFiles.length}`];
  if (budget > 0) {
    lines.push(`日常打包预算：${budget}s（顺延项不会静默执行，也不会被标记为已通过）`);
  } else if (profile === "release") {
    lines.push("正式发布完整矩阵：不受日常打包预算限制");
  }
  lines.push("以下为计划；估算基于本机历史样本（含运行时缓存命中/未命中状态），不是承诺。", "");
  for (const [index, entry] of plan.entries()) {
    const env = entry.env ? ` [${Object.entries(entry.env).map(([key, value]) => `${key}=${value}`).join(" ")}]` : "";
    lines.push(`${index + 1}. ${entry.command}${env}`);
    lines.push(`   ${entry.reason}；估算 ~${entry.estimateSeconds}s`);
  }
  const total = plan.reduce((sum, entry) => sum + (entry.estimateSeconds ?? 0), 0);
  lines.push("", `计划命令数：${plan.length}；计划内估算总耗时：~${total}s`);
  if (deferred.length > 0) {
    lines.push("", `因 ${budget}s 预算顺延的受影响套件（共 ${deferred.length} 项，本次未执行、不算已通过）：`);
    for (const entry of deferred) {
      lines.push(`  - ${entry.id}（估算 ~${entry.estimateSeconds}s）：${entry.command}`);
    }
    lines.push("补跑方式：合并前跑 --profile merge、发布前跑 --profile release，或加 --budget-seconds 0 取消预算裁剪。");
  }
  return lines.join("\n");
}

function parseArgs(argv) {
  let profile = "merge";
  let base = "main";
  let json = false;
  let budgetSeconds;
  let files;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--profile") profile = argv[++index];
    else if (arg === "--base") base = argv[++index];
    else if (arg === "--files") files = String(argv[++index]).split(",").map((s) => s.trim()).filter(Boolean);
    else if (arg === "--budget-seconds") budgetSeconds = Number(argv[++index]);
    else if (arg === "--json") json = true;
    else if (arg === "--help" || arg === "-h") {
      console.log("usage: node scripts/verification-plan.mjs [--profile docs|quick|merge|package|desktop|release] [--base main] [--budget-seconds N] [--files a,b] [--json]");
      process.exitCode = 0;
      return null;
    } else throw new Error(`unknown argument: ${arg}`);
  }
  return { profile, base, json, budgetSeconds, files };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (!options) {
      // Help already printed.
    } else {
      const changedFiles = options.files ?? collectChangedFiles({ base: options.base });
      let runtimeCurrent = false;
      if (options.profile === "package" || options.profile === "desktop" || (options.profile === "merge" && changedFiles.some((f) => classify(f).desktop))) {
        const { isRuntimeBuildCurrent } = await import("./runtime-build-cache.mjs");
        try { runtimeCurrent = isRuntimeBuildCurrent(); } catch { runtimeCurrent = false; }
      }
      const plan = selectVerificationPlan({ profile: options.profile, changedFiles, budgetSeconds: options.budgetSeconds, runtimeCurrent });
      if (options.json) {
        console.log(JSON.stringify({
          profile: options.profile,
          base: options.base,
          changedFiles,
          budgetSeconds: plan.budgetSeconds ?? 0,
          deferred: plan.deferred ?? [],
          plan,
        }, null, 2));
      } else {
        console.log(formatVerificationPlan(plan, { profile: options.profile, changedFiles }));
      }
    }
  } catch (error) {
    console.error(`[verification-plan] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
