"use client";

import { useSyncExternalStore } from "react";

import { todayIso } from "@/shared/client/format";

const CHECK_MS = 30_000;

/** Looks again every half minute, and at once when the page is woken up. */
function onDayCheck(check: () => void): () => void {
  const timer = setInterval(check, CHECK_MS);
  document.addEventListener("visibilitychange", check);
  window.addEventListener("focus", check);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", check);
    window.removeEventListener("focus", check);
  };
}

/** Today's date, also in a page left open past midnight. */
export const useToday = (): string => useSyncExternalStore(onDayCheck, todayIso, todayIso);
