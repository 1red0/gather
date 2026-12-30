"use client";

import { useEffect, useRef } from "react";

/** How far down the screen the list may start, so that some of it shows above the phone's menu. */
const LOWEST = 0.5;

/** Brings the list of the picked day into view where it lies under the month. */
export function useShowAgenda(selected: string | null) {
  const agenda = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!selected || !agenda.current) return;
    const hidden = agenda.current.getBoundingClientRect().top - window.innerHeight * LOWEST;
    if (hidden > 0) window.scrollBy({ top: hidden, behavior: "smooth" });
  }, [selected]);
  return agenda;
}
