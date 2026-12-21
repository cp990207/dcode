import { useEffect, useRef, useState } from "react";
import { localTtftNow } from "@zcode/shared/zcode-protocol-v4";
import type { ServerClockView } from "../zcode/rows";
import type { ToolTiming } from "../zcode/toolActivity";

export interface ToolObservedState {
  resetKey: string;
  active: boolean;
  at: number;
}

/** Reset observation time for a new row or a new active period, not every render. */
export function observeToolTime(
  previous: ToolObservedState | undefined,
  active: boolean,
  now: number,
  resetKey: string,
): ToolObservedState {
  if (!previous || previous.resetKey !== resetKey || (active && !previous.active)) {
    return { resetKey, active, at: now };
  }
  if (previous.active !== active) return { ...previous, active };
  return previous;
}

/**
 * Presentation-only clock for active tool rows. Protocol timestamps are used
 * only after V4 calibration; otherwise elapsed time is explicitly observational.
 */
export function useToolTiming(
  active: boolean,
  serverClock?: ServerClockView,
  fixedNow?: number,
): ToolTiming {
  const [localNow, setLocalNow] = useState(() => localTtftNow());
  const calibrated = Boolean(serverClock && localTtftNow() < serverClock.expiresAt);
  const aligned = fixedNow !== undefined || calibrated;
  const now = fixedNow ?? localNow + (calibrated ? serverClock?.offsetMs ?? 0 : 0);
  const clockKey =
    fixedNow !== undefined
      ? `fixed:${fixedNow}`
      : calibrated
        ? `server:${serverClock?.offsetMs}`
        : "local";
  const observed = useRef<ToolObservedState | undefined>(undefined);
  observed.current = observeToolTime(observed.current, active, now, clockKey);

  useEffect(() => {
    if (!active || fixedNow !== undefined) return;
    let timer = 0;
    const schedule = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      setLocalNow(localTtftNow());
      timer = window.setTimeout(schedule, 1000);
    };
    const onVisibilityChange = () => {
      if (!document.hidden) schedule();
    };
    schedule();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [active, fixedNow]);

  return { now, aligned, observedAt: observed.current.at, domainKey: clockKey };
}

/** Per-row fallback timing; a newly active tool never inherits an older row's wait. */
export function useRowToolTiming(
  active: boolean,
  timing: ToolTiming,
  resetKey: string,
): ToolTiming {
  const observed = useRef<ToolObservedState | undefined>(undefined);
  observed.current = observeToolTime(observed.current, active, timing.now, resetKey);
  return { ...timing, observedAt: observed.current.at };
}
