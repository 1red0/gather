"use client";

import { useEffect } from "react";

const FIRST_PAUSE = 2000;
const LONGEST_PAUSE = 30_000;

/**
 * Tries again by itself while the internet is gone. The browser says only once
 * that it is back, often before anything answers, so this goes on trying, less
 * and less often, until `isGone` is false.
 */
export function useOnceBack(isGone: boolean, tryAgain: () => void): void {
  useEffect(() => {
    if (!isGone) return;
    let pause = FIRST_PAUSE;
    let next = setTimeout(look, pause);
    function look() {
      tryAgain();
      pause = Math.min(pause * 2, LONGEST_PAUSE);
      clearTimeout(next);
      next = setTimeout(look, pause);
    }
    const lookNow = () => {
      if (document.hidden) return;
      pause = FIRST_PAUSE / 2;
      look();
    };
    window.addEventListener("online", lookNow);
    document.addEventListener("visibilitychange", lookNow);
    return () => {
      clearTimeout(next);
      window.removeEventListener("online", lookNow);
      document.removeEventListener("visibilitychange", lookNow);
    };
  }, [isGone, tryAgain]);
}
