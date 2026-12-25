import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { FOLLOW_THRESHOLD, isNearBottom, nextFollowState, scrollFloor, scrollMetrics, shouldOfferJump } from "../app/scrollFollow";

export function useChatScroll({
  chatId,
  contentKey,
  savedPosition,
  onSavePosition,
}: {
  chatId: string;
  contentKey: string;
  savedPosition?: number;
  onSavePosition: (chatId: string, top: number) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [following, setFollowing] = useState(true);
  const [showJump, setShowJump] = useState(false);
  const followingRef = useRef(true);
  const programmaticUntilRef = useRef(0);
  const frameRef = useRef(0);
  const saveRef = useRef(onSavePosition);
  saveRef.current = onSavePosition;

  const updateFollow = useCallback((next: boolean) => {
    followingRef.current = next;
    setFollowing(next);
  }, []);

  const pinToBottom = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;
    programmaticUntilRef.current = performance.now() + 120;
    element.scrollTop = element.scrollHeight;
    setShowJump(false);
  }, []);

  const jumpToBottom = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;
    updateFollow(true);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    programmaticUntilRef.current = performance.now() + (reduced ? 120 : 650);
    element.scrollTo({ top: element.scrollHeight, behavior: reduced ? "auto" : "smooth" });
    setShowJump(false);
  }, [updateFollow]);

  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const restore = () => {
      const metrics = scrollMetrics(element);
      const target = Math.min(Math.max(0, savedPosition ?? 0), scrollFloor(metrics));
      programmaticUntilRef.current = performance.now() + 180;
      element.scrollTop = target;
      const nearBottom = isNearBottom(scrollMetrics(element), FOLLOW_THRESHOLD);
      updateFollow(savedPosition === undefined || nearBottom);
      setShowJump(shouldOfferJump(scrollMetrics(element), FOLLOW_THRESHOLD));
    };
    restore();
    const frame = requestAnimationFrame(restore);
    return () => {
      cancelAnimationFrame(frame);
      const current = scrollRef.current;
      if (current) saveRef.current(chatId, current.scrollTop);
    };
    // savedPosition is read only when the chat identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId, updateFollow]);

  useLayoutEffect(() => {
    if (followingRef.current) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = requestAnimationFrame(pinToBottom);
    } else {
      const element = scrollRef.current;
      if (element) setShowJump(shouldOfferJump(scrollMetrics(element), FOLLOW_THRESHOLD));
    }
    return () => cancelAnimationFrame(frameRef.current);
  }, [contentKey, pinToBottom]);

  useEffect(() => {
    const content = contentRef.current;
    const scroller = scrollRef.current;
    if (!content || !scroller || typeof ResizeObserver === "undefined") return;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (followingRef.current) pinToBottom();
        else setShowJump(shouldOfferJump(scrollMetrics(scroller), FOLLOW_THRESHOLD));
      });
    });
    observer.observe(content);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [chatId, pinToBottom]);

  const onScroll = () => {
    const element = scrollRef.current;
    if (!element || performance.now() < programmaticUntilRef.current) return;
    const metrics = scrollMetrics(element);
    const next = nextFollowState(followingRef.current, metrics, true, FOLLOW_THRESHOLD);
    updateFollow(next);
    setShowJump(shouldOfferJump(metrics, FOLLOW_THRESHOLD));
    saveRef.current(chatId, element.scrollTop);
  };

  return {
    scrollRef,
    contentRef,
    following,
    showJump,
    onScroll,
    jumpToBottom,
  };
}
