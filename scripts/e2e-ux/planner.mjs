export const UX_SCENARIOS = Object.freeze([
  Object.freeze({
    name: "redesign",
    description: "改版首页、三模式草稿、命令中心与首页响应式几何",
  }),
  Object.freeze({
    name: "workspace",
    description: "会话/思考/工具历史、归档恢复与多工作区切换",
  }),
  Object.freeze({
    name: "composer-model",
    description: "输入区表面、斜杠命令、IME 与模型两级菜单",
  }),
  Object.freeze({
    name: "panels-statusbar",
    description: "设置、上下文/子智能体、模式审批、计划与状态栏",
  }),
  Object.freeze({
    name: "responsive-perf",
    description: "窄屏抽屉、状态栏几何、长会话与工具运行态",
  }),
  Object.freeze({
    name: "refinement",
    description: "UI 精细化计算样式、交互状态、侧栏拖动与五尺寸三 DPR 矩阵",
  }),
  Object.freeze({
    name: "chat",
    description: "无项目对话、独立搜索 Key、草稿、停止、三轮检索、引用来源与窄屏布局",
  }),
]);

export const UX_SCENARIO_PHASES = Object.freeze({
  redesign: Object.freeze(["redesign"]),
  workspace: Object.freeze(["workspace-session", "workspace-management"]),
  "composer-model": Object.freeze(["composer-model"]),
  "panels-statusbar": Object.freeze(["panels-statusbar"]),
  "responsive-perf": Object.freeze(["responsive-perf"]),
  refinement: Object.freeze(["refinement"]),
  chat: Object.freeze(["chat"]),
});

// This is the original e2e-ux.mjs order. Workspace intentionally has two
// phases because composer-model historically ran between its session and
// management checks.
export const FULL_UX_FLOW = Object.freeze([
  "redesign",
  "workspace-session",
  "composer-model",
  "workspace-management",
  "panels-statusbar",
  "responsive-perf",
  "refinement",
  "chat",
]);

export function parseUxScenarioArgs(args) {
  let listScenarios = false;
  const scenarioValues = [];
  const addScenarioValue = (value) => {
    if (value.split(",").some((name) => !name.trim())) throw new Error("--scenario 包含空场景");
    scenarioValues.push(value);
  };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--list-scenarios") {
      listScenarios = true;
      continue;
    }
    if (argument === "--scenario") {
      const value = args[index + 1];
      if (!value || value.startsWith("--")) throw new Error("--scenario 缺少值");
      addScenarioValue(value);
      index += 1;
      continue;
    }
    if (argument.startsWith("--scenario=")) {
      const value = argument.slice("--scenario=".length);
      if (!value) throw new Error("--scenario 缺少值");
      addScenarioValue(value);
      continue;
    }
    throw new Error(`未知参数：${argument}`);
  }
  return { listScenarios, scenarioValues };
}

export function selectUxScenarioFlow(values = []) {
  const names = values.flatMap((value) => value.split(",")).map((name) => name.trim());
  if (names.some((name) => !name)) throw new Error("--scenario 包含空场景");
  const known = new Set(UX_SCENARIOS.map((scenario) => scenario.name));
  for (const name of names) {
    if (name !== "all" && !known.has(name)) throw new Error(`未知 UX 场景：${name}`);
  }
  if (names.length === 0 || names.includes("all")) return [...FULL_UX_FLOW];

  const selectedPhases = new Set(names.flatMap((name) => UX_SCENARIO_PHASES[name]));
  return FULL_UX_FLOW.filter((phase) => selectedPhases.has(phase));
}

export function formatUxScenarioList() {
  return UX_SCENARIOS.map(
    (scenario) => `${scenario.name} — ${scenario.description} [${UX_SCENARIO_PHASES[scenario.name].join(", ")}]`,
  ).join("\n");
}
