import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildElicitationContent,
  createInitialInteractionDrafts,
  isPlanApproval,
  normalizeUserInputQuestions,
  type InteractionAnswer,
  type InteractionDrafts,
} from "./interactionModel";

export interface UserInputPanelProps {
  interaction: any;
  onResolve: (interactionId: string, answer: InteractionAnswer) => Promise<void>;
}

/**
 * V4 userInput 的 dcode 渲染面。完全访问只会跳过普通权限询问，不会跳过
 * ExitPlanMode / AskUserQuestion 这类必须由用户做决定的交互；旧主视图只渲染
 * permission，导致这类请求永久等待且没有任何可点击入口。
 */
export function UserInputPanel({ interaction, onResolve }: UserInputPanelProps) {
  const payload = interaction.payload ?? {};
  const questions = useMemo(() => normalizeUserInputQuestions(payload), [payload]);
  const planApproval = isPlanApproval(payload);
  const simpleOptions = !(Array.isArray(payload.questions) && payload.questions.length > 0);
  const [questionIndex, setQuestionIndex] = useState(() => {
    const requested = Number(payload.currentQuestionIndex);
    return Number.isInteger(requested)
      ? Math.max(0, Math.min(requested, questions.length - 1))
      : 0;
  });
  const [drafts, setDrafts] = useState<InteractionDrafts>(() =>
    createInitialInteractionDrafts(questions, payload.answerDrafts),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const firstOptionRef = useRef<HTMLButtonElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const current = questions[questionIndex] ?? questions[0];
  const draft = current
    ? drafts[current.key] ?? { selectedValues: [], customAnswer: "" }
    : { selectedValues: [], customAnswer: "" };

  const submit = async (answer: InteractionAnswer) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await onResolve(interaction.interactionId, answer);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const target = current?.options.length ? firstOptionRef.current : textRef.current;
    target?.focus({ preventScroll: true });
  }, [interaction.interactionId, questionIndex, current?.options.length]);

  const updateDraft = (next: InteractionDrafts[string]) => {
    if (!current) return;
    setDrafts((previous) => ({ ...previous, [current.key]: next }));
  };

  const submitQuestions = (nextDrafts: InteractionDrafts) => {
    void submit({
      action: "accept",
      content: buildElicitationContent(questions, nextDrafts),
    });
  };

  const advance = (nextDrafts: InteractionDrafts) => {
    if (questionIndex >= questions.length - 1) {
      submitQuestions(nextDrafts);
      return;
    }
    setQuestionIndex((index) => index + 1);
  };

  const chooseOption = (value: string) => {
    if (!current || busy) return;
    if (simpleOptions) {
      void submit({ optionId: value });
      return;
    }
    if (planApproval) {
      void submit({ action: "accept", content: { answer: value } });
      return;
    }
    const selectedValues = current.multiSelect
      ? draft.selectedValues.includes(value)
        ? draft.selectedValues.filter((entry) => entry !== value)
        : [...draft.selectedValues, value]
      : [value];
    const nextDrafts = {
      ...drafts,
      [current.key]: { selectedValues, customAnswer: current.multiSelect ? draft.customAnswer : "" },
    };
    setDrafts(nextDrafts);
    if (!current.multiSelect) advance(nextDrafts);
  };

  const submitFeedback = () => {
    const feedback = draft.customAnswer.trim();
    if (!feedback || busy) return;
    if (planApproval) {
      void submit({ action: "accept", content: { answer: feedback } });
    } else {
      submitQuestions(drafts);
    }
  };

  const handleTextKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      void submit({ action: "decline" });
      return;
    }
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    if (simpleOptions) void submit({ freeText: draft.customAnswer.trim() });
    else if (planApproval) submitFeedback();
    else advance(drafts);
  };

  if (!current) {
    return (
      <section className="approval interaction-panel" data-interaction-kind="userInput" aria-label="需要回答">
        <div className="approval-summary">没有可回答的问题。</div>
        <div className="interaction-actions">
          <button type="button" className="button" onClick={() => void submit({ action: "decline" })}>
            关闭
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      className={`approval interaction-panel${planApproval ? " plan-approval" : ""}`}
      data-interaction-kind="userInput"
      data-testid="user-input-panel"
      aria-label={planApproval ? "计划审批" : "需要回答"}
    >
      <div className="approval-head">
        <span className="approval-badge">{planApproval ? "计划审批" : "需要回答"}</span>
        <span className="approval-tool">{payload.toolName ?? "user input"}</span>
        {questions.length > 1 ? (
          <span className="interaction-progress">
            {questionIndex + 1}/{questions.length}
          </span>
        ) : null}
      </div>
      <div className="interaction-question-head">{current.header}</div>
      <div className="approval-summary interaction-question">{current.question}</div>
      {current.options.length > 0 ? (
        <div className="interaction-options" role="group" aria-label={current.question}>
          {current.options.map((option, index) => {
            const selected = draft.selectedValues.includes(option.value);
            return (
              <button
                key={option.value}
                ref={index === 0 ? firstOptionRef : undefined}
                type="button"
                className={`approval-option interaction-option${selected ? " selected" : ""}`}
                data-testid={`user-input-option-${option.value}`}
                aria-pressed={current.multiSelect ? selected : undefined}
                disabled={busy}
                onClick={() => chooseOption(option.value)}
              >
                <span>{planApproval ? "批准并退出计划模式" : option.label}</span>
                {option.description && !planApproval ? (
                  <small>{option.description}</small>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
      {payload.freeText ? (
        <label className="interaction-feedback">
          <span>
            {planApproval
              ? "计划反馈（提交后拒绝本次批准并继续调整）"
              : simpleOptions
                ? "回答"
                : "其他回答"}
          </span>
          <textarea
            ref={textRef}
            data-testid="user-input-text"
            value={draft.customAnswer}
            disabled={busy}
            onChange={(event) =>
              updateDraft({
                selectedValues: current.multiSelect ? draft.selectedValues : [],
                customAnswer: event.target.value,
              })
            }
            onKeyDown={handleTextKeyDown}
            rows={planApproval ? 3 : 2}
          />
        </label>
      ) : null}
      <div className="interaction-actions">
        {questionIndex > 0 ? (
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => setQuestionIndex((index) => Math.max(0, index - 1))}
          >
            上一题
          </button>
        ) : null}
        {planApproval ? (
          <>
            <button
              type="button"
              className="button"
              data-testid="plan-feedback-submit"
              disabled={busy || !draft.customAnswer.trim()}
              onClick={submitFeedback}
            >
              提交反馈
            </button>
            <button
              type="button"
              className="button danger"
              disabled={busy}
              onClick={() => void submit({ action: "decline" })}
            >
              拒绝
            </button>
          </>
        ) : simpleOptions ? (
          payload.freeText ? (
            <button
              type="button"
              className="button primary"
              data-testid="user-input-submit"
              disabled={busy || !draft.customAnswer.trim()}
              onClick={() => void submit({ freeText: draft.customAnswer.trim() })}
            >
              提交回答
            </button>
          ) : null
        ) : (
          <button
            type="button"
            className="button primary"
            data-testid="user-input-submit"
            disabled={busy}
            onClick={() => advance(drafts)}
          >
            {questionIndex >= questions.length - 1 ? "提交回答" : "继续"}
          </button>
        )}
        {!planApproval && (!simpleOptions || payload.freeText) ? (
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => void submit({ action: "decline" })}
          >
            跳过
          </button>
        ) : null}
      </div>
      {error ? <div className="interaction-error" role="alert">{error}</div> : null}
    </section>
  );
}
