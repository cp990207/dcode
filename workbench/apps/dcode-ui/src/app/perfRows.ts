import type { Row } from "../zcode/rows";

function smallMarkdown(index: number): string {
  return [
    `## 第 ${index + 1} 轮结果`,
    "",
    `已完成 **检查**，共 3 项。`,
    "",
    "- 读取配置",
    "- 校验输出",
    "- 记录结果",
    "",
    "```ts",
    `const value${index} = ${index};`,
    "console.log(value);",
    "```",
  ].join("\n");
}

function largeMarkdown(index: number): string {
  const items = Array.from(
    { length: 260 },
    (_, item) => `- 检查项 ${item}：这是用于长会话性能验证的合成输出。`,
  );
  return [`# 长输出 ${index + 1}`, "", ...items, "", "```ts", "const done = true;", "```"].join("\n");
}

export function makePerfRows(turns: number): Row[] {
  const rows: Row[] = [];
  let rowId = 1;

  for (let turn = 0; turn < turns; turn += 1) {
    rows.push({
      rowId: rowId++,
      kind: "turnHeader",
      state: "completed",
      activeMs: 600 + (turn % 7) * 120,
    } as Row);
    rows.push({
      rowId: rowId++,
      kind: "userInput",
      text: `第 ${turn + 1} 轮：请检查当前实现并给出结论。`,
    } as Row);

    if (turn % 3 === 0) {
      rows.push({
        rowId: rowId++,
        kind: "toolCall",
        toolName: "Read",
        status: "success",
        input: { file_path: "README.md" },
        outputPreview: { text: JSON.stringify({ text: "# dcode\n\nworkspace" }) },
        durationMs: 42,
      } as Row);
    }

    rows.push({
      rowId: rowId++,
      kind: "assistantText",
      state: "completed",
      text: turn % 10 === 0 ? largeMarkdown(turn) : smallMarkdown(turn),
    } as Row);
  }

  return rows;
}
