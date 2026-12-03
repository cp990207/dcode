import { useEffect } from "react";
import { Icon } from "./Icon";

export interface ToastProps {
  message: string;
  tone?: "success" | "error";
  onClose: () => void;
}

export function Toast({ message, tone = "success", onClose }: ToastProps) {
  useEffect(() => {
    const timer = window.setTimeout(onClose, 2600);
    return () => window.clearTimeout(timer);
  }, [message, onClose]);

  return (
    <div className={tone === "error" ? "toast error" : "toast"} role="status">
      <Icon name={tone === "error" ? "alert" : "check"} size={14} />
      <span>{message}</span>
      <button type="button" aria-label="关闭提示" onClick={onClose}>
        <Icon name="close" size={12} />
      </button>
    </div>
  );
}
