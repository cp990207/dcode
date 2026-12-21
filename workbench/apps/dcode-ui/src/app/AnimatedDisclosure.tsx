import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function reducedMotion(): boolean {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.(REDUCED_MOTION_QUERY).matches);
}

/**
 * Keep the existing disclosure contract: closed content is absent from the DOM.
 * In the browser we delay that unmount by one short height animation so opening
 * and closing feel continuous without making hidden controls focusable.
 */
export function AnimatedDisclosure({
  open,
  children,
}: {
  open: boolean;
  children: ReactNode;
}) {
  const [mounted, setMounted] = useState(open);
  const [animating, setAnimating] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const animateFromClosed = useRef(false);
  const interrupted = useRef<{ height: number; opacity: number } | undefined>(undefined);

  useLayoutEffect(() => {
    if (open && !mounted) {
      animateFromClosed.current = true;
      setMounted(true);
      return;
    }
    const element = ref.current;
    if (!element || !mounted) return;
    if (reducedMotion() || typeof element.animate !== "function") {
      animateFromClosed.current = false;
      setAnimating(false);
      if (!open) setMounted(false);
      return;
    }

    const from = animateFromClosed.current
      ? { height: 0, opacity: 0 }
      : interrupted.current ?? {
          height: element.getBoundingClientRect().height,
          opacity: Number(getComputedStyle(element).opacity),
        };
    animateFromClosed.current = false;
    interrupted.current = undefined;
    const toHeight = open ? element.scrollHeight : 0;
    setAnimating(true);
    const animation = element.animate(
      [
        { height: `${from.height}px`, opacity: from.opacity },
        { height: `${toHeight}px`, opacity: open ? 1 : 0 },
      ],
      {
        duration: 260,
        easing: "cubic-bezier(0.2, 0, 0, 1)",
        // A finished animation normally stops affecting computed styles. Keep
        // the zero-height closing frame until React commits the unmount;
        // otherwise the natural-height body can flash for one paint. Opening
        // stays unfilled so streamed content can keep growing after the motion.
        fill: open ? "none" : "forwards",
      },
    );
    void animation.finished.catch(() => undefined);
    let cancelled = false;
    const cleanup = () => {
      cancelled = true;
      interrupted.current = {
        height: element.getBoundingClientRect().height,
        opacity: Number(getComputedStyle(element).opacity),
      };
      animation.cancel();
    };
    animation.onfinish = () => {
      if (cancelled) return;
      setAnimating(false);
      if (!open) setMounted(false);
    };
    return cleanup;
  }, [open, mounted]);

  if (!mounted) return null;

  return (
    <div
      ref={ref}
      className="animated-disclosure"
      data-open={open ? "true" : "false"}
      data-animating={animating ? "true" : undefined}
      aria-hidden={!open || undefined}
      inert={!open || undefined}
    >
      {children}
    </div>
  );
}
