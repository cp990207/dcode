import { WEB_MODE_DESCRIPTIONS, WEB_MODE_LABELS } from "./chatFormat";
import type { WebMode } from "./types";

function GlobeIcon() {
  return (
    <svg aria-hidden="true" focusable="false" width="15" height="15" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.4" />
      <path d="M2.5 8h11M8 2c2.2 2.4 2.2 9.6 0 12M8 2c-2.2 2.4-2.2 9.6 0 12" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

export function SearchControl({
  value,
  onChange,
  disabled = false,
}: {
  value: WebMode;
  onChange: (mode: WebMode) => void;
  disabled?: boolean;
}) {
  return (
    <label className="chat-search-control" title={WEB_MODE_DESCRIPTIONS[value]}>
      <GlobeIcon />
      <select
        aria-label="联网模式"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value as WebMode)}
      >
        {(["auto", "always", "off"] as const).map((mode) => (
          <option key={mode} value={mode}>
            {WEB_MODE_LABELS[mode]}
          </option>
        ))}
      </select>
    </label>
  );
}
