import { useState } from "react";
import { copyText } from "../lib/clipboard";

export function CopyButton({
  text,
  className,
  disabled,
  title = "复制到剪贴板",
}: {
  text: string;
  className?: string;
  disabled?: boolean;
  title?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  const copy = async () => {
    const copied = await copyText(text);
    setState(copied ? "copied" : "failed");
    window.setTimeout(() => setState("idle"), 1500);
  };

  return (
    <button
      type="button"
      className={className}
      disabled={disabled || !text}
      title={title}
      aria-label={title}
      onClick={() => void copy()}
    >
      {state === "copied" ? "已复制" : state === "failed" ? "复制失败" : "复制"}
    </button>
  );
}
