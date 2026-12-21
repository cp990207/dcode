import { createPortal } from "react-dom";
import type { ReactNode } from "react";

/**
 * Render viewport overlays outside transformed/contained ancestors. Keeping the
 * SSR fallback inline preserves static markup contracts while browser overlays
 * remain anchored to the viewport instead of a composer or drawer.
 */
export function OverlayPortal({ children }: { children: ReactNode }) {
  return typeof document === "undefined" ? children : createPortal(children, document.body);
}
