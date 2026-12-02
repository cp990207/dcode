import type { FileDiffDisplay } from "./diff";

export const DEMO_DIFF: FileDiffDisplay = {
  kind: "file_diff",
  filePath: "src/example.ts",
  additions: 3,
  deletions: 2,
  structuredPatch: [
    {
      lines: [
        "@@ -1,6 +1,7 @@",
        " import { value } from \"./value\";",
        "",
        "-const oldValue = 1;",
        "-console.log(oldValue);",
        "+const nextValue = 2;",
        "+const total = nextValue + 1;",
        "+console.log(total);",
        " export { value };",
      ],
    },
  ],
};
