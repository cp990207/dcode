import { useEffect, useState } from "react";
import { Icon } from "./Icon";

/**
 * Password field with a show/hide action. The draft never leaves the browser
 * through this component; the parent decides when to persist it.
 */
export function SecretInput({
  value,
  onChange,
  placeholder,
  disabled,
  invalid,
  autoFocus,
  inputRef,
  ariaLabel = "API Key",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  ariaLabel?: string;
}) {
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    // 切换模板会清空草稿；隐藏状态必须一起复位，避免下一把 Key 直接明文显示。
    if (!value) setRevealed(false);
  }, [value]);
  return (
    <div className="secret-input">
      <input
        ref={inputRef}
        type={revealed && value ? "text" : "password"}
        autoComplete="new-password"
        value={value}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        autoFocus={autoFocus}
        onChange={(event) => onChange(event.target.value)}
      />
      {value ? (
        <button
          type="button"
          className="secret-toggle"
          aria-label={revealed ? "隐藏密钥" : "显示密钥"}
          aria-pressed={revealed}
          disabled={disabled}
          onClick={() => setRevealed((current) => !current)}
        >
          <Icon name={revealed ? "eye-off" : "eye"} size={14} />
        </button>
      ) : null}
    </div>
  );
}
