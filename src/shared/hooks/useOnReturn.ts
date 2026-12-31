"use client";

import { useEffect } from "react";

import { isInTheMiddle } from "@/shared/client/unsaved";

/** Coming back is often told twice, by the window and by the page, and some windows of the browser only take the focus for a moment. */
const ENOUGH = 3000;
const LOOK_AGAIN = 2000;

const mustWait = () => isInTheMiddle() || !navigator.onLine;

/**
 * Runs `then` when the person comes back to the page, for what others may have
 * changed meanwhile. While a dialog is open or something isn't saved it waits
 * until that is done.
 */
export function useOnReturn(then: () => void): void {
  useEffect(() => {
    let last = -Infinity;
    let waiting: ReturnType<typeof setTimeout> | undefined;
    function look() {
      clearTimeout(waiting);
      if (document.hidden) return;
      if (mustWait()) {
        waiting = setTimeout(look, LOOK_AGAIN);
        return;
      }
      last = Date.now();
      then();
    }
    const onReturn = () => {
      if (Date.now() - last > ENOUGH) look();
    };
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      clearTimeout(waiting);
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [then]);
}
