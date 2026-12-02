export type ApprovalAction = "allowOnce" | "allowAlways" | "deny";

export interface ApprovalRisk {
  level: "low" | "medium" | "high";
  reason: string;
}

export function approvalRisk(payload: any): ApprovalRisk {
  const tool = String(payload?.toolName ?? "").toLowerCase();
  const display = payload?.display;

  if (display?.kind === "file_diff") {
    const additions = Number(display.additions ?? 0);
    const deletions = Number(display.deletions ?? 0);
    const changes = additions + deletions;
    if (changes > 200) {
      return {
        level: "high",
        reason: `将修改 ${display.filePath ?? "文件"}，共 ${changes} 行变更。`,
      };
    }
    return {
      level: "medium",
      reason: `将修改 ${display.filePath ?? "文件"}（+${additions} −${deletions}）。`,
    };
  }

  if (/bash|shell|terminal|exec|command/.test(tool)) {
    return { level: "high", reason: "将执行本地命令，可能产生不可逆影响。" };
  }
  if (/write|edit|delete|remove|move|rename/.test(tool)) {
    return { level: "medium", reason: "将写入或修改工作区文件。" };
  }
  if (/read|grep|glob|search|list/.test(tool)) {
    return { level: "low", reason: "只读操作，不会修改文件。" };
  }
  return { level: "medium", reason: "请确认该操作的影响范围。" };
}

export function approvalShortcut(input: {
  key: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
  typing?: boolean;
}): ApprovalAction | undefined {
  if (input.typing || input.repeat || input.ctrlKey || input.metaKey || input.altKey) {
    return undefined;
  }
  const key = input.key.toLowerCase();
  if (key === "a") return input.shiftKey ? "allowAlways" : "allowOnce";
  if (key === "d") return "deny";
  return undefined;
}
