/**
 * 套餐模型目录：上游内置 Provider 配置还没收录、但厂商已经开放的模型。
 *
 * 为什么不直接改核心的 `config/provider/zcode-builtin.json`：
 *   1. 核心源码被 `scripts/verify-core-boundary.sh` 逐文件哈希锁定，改动会直接挂掉核心边界 Gate；
 *   2. 内置配置在运行时由上游 CDN 整份替换（`zcode-builtin-refresh.json`），
 *      打进包的补丁最多存活约一小时。
 *
 * 因此这里只维护「厂商官方声明、但内置配置尚未收录」的模型及其真实参数，
 * 由 UI 通过核心已有的 `addPersonalModel` 写进个人 Provider 配置：
 * 写入后模型在核心里是一等公民（模型下拉、连接测试、思考档位、上下文全部生效），
 * 并且能扛过上游刷新。上游日后把模型收进模板时，本目录对应条目会自动被过滤掉。
 *
 * 参数出处：MiniMax 官方「模型对比」与 Anthropic Messages API 参考（2026-12）。
 */

/** Anthropic Messages：关闭思考与按档位思考两种写法。 */
const ANTHROPIC_EFFORT_WITH_TOGGLE_MAP = `reasoningLevel == "disabled"
  ? {
      "thinking": {
        "type": "disabled"
      }
    }
  : {
      "thinking": {
        "type": "enabled"
      },
      "output_config": {
        "effort": reasoningLevel
      }
    }`;

/** Anthropic Messages：只支持 adaptive 思考，没有关闭档。 */
const ANTHROPIC_ADAPTIVE_MAP = `{
  "thinking": {
    "type": "adaptive"
  },
  "output_config": {
    "effort": reasoningLevel
  }
}`;

export interface PlanModelEntry {
  modelId: string;
  title: string;
  note: string;
  contextWindow: number;
  maxOutputTokens: number;
  reasoningLevels: readonly string[];
  reasoningMap: string;
}

const MINIMAX_DEEPSEEK_FLASH: PlanModelEntry = {
  modelId: "DeepSeek-Flash",
  title: "DeepSeek Flash",
  note: "M Plan 新增语言模型；文本+图片输入，默认开启思考",
  contextWindow: 1_000_000,
  maxOutputTokens: 393_216,
  reasoningLevels: ["disabled", "low", "medium", "high", "xhigh", "max"],
  reasoningMap: ANTHROPIC_EFFORT_WITH_TOGGLE_MAP,
};

const MINIMAX_M4_HIGHSPEED: PlanModelEntry = {
  modelId: "MiniMax-M4-Highspeed",
  title: "MiniMax M4 Highspeed",
  note: "M4 的高速档；文本+图片+视频输入，仅 adaptive 思考",
  contextWindow: 1_000_000,
  maxOutputTokens: 262_144,
  reasoningLevels: ["low", "medium", "high", "xhigh", "max"],
  reasoningMap: ANTHROPIC_ADAPTIVE_MAP,
};

/**
 * 按模板收录的额外模型。key 是核心的 templateId。
 * 目录本身不声明模型是否存在：添加后由核心的连接测试给出真实结论。
 */
export const PLAN_MODEL_CATALOG: Readonly<Record<string, readonly PlanModelEntry[]>> = {
  // M Plan 订阅：官方页面列出 M4、M3.1 Flash、DeepSeek V4.1 Flash。
  "minimax-m-plan-cn": [MINIMAX_DEEPSEEK_FLASH],
  // 按量 API：官方 model 枚举含 MiniMax-M4-Highspeed 与 DeepSeek-Flash。
  minimax: [MINIMAX_DEEPSEEK_FLASH, MINIMAX_M4_HIGHSPEED],
};

export function planModelCatalogFor(templateId: string | undefined): readonly PlanModelEntry[] {
  if (!templateId) return [];
  return PLAN_MODEL_CATALOG[templateId] ?? [];
}

/** 已存在的成员按大小写不敏感剔除，避免同一个模型出现两次。 */
export function missingPlanModels(
  templateId: string | undefined,
  existingModelIds: readonly string[] = [],
): readonly PlanModelEntry[] {
  const owned = new Set(existingModelIds.map((modelId) => modelId.trim().toLowerCase()));
  return planModelCatalogFor(templateId).filter(
    (entry) => !owned.has(entry.modelId.trim().toLowerCase()),
  );
}

/**
 * `addPersonalModel` 需要的稀疏模型配置：只写与厂商声明一致的叶子，
 * 其余（输入格式、工具调用等）沿用核心既有规则。
 */
export function planModelConfig(entry: PlanModelEntry): Record<string, any> {
  return {
    properties: { contextWindow: entry.contextWindow },
    optionSpecs: {
      reasoningLevel: { values: [...entry.reasoningLevels], map: entry.reasoningMap },
      maxOutputTokens: { max: entry.maxOutputTokens },
    },
  };
}

/** 一行摘要，用于目录条目展示。 */
export function planModelSummary(entry: PlanModelEntry): string {
  const levels = entry.reasoningLevels.filter(
    (level) => level !== "disabled" && level !== "none",
  );
  const parts = [`上下文 ${Math.round(entry.contextWindow / 100_000) / 10}M`];
  if (entry.maxOutputTokens) {
    parts.push(`输出 ${Math.round(entry.maxOutputTokens / 1024)}K`);
  }
  if (levels.length > 0) parts.push(`思考 ${levels.join(" · ")}`);
  return parts.join(" · ");
}
