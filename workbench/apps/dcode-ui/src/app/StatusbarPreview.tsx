import { useRef } from "react";
import { ContextMeterButton } from "./ContextPopover";
import { ComposerStatsDock } from "./ComposerStatsDock";
import { normalizeContextUsage } from "../zcode/context";
import type { Row } from "../zcode/rows";

/**
 * Deterministic status-bar composition for the visual baseline. Mirrors the
 * real footer (stats dock + spacer + context ring) without a live session.
 */
export function StatusbarPreview({ rows, usage }: { rows: Row[]; usage: Record<string, any> }) {
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  return (
    <footer className="statusbar" aria-label="会话统计">
      <ComposerStatsDock view={{ rows, usage }} />
      <span className="statusbar-spacer" />
      <ContextMeterButton
        info={normalizeContextUsage(usage)}
        open={false}
        onToggle={() => undefined}
        buttonRef={anchorRef}
      />
    </footer>
  );
}
