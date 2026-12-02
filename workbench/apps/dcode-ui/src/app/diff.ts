export interface DiffLine {
  type: "add" | "del" | "context" | "hunk";
  text: string;
}

export interface FileDiffDisplay {
  kind?: "file_diff";
  filePath: string;
  additions: number;
  deletions: number;
  structuredPatch: Array<{ lines: string[] }>;
  truncated?: boolean;
}

export type SideBySideRow =
  | { type: "hunk"; text: string }
  | { type: "context"; text: string }
  | { type: "change"; left?: string; right?: string; change: "replace" | "del" | "add" };

export function parseDiffLines(display: FileDiffDisplay): DiffLine[] {
  const lines: DiffLine[] = [];
  for (const hunk of display.structuredPatch ?? []) {
    for (const line of hunk.lines ?? []) {
      if (line.startsWith("@@")) lines.push({ type: "hunk", text: line });
      else if (line.startsWith("+")) lines.push({ type: "add", text: line.slice(1) });
      else if (line.startsWith("-")) lines.push({ type: "del", text: line.slice(1) });
      else lines.push({ type: "context", text: line.startsWith(" ") ? line.slice(1) : line });
    }
  }
  return lines;
}

export function buildSideBySide(lines: DiffLine[]): SideBySideRow[] {
  const rows: SideBySideRow[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (line.type === "hunk") {
      rows.push({ type: "hunk", text: line.text });
      index += 1;
      continue;
    }
    if (line.type === "context") {
      rows.push({ type: "context", text: line.text });
      index += 1;
      continue;
    }

    const deletions: string[] = [];
    const additions: string[] = [];
    while (index < lines.length && (lines[index].type === "add" || lines[index].type === "del")) {
      if (lines[index].type === "del") deletions.push(lines[index].text);
      else additions.push(lines[index].text);
      index += 1;
    }

    const count = Math.max(deletions.length, additions.length);
    for (let offset = 0; offset < count; offset += 1) {
      const left = deletions[offset];
      const right = additions[offset];
      rows.push({
        type: "change",
        left,
        right,
        change:
          left !== undefined && right !== undefined
            ? "replace"
            : left !== undefined
              ? "del"
              : "add",
      });
    }
  }

  return rows;
}
