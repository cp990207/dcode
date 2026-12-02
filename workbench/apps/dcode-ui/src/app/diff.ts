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
