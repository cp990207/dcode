const BRANDS: Record<string, string> = {
  deepseek: "DeepSeek",
  claude: "Claude",
  gemini: "Gemini",
  qwen: "Qwen",
  qwen2: "Qwen2",
  qwen3: "Qwen3",
  kimi: "Kimi",
  moonshot: "Moonshot",
  glm: "GLM",
  gpt: "GPT",
  llama: "Llama",
  mistral: "Mistral",
  minimax: "MiniMax",
  zai: "Z.AI",
  zhipu: "Zhipu",
  yi: "Yi",
  doubao: "Doubao",
  ernie: "ERNIE",
  grok: "Grok",
  o1: "O1",
  o3: "O3",
  o4: "O4",
  r1: "R1",
};

const THOUGHT_LABELS: Record<string, string> = {
  max: "Max",
  xhigh: "极高",
  high: "High",
  medium: "Medium",
  low: "Low",
  minimal: "Minimal",
  nothink: "不思考",
  none: "不思考",
  disabled: "关闭",
  enabled: "开启",
  default: "默认",
  auto: "自动",
};

function capitalize(value: string): string {
  if (!value) return value;
  return value[0].toUpperCase() + value.slice(1);
}

/**
 * Turn a provider model id into a readable label without inventing a catalog:
 * `deepseek-v4-pro` → `DeepSeek V4 Pro`, `glm-5` → `GLM 5`. Unknown ids keep
 * their words and casing, so a new model never renders as a blank seat.
 */
export function formatModelLabel(modelId: string): string {
  const raw = String(modelId ?? "").trim();
  if (!raw) return "未选择模型";
  const words = raw.split(/[\s_-]+/).filter(Boolean);
  return words
    .map((word) => {
      const lower = word.toLowerCase();
      if (BRANDS[lower]) return BRANDS[lower];
      if (/^v\d+(\.\d+)*$/i.test(word)) return `V${word.slice(1)}`;
      if (/^(gpt|glm|o\d|r\d)$/i.test(word)) return word.toUpperCase();
      if (/^\d+(\.\d+)*$/.test(word)) return word;
      return capitalize(word);
    })
    .join(" ");
}

/** Display label for a ZCode `thought` level. */
export function formatThoughtLevel(level: string): string {
  const raw = String(level ?? "").trim();
  if (!raw) return "";
  return THOUGHT_LABELS[raw.toLowerCase()] ?? capitalize(raw);
}
