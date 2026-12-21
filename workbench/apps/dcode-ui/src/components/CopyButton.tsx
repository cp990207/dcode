import { useEffect, useRef, useState } from "react";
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
  const timerRef = useRef<number | undefined>(undefined);
  const requestRef = useRef(0);

  useEffect(() => {
    setState("idle");
    return () => {
      requestRef.current += 1;
      window.clearTimeout(timerRef.current);
    };
  }, [text]);

  const copy = async () => {
    window.clearTimeout(timerRef.current);
    setState("idle");
    const request = ++requestRef.current;
    const copied = await copyText(text);
    if (request !== requestRef.current) return;
    setState(copied ? "copied" : "failed");
    timerRef.current = window.setTimeout(() => setState("idle"), 1500);
  };

  return (
    <button
      type="button"
      className={className ? `copy-button ${className}` : "copy-button"}
      data-copy-state={state}
      aria-live="polite"
      aria-atomic="true"
      disabled={disabled || !text}
      aria-label={
        state === "copied" ? `${title}，已复制` : state === "failed" ? `${title}，复制失败` : title
      }
      onClick={() => void copy()}
    >
      {state === "copied" ? "已复制" : state === "failed" ? "复制失败" : "复制"}
    </button>
  );
}
