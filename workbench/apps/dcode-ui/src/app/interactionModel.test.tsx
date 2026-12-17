import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { UserInputPanel } from "./UserInputPanel";
import {
  buildElicitationContent,
  createInitialInteractionDrafts,
  firstBlockingInteraction,
  isPlanApproval,
  normalizeUserInputQuestions,
  permissionOptions,
} from "./interactionModel";

describe("blocking interaction model", () => {
  it("keeps V4 queue order and does not let unsupported interactions hide user input", () => {
    const userInput = { interactionId: "u1", kind: "userInput", payload: { kind: "userInput" } };
    const permission = { interactionId: "p1", kind: "permission", payload: { kind: "permission" } };
    expect(
      firstBlockingInteraction([
        { interactionId: "hook", kind: "workspaceHookReview" },
        userInput,
        permission,
      ]),
    ).toBe(userInput);
    expect(firstBlockingInteraction([permission, userInput])).toBe(permission);
    expect(firstBlockingInteraction(undefined)).toBeUndefined();
  });

  it("merges the additive full-access option without duplicating it", () => {
    const allow = { optionId: "allowOnce", label: "Allow", kind: "allowOnce" };
    const fullAccess = { optionId: "fullAccess", label: "Full access", kind: "custom" };
    expect(permissionOptions({ options: [allow], fullAccessOption: fullAccess })).toEqual([
      allow,
      fullAccess,
    ]);
    expect(permissionOptions({ options: [allow, fullAccess], fullAccessOption: fullAccess })).toEqual([
      allow,
      fullAccess,
    ]);
  });

  it("synthesizes the core full-access action for fullAccessOnly requests", () => {
    expect(permissionOptions({ options: [], modeSwitch: "fullAccessOnly" })).toEqual([
      { optionId: "fullAccess", label: "允许并切换到完全访问", kind: "custom" },
    ]);
  });

  it("normalizes plan approval and AskUserQuestion payloads", () => {
    const plan = {
      toolName: "ExitPlanMode",
      prompt: "Ready?",
      freeText: true,
      schema: { interaction: "plan_approval", toolName: "ExitPlanMode" },
      questions: [
        {
          header: "Plan",
          question: "Ready?",
          options: [{ value: "approve", label: "Approve" }],
        },
      ],
    };
    expect(isPlanApproval(plan)).toBe(true);
    expect(normalizeUserInputQuestions(plan)[0]?.options[0]).toMatchObject({
      value: "approve",
      label: "Approve",
    });

    const ask = {
      prompt: "Choose",
      questions: [
        {
          header: "Scope",
          question: "Choose",
          multiSelect: true,
          options: [
            { value: "a", label: "A" },
            { value: "b", label: "B" },
          ],
        },
      ],
    };
    expect(isPlanApproval(ask)).toBe(false);
    expect(normalizeUserInputQuestions(ask)[0]?.multiSelect).toBe(true);
  });

  it("builds compatible single and multi-select answer content", () => {
    const questions = normalizeUserInputQuestions({
      prompt: "Choose",
      questions: [
        {
          header: "Scope",
          question: "Choose",
          multiSelect: true,
          options: [
            { value: "a", label: "A" },
            { value: "b", label: "B" },
          ],
        },
      ],
    });
    const drafts = createInitialInteractionDrafts(questions, {
      answer_0: ["a", "b", "custom"],
    });
    expect(drafts[questions[0].key]).toEqual({
      selectedValues: ["a", "b"],
      customAnswer: "custom",
    });
    expect(buildElicitationContent(questions, drafts)).toEqual({
      answers: { Choose: "a, b, custom" },
      answer_0: ["a", "b", "custom"],
      answer: ["a", "b", "custom"],
    });
  });
});

describe("UserInputPanel", () => {
  it("renders an actionable plan approval instead of an empty waiting state", () => {
    const html = renderToStaticMarkup(
      <UserInputPanel
        interaction={{
          interactionId: "plan-1",
          payload: {
            kind: "userInput",
            toolName: "ExitPlanMode",
            prompt: "Ready to implement?",
            freeText: true,
            schema: { interaction: "plan_approval", toolName: "ExitPlanMode" },
            questions: [
              {
                header: "Plan",
                question: "Ready to implement?",
                options: [{ value: "approve", label: "Approve" }],
              },
            ],
          },
        }}
        onResolve={async () => undefined}
      />,
    );
    expect(html).toContain("计划审批");
    expect(html).toContain("批准并退出计划模式");
    expect(html).toContain("提交反馈");
    expect(html).toContain("拒绝");
    expect(html).toContain('data-testid="user-input-text"');
  });

  it("renders simple user-input options and free text", () => {
    const html = renderToStaticMarkup(
      <UserInputPanel
        interaction={{
          interactionId: "input-1",
          payload: {
            kind: "userInput",
            prompt: "Pick one",
            freeText: true,
            options: [{ optionId: "allowOnce", label: "Allow once" }],
          },
        }}
        onResolve={async () => undefined}
      />,
    );
    expect(html).toContain("Allow once");
    expect(html).toContain("提交回答");
    expect(html).toContain("跳过");
  });
});
