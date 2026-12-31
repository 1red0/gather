"use client";

import { useEffect, type RefObject } from "react";

import { hasDialog } from "@/shared/client/keyboard";

/** Closes a small menu on a press or a focus outside `root`, and on Escape, unless a dialog that it opened is up. */
export function useCloseOutside(root: RefObject<Element | null>, open: boolean, close: (byEscape: boolean) => void) {
  useEffect(() => {
    if (!open) return;
    const onElsewhere = ({ target }: Event) => {
      if (!root.current?.contains(target as Node)) close(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !hasDialog()) close(true);
    };
    // Tab went on to something else, or a press did.
    document.addEventListener("focusin", onElsewhere);
    document.addEventListener("pointerdown", onElsewhere);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("focusin", onElsewhere);
      document.removeEventListener("pointerdown", onElsewhere);
      document.removeEventListener("keydown", onKey);
    };
  });
}
