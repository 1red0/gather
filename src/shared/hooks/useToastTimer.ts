"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";

import { focusAgain } from "@/shared/client/focus";

/** Hides a message after a while, but not under the pointer or the keyboard of someone about to use its button. */
export function useToastTimer(box: RefObject<HTMLElement | null>, visible: boolean, hide: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const duration = useRef(0);

  const schedule = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(hide, duration.current);
  }, [hide]);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    const element = box.current;
    if (!element || !visible) return;
    const used = new AbortController();
    const { signal } = used;
    const stay = () => clearTimeout(timer.current);
    /** Where the keyboard was before it came to the message, to go back there. */
    let cameFrom: Element | null = null;
    const note = ({ relatedTarget }: FocusEvent) => {
      if (relatedTarget instanceof Element && !element.contains(relatedTarget)) cameFrom = relatedTarget;
    };
    element.addEventListener("focusin", note, { signal });
    element.addEventListener("mouseenter", stay, { signal });
    element.addEventListener("focusin", stay, { signal });
    element.addEventListener("mouseleave", schedule, { signal });
    element.addEventListener("focusout", schedule, { signal });
    return () => {
      used.abort();
      // Its buttons go away with it.
      if (cameFrom) setTimeout(() => focusAgain(cameFrom));
    };
  }, [box, visible, schedule]);

  return useCallback(
    (showFor: number) => {
      duration.current = showFor;
      schedule();
    },
    [schedule],
  );
}
