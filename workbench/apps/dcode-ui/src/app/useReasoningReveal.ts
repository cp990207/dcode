import { useEffect, useRef, useState } from "react";
import { nextReasoningRevealLength, reasoningIsRevealing } from "./reasoningDisplay";

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", update);
      return () => query.removeEventListener("change", update);
    }
    query.addListener(update);
    return () => query.removeListener(update);
  }, []);

  return reduced;
}

/**
 * Presentation-only reveal queue. The canonical row text updates immediately;
 * this hook only controls how quickly already-received suffixes become visible.
 */
export function useReasoningReveal(
  text: string,
  streaming: boolean,
): { visibleText: string; revealing: boolean } {
  const [visibleText, setVisibleText] = useState(() => (streaming ? "" : text));
  const visibleTextRef = useRef(visibleText);
  const textRef = useRef(text);
  const frameRef = useRef<number | null>(null);
  const wasStreamingRef = useRef(streaming);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    textRef.current = text;
    if (streaming) wasStreamingRef.current = true;

    const cancelFrame = () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };

    if (!wasStreamingRef.current || reducedMotion) {
      cancelFrame();
      if (visibleTextRef.current !== text) {
        visibleTextRef.current = text;
        setVisibleText(text);
      }
      return;
    }

    if (!text.startsWith(visibleTextRef.current)) {
      visibleTextRef.current = "";
      setVisibleText("");
    }

    const revealNextFrame = () => {
      const target = textRef.current;
      const currentLength = visibleTextRef.current.length;
      const nextLength = nextReasoningRevealLength(target, currentLength);
      if (nextLength <= currentLength) {
        frameRef.current = null;
        return;
      }
      const nextText = target.slice(0, nextLength);
      visibleTextRef.current = nextText;
      setVisibleText(nextText);
      frameRef.current = nextLength < target.length ? requestAnimationFrame(revealNextFrame) : null;
    };

    if (frameRef.current === null && visibleTextRef.current.length < text.length) {
      frameRef.current = requestAnimationFrame(revealNextFrame);
    }

    return cancelFrame;
  }, [text, streaming, reducedMotion]);

  return { visibleText, revealing: reasoningIsRevealing(visibleText, text) };
}
