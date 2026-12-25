#!/usr/bin/env node
/**
 * Build a risk-based verification plan without running any command.
 *
 * The planner deliberately keeps independent Server lifecycles for Provider,
 * resilience, visual and real-Bash suites. It removes duplicate UI builds by
 * using build-desktop.sh as the single UI build entry whenever packaging is
 * already required.
 */
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WC = join(ROOT, "workbench", ".work", "zcode");
export const PROFILES = ["docs", "quick", "merge", "desktop", "release"];

const STEP_DEFINITIONS = {
  "diff-check": {
    command: "git diff --check",
    cwd: ROOT,
    reason: " Whitespace 与冲突标记",
    estimateSeconds: 1,
  },
  "ui-unit": {
    command: "pnpm --filter @dcode/ui test",
    cwd: WC,
    reason: "UI 全量单测（成本低）",
    estimateSeconds: 10,
  },
  "ui-typecheck": {
    command: "pnpm --filter @dcode/ui exec tsc -p tsconfig.json --noEmit",
    cwd: WC,
    reason: "UI 类型检查",
    estimateSeconds: 20,
  },
  lint: {
    command: "pnpm lint",
    cwd: WC,
    reason: "Lint 与仓库级静态规则",
    estimateSeconds: 5,
  },
  architecture: {
    command: "pnpm architecture:check --changed",
    cwd: WC,
    reason: "架构边界",
    estimateSeconds: 5,
  },
  "core-boundary-tests": {
    command: "bash scripts/test-core-boundary.sh",
    cwd: ROOT,
    reason: "核心边界反证自测",
    estimateSeconds: 5,
  },
  "core-boundary": {
    command: "bash scripts/verify-core-boundary.sh",
    cwd: ROOT,
    reason: "核心源码与补丁哈希",
    estimateSeconds: 5,
  },
  "core-runtime": {
    command: "bash scripts/test-safe-tool-concurrency.sh",
    cwd: ROOT,
    reason: "安全工具并发、Bash 权限与 Hook 生命周期聚焦回归",
    estimateSeconds: 20,
  },
  "pipeline-tests": {
    command: "node --test scripts/test-portable-test-cache.test.mjs scripts/test-runtime-build-cache.test.mjs scripts/test-ux-scenarios.test.mjs scripts/test-verification-plan.test.mjs scripts/verify.test.mjs scripts/test-desktop-build-contract.test.mjs",
    cwd: ROOT,
    reason: "验证/构建缓存与桌面契约单测",
    estimateSeconds: 30,
  },
  "build-ui": {
    command: "bash scripts/build-dcode-ui.sh",
    cwd: ROOT,
    reason: "生成 E2E 所需 UI dist",
    estimateSeconds: 20,
  },
  smoke: {
    command: "bash scripts/e2e-smoke.sh",
    cwd: ROOT,
    reason: "核心会话/工具/审批闭环",
    estimateSeconds: 25,
  },
  ux: {
    command: "bash scripts/e2e-ux.sh",
    cwd: ROOT,
    reason: "布局、输入、模式、工作区与响应式",
    estimateSeconds: 50,
  },
  visual: {
    command: "bash scripts/e2e-visual.sh",
    cwd: ROOT,
    reason: "确定性视觉基线（当前 108 张，含聊天首页/线程/来源）",
    estimateSeconds: 60,
  },
  provider: {
    command: "bash scripts/e2e-provider.sh",
    cwd: ROOT,
    reason: "Provider 配置、Key、连接与编辑",
    estimateSeconds: 50,
  },
  resilience: {
    command: "bash scripts/e2e-resilience.sh",
    cwd: ROOT,
    reason: "杀进程、重连与会话恢复",
    estimateSeconds: 45,
  },
  "tool-liveness": {
    command: "bash scripts/e2e-tool-liveness.sh",
    cwd: ROOT,
    reason: "真实 Bash 长任务与后台取消",
    estimateSeconds: 35,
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
    reason: "一次桌面构建（同时生成 UI dist）",
    estimateSeconds: 360,
  },
  "desktop-refinement": {
    command: "node scripts/e2e-desktop-ui-refinement.mjs",
    cwd: ROOT,
    reason: "真实 Electron 三档 DPI 与紧凑密度几何",
    estimateSeconds: 45,
  },
  "desktop-test": {
    command: "bash scripts/test-desktop.sh",
    cwd: ROOT,
    reason: "桌面七项完整回归",
    estimateSeconds: 150,
  },
};

function step(id, overrides = {}) {
  const definition = STEP_DEFINITIONS[id];
  return { id, ...definition, ...overrides };
}

function matches(file, pattern) {
  return pattern.test(file);
}

function classify(file) {
  const ui =
    file.startsWith("workbench/apps/dcode-ui/") ||
    /^scripts\/e2e-ux\//.test(file) ||
    /^scripts\/(?:build-dcode-ui\.sh|e2e-(?:smoke|ux|visual)\.(?:mjs|sh)|e2e-ui-(?:refinement\.sh|redesign\.mjs))$/.test(file);
  const desktop =
    file.startsWith("workbench/apps/dcode-desktop/") ||
    file === "scripts/e2e-desktop-chat.mjs" ||
    file === "scripts/e2e-desktop-ui-refinement.mjs" ||
    file === "scripts/lib/portable-test-cache.mjs" ||
    /^scripts\/(?:build-desktop|stage-desktop-resources|test-desktop(?:-[^/]+)?|publish-desktop-artifacts|runtime-build-cache)\.(?:mjs|sh)$/.test(file);
  const core =
    file.startsWith("workbench/patches/") ||
    file === "references/LOCK.md" ||
    file === "scripts/test-safe-tool-concurrency.sh" ||
    file.endsWith("apply-core-patches.sh") ||
    file.endsWith("verify-core-boundary.sh") ||
    file.endsWith("test-core-boundary.sh");
  const pipeline =
    /^scripts\/(?:lib\/(?:portable-test-cache|verification-(?:cache|command|input|runner))|runtime-build-cache|verification-plan|verify(?:\.test)?|test-(?:portable-test-cache|runtime-build-cache|ux-scenarios|verification-plan|desktop-build-contract)(?:\.test)?)\.mjs$/.test(file);
  const chat =
    file.startsWith("workbench/apps/dcode-ui/src/chat/") ||
    file.startsWith("workbench/apps/dcode-desktop/src/chat/") ||
    file === "scripts/e2e-ux/chat.mjs" ||
    file === "scripts/e2e-ux/chat-fixture.mjs" ||
    file === "scripts/e2e-desktop-chat.mjs";
  return {
    ui,
    desktop,
    core,
    pipeline,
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
  { name: "chat", pattern: /(?:Chat|chat|SearchControl|SourceDrawer)/i },
];
const UX_SCENARIO_ORDER = UX_SCENARIO_RULES.map((rule) => rule.name);

function uxStep(files) {
  // Chat fixture changes affect only the chat scenario and chat visual targets.
  if (files.every((file) => file === "scripts/e2e-ux/chat-fixture.mjs")) {
    return step("ux", {
      command: "bash scripts/e2e-ux.sh --scenario chat",
      reason: "UX 场景：chat",
      estimateSeconds: 10,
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
    estimateSeconds: Math.max(10, Math.round((50 * scenarios.length) / UX_SCENARIO_ORDER.length)),
  });
}

export function selectVerificationPlan({ profile = "merge", changedFiles = [] } = {}) {
  if (!PROFILES.includes(profile)) throw new Error(`unknown verification profile: ${profile}`);
  const files = [...new Set(changedFiles.map((file) => file.replaceAll("\\", "/")))].sort();
  if (profile === "docs") return [step("diff-check")];
  if (profile === "desktop") return [step("diff-check"), step("desktop-build"), step("desktop-test")];
  if (profile === "release") {
    return [
      step("diff-check"),
      step("pipeline-tests"),
      step("ui-unit"),
      step("ui-typecheck"),
      step("lint"),
      step("architecture"),
      step("core-boundary-tests"),
      step("core-runtime"),
      step("core-boundary"),
      step("desktop-build"),
      step("desktop-refinement"),
      step("smoke"),
      step("ux"),
      step("visual"),
      step("provider"),
      step("resilience"),
      step("tool-liveness"),
      step("redesign"),
      step("desktop-test"),
    ];
  }

  const classes = files.map(classify);
  const any = (key) => classes.some((entry) => entry[key]);
  const productChanged = files.some((file) => file.startsWith("workbench/") || file.startsWith("scripts/") || file.startsWith("references/"));
  if (!productChanged) return [step("diff-check")];

  const selected = [step("diff-check")];
  if (any("ui") || any("chat")) selected.push(step("ui-unit"), step("ui-typecheck"));
  selected.push(step("lint"), step("architecture"));
  if (any("core")) selected.push(step("core-boundary-tests"));
  selected.push(step("core-boundary"));
  if (any("core")) selected.push(step("core-runtime"));
  if (any("pipeline")) selected.push(step("pipeline-tests"));

  if (any("desktop")) {
    selected.push(
      step("desktop-build", {
        env: { DCODE_SKIP_PUBLISH: "1" },
        reason: "一次桌面构建（运行时缓存命中时约 55s）",
        estimateSeconds: 60,
      }),
    );
  }
  else if (any("ui") || any("chat")) selected.push(step("build-ui"));

  if (any("ui") || any("chat")) {
    selected.push(step("smoke"), uxStep(files));
    if (profile === "quick") return selected;
    if (any("visual")) selected.push(step("visual"));
    if (any("provider")) selected.push(step("provider"));
    if (any("resilience")) selected.push(step("resilience"));
    if (any("tool")) selected.push(step("tool-liveness"));
    if (any("redesign")) selected.push(step("redesign"));
  }
  if (any("desktop")) {
    if (files.includes("scripts/e2e-desktop-ui-refinement.mjs")) {
      selected.push(step("desktop-refinement"));
    }
    selected.push(
      step("desktop-test", {
        command: "bash scripts/test-desktop.sh --fast",
        reason: "桌面快速回归（win-unpacked；发布前再跑 full）",
        estimateSeconds: 90,
      }),
    );
  }
  return selected;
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

export function formatVerificationPlan(plan, { profile, changedFiles }) {
  const lines = [
    `验证配置：${profile}`,
    `变更文件：${changedFiles.length}`,
    "以下为计划，不执行命令；估算来自本机历史样本，不是承诺。",
    "",
  ];
  for (const [index, entry] of plan.entries()) {
    const env = entry.env ? ` [${Object.entries(entry.env).map(([key, value]) => `${key}=${value}`).join(" ")}]` : "";
    lines.push(`${index + 1}. ${entry.command}${env}`);
    lines.push(`   ${entry.reason}；历史估算 ~${entry.estimateSeconds}s`);
  }
  const total = plan.reduce((sum, entry) => sum + entry.estimateSeconds, 0);
  lines.push("", `计划命令数：${plan.length}；历史估算总耗时：~${total}s`);
  return lines.join("\n");
}

function parseArgs(argv) {
  let profile = "merge";
  let base = "main";
  let json = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--profile") profile = argv[++index];
    else if (arg === "--base") base = argv[++index];
    else if (arg === "--json") json = true;
    else if (arg === "--help" || arg === "-h") {
      console.log("usage: node scripts/verification-plan.mjs [--profile docs|quick|merge|desktop|release] [--base main] [--json]");
      process.exitCode = 0;
      return null;
    } else throw new Error(`unknown argument: ${arg}`);
  }
  return { profile, base, json };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (!options) {
      // Help already printed.
    } else {
      const changedFiles = collectChangedFiles({ base: options.base });
      const plan = selectVerificationPlan({ profile: options.profile, changedFiles });
      if (options.json) console.log(JSON.stringify({ profile: options.profile, base: options.base, changedFiles, plan }, null, 2));
      else console.log(formatVerificationPlan(plan, { ...options, changedFiles }));
    }
  } catch (error) {
    console.error(`[verification-plan] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
