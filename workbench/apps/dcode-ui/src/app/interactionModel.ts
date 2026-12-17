import type { InteractionAnswer } from "../zcode/interaction";

export type { InteractionAnswer } from "../zcode/interaction";

export interface PendingInteractionLike {
  interactionId: string;
  kind?: string;
  payload?: any;
}

export interface InteractionQuestion {
  key: string;
  header: string;
  question: string;
  options: Array<{ value: string; label: string; description?: string }>;
  multiSelect: boolean;
}

export interface InteractionDraft {
  selectedValues: string[];
  customAnswer: string;
}

export type InteractionDrafts = Record<string, InteractionDraft>;

/**
 * V4 的阻塞交互不只 permission：ExitPlanMode / AskUserQuestion 会走
 * userInput。这里按核心队列顺序选择首个 dcode 可渲染的交互，避免侧栏已经
 * 显示“等待回答”，主视图却仍然空白。
 */
export function firstBlockingInteraction(
  interactions: readonly PendingInteractionLike[] | undefined,
): PendingInteractionLike | undefined {
  return interactions?.find((interaction) => {
    const kind = interaction?.payload?.kind ?? interaction?.kind;
    return kind === "permission" || kind === "userInput";
  });
}

/** V4 把完全访问动作放在 fullAccessOption，不能只读取旧 options 数组。 */
export function permissionOptions(payload: any): any[] {
  const advertised = Array.isArray(payload?.options) ? [...payload.options] : [];
  const hasOption = (optionId: string) =>
    advertised.some((option) => option?.optionId === optionId);
  const fullAccess = payload?.fullAccessOption;
  if (fullAccess && !hasOption(fullAccess.optionId)) {
    advertised.push(fullAccess);
  } else if (!fullAccess && payload?.modeSwitch === "fullAccessOnly" && !hasOption("fullAccess")) {
    advertised.push({
      optionId: "fullAccess",
      label: "允许并切换到完全访问",
      kind: "custom",
    });
  }
  return advertised;
}

export function isPlanApproval(payload: any): boolean {
  const toolName = String(payload?.toolName ?? "").trim().toLowerCase();
  return payload?.schema?.interaction === "plan_approval" || toolName === "exitplanmode";
}

export function normalizeUserInputQuestions(payload: any): InteractionQuestion[] {
  if (Array.isArray(payload?.questions) && payload.questions.length > 0) {
    return payload.questions.map((raw: any, index: number) => {
      const question = String(raw?.question ?? payload?.prompt ?? "请提供回答");
      return {
        key: `${index}:${question}`,
        header: String(raw?.header ?? "需要回答"),
        question,
        options: Array.isArray(raw?.options)
          ? raw.options.map((option: any) => ({
              value: String(option?.value ?? option?.optionId ?? ""),
              label: String(option?.label ?? option?.value ?? ""),
              ...(option?.description ? { description: String(option.description) } : {}),
            }))
          : [],
        multiSelect: raw?.multiSelect === true,
      };
    });
  }

  const prompt = String(payload?.prompt ?? "请提供回答");
  const options = Array.isArray(payload?.options)
    ? payload.options.map((option: any) => ({
        value: String(option?.optionId ?? option?.value ?? ""),
        label: String(option?.label ?? option?.value ?? ""),
      }))
    : [];
  return [
    {
      key: `0:${prompt}`,
      header: String(payload?.toolName ?? "需要回答"),
      question: prompt,
      options,
      multiSelect: false,
    },
  ];
}

export function createInitialInteractionDrafts(
  questions: readonly InteractionQuestion[],
  answerDrafts?: Record<string, string[]>,
): InteractionDrafts {
  return Object.fromEntries(
    questions.map((question, index) => {
      const raw =
        answerDrafts?.[`answer_${index}`] ??
        answerDrafts?.[String(index)] ??
        [];
      const optionValues = new Set(question.options.map((option) => option.value));
      const selectedValues = raw.filter((value) => optionValues.has(value));
      const customAnswer = raw.filter((value) => !optionValues.has(value)).join(", ");
      return [question.key, { selectedValues, customAnswer }];
    }),
  );
}

export function buildElicitationContent(
  questions: readonly InteractionQuestion[],
  drafts: InteractionDrafts,
): Record<string, unknown> {
  const answersFor = (question: InteractionQuestion) => {
    const draft = drafts[question.key] ?? { selectedValues: [], customAnswer: "" };
    const customAnswer = draft.customAnswer.trim();
    return [...draft.selectedValues, ...(customAnswer ? [customAnswer] : [])];
  };

  const answers = Object.fromEntries(
    questions.flatMap((question) => {
      const values = answersFor(question);
      return values.length > 0 ? [[question.question, values.join(", ")]] : [];
    }),
  );
  const content: Record<string, unknown> = { answers };
  questions.forEach((question, index) => {
    const values = answersFor(question);
    if (values.length > 0) {
      content[`answer_${index}`] = question.multiSelect ? values : values[0];
    }
  });
  if (questions.length === 1) {
    const values = answersFor(questions[0]);
    if (values.length > 0) content.answer = questions[0].multiSelect ? values : values[0];
  }
  return content;
}
