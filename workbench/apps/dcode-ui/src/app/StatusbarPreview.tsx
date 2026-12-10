import { useRef } from "react";
import { ContextMeterButton } from "./ContextPopover";
import { ComposerStatsDock } from "./ComposerStatsDock";
import { normalizeContextUsage } from "../zcode/context";
import type { SessionView } from "../zcode/rows";

type PreviewView = Pick<SessionView, "rows" | "usage"> &
  Partial<
    Pick<
      SessionView,
      "rowsWindow" | "config" | "control" | "pendingInteractions" | "subagents"
    >
  >;

/**
 * Deterministic status-bar composition for the visual baseline. Mirrors the
 * real footer (stats dock + spacer + context ring) without a live session.
 */
export function StatusbarPreview({
  rows,
  usage,
  rowsWindow,
  config,
  control,
  pendingInteractions,
  subagents,
  connected = true,
}: PreviewView & { connected?: boolean }) {
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  return (
    <footer className="statusbar" aria-label="会话统计">
      <ComposerStatsDock
        view={{ rows, usage, rowsWindow, config, control, pendingInteractions, subagents }}
        connected={connected}
      />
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
