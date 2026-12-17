import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  emptyLiveTokenSnapshot,
  LiveTokenTracker,
  type LiveTokenSnapshot,
  type LiveTokenView,
} from "./liveTokenStats";

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Subscribe the pure tracker to the same SessionView rendered by the chat. */
export function useLiveTokenStats(view: LiveTokenView, enabled = true): LiveTokenSnapshot {
  const tracker = useMemo(
    () => new LiveTokenTracker(),
    // A new session/epoch is a new observation lifetime.
    [view.sessionId, view.logEpoch],
  );
  const [snapshot, setSnapshot] = useState<LiveTokenSnapshot>(emptyLiveTokenSnapshot);
  const activeRef = useRef(false);

  useIsomorphicLayoutEffect(() => {
    if (!enabled) return;
    activeRef.current = true;
    setSnapshot(tracker.sync(view));
    return () => {
      activeRef.current = false;
    };
  }, [enabled, tracker, view]);

  useEffect(() => {
    if (
      !enabled ||
      (snapshot.phase !== "generating" &&
        snapshot.phase !== "waiting" &&
        snapshot.phase !== "settling")
    ) {
      return;
    }
    const timer = setInterval(() => {
      if (activeRef.current) setSnapshot(tracker.snapshot());
    }, 100);
    return () => clearInterval(timer);
  }, [enabled, snapshot.phase, tracker]);

  return snapshot;
}
