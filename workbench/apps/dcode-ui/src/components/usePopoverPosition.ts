import { useEffect, useState, type CSSProperties, type RefObject } from "react";

interface Position {
  left: number;
  bottom: number;
  width: number;
}

function computePosition(
  anchor: HTMLElement | null,
  width: number | "anchor",
  align: "left" | "right",
  gap: number,
): Position | undefined {
  if (!anchor || typeof window === "undefined") return undefined;
  const rect = anchor.getBoundingClientRect();
  const available = Math.max(200, window.innerWidth - 16);
  const actualWidth = Math.min(width === "anchor" ? rect.width : width, available);
  const preferred = align === "right" ? rect.right - actualWidth : rect.left;
  return {
    // Integer placement avoids subpixel border antialiasing drifting between
    // captures when the trigger's fractional rect changes by a hair.
    left: Math.round(Math.max(8, Math.min(preferred, window.innerWidth - actualWidth - 8))),
    bottom: Math.round(
      Math.min(Math.max(8, window.innerHeight - rect.top + gap), window.innerHeight - 8),
    ),
    width: actualWidth,
  };
}

/**
 * Fixed-position a popover above its trigger. The initial style is computed
 * during render (the trigger is already mounted), so the card never paints at
 * the viewport origin; resize, scroll and `positionKey` changes recalculate it.
 */
export function usePopoverPosition(
  anchorRef: RefObject<HTMLElement | null> | undefined,
  width: number | "anchor",
  align: "left" | "right" = "left",
  gap = 8,
  positionKey?: string | number | boolean | null,
): CSSProperties {
  const [position, setPosition] = useState<Position | undefined>(() =>
    computePosition(anchorRef?.current ?? null, width, align, gap),
  );

  useEffect(() => {
    if (!anchorRef) return;
    let disposed = false;
    let frame = 0;
    const update = () => {
      const next = computePosition(anchorRef.current, width, align, gap);
      if (!next) return;
      setPosition((current) =>
        current &&
        current.left === next.left &&
        current.bottom === next.bottom &&
        current.width === next.width
          ? current
          : next,
      );
    };
    update();
    const startedAt = performance.now();
    const trackAnimatedAnchor = () => {
      if (disposed) return;
      update();
      if (performance.now() - startedAt < 360) frame = requestAnimationFrame(trackAnimatedAnchor);
    };
    frame = requestAnimationFrame(trackAnimatedAnchor);
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(update);
    let current = anchorRef.current;
    while (current) {
      observer?.observe(current);
      if (current === document.body) break;
      current = current.parentElement;
    }
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [anchorRef, width, align, gap, positionKey]);

  return position ? { left: position.left, bottom: position.bottom, width: position.width } : {};
}
