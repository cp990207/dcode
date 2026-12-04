export interface ScrollMetrics {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}

/** Distance from the floor that still counts as "following the tail". */
export const FOLLOW_THRESHOLD = 24;

export function scrollMetrics(element: {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}): ScrollMetrics {
  return {
    scrollTop: Math.max(0, element.scrollTop),
    scrollHeight: Math.max(0, element.scrollHeight),
    clientHeight: Math.max(0, element.clientHeight),
  };
}

export function scrollFloor(metrics: ScrollMetrics): number {
  return Math.max(0, metrics.scrollHeight - metrics.clientHeight);
}

export function isNearBottom(
  metrics: ScrollMetrics,
  threshold: number = FOLLOW_THRESHOLD,
): boolean {
  return scrollFloor(metrics) - metrics.scrollTop <= threshold;
}

/**
 * Reader movement decides follow intent; programmatic content growth keeps the
 * current intent so streaming does not steal a reader who scrolled up.
 */
export function nextFollowState(
  following: boolean,
  metrics: ScrollMetrics,
  movedByReader: boolean,
  threshold: number = FOLLOW_THRESHOLD,
): boolean {
  if (!movedByReader) return following;
  return isNearBottom(metrics, threshold);
}

/** Show the jump affordance only when there is meaningful content above. */
export function shouldOfferJump(metrics: ScrollMetrics, threshold: number = FOLLOW_THRESHOLD): boolean {
  return scrollFloor(metrics) > threshold && !isNearBottom(metrics, threshold);
}
