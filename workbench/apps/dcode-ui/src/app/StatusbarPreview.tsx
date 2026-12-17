import { useRef } from "react";
import { ContextMeterButton } from "./ContextPopover";
import { ComposerStatsDock } from "./ComposerStatsDock";
import { normalizeContextUsage } from "../zcode/context";
import type { GenerationRequestMetrics } from "../zcode/generationMetrics";
import type { SessionView } from "../zcode/rows";
import type { LiveTokenSnapshot } from "./liveTokenStats";

type PreviewView = Pick<SessionView, "rows" | "usage"> &
  Partial<
    Pick<SessionView, "rowsWindow" | "config" | "control" | "pendingInteractions" | "subagents">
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
  liveStats,
  requestMetrics,
}: PreviewView & {
  connected?: boolean;
  liveStats?: LiveTokenSnapshot;
  requestMetrics?: GenerationRequestMetrics;
}) {
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  return (
    <footer className="statusbar" aria-label="会话统计">
      <ComposerStatsDock
        view={{ rows, usage, rowsWindow, config, control, pendingInteractions, subagents }}
        connected={connected}
        liveStats={liveStats}
        requestMetrics={requestMetrics}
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
