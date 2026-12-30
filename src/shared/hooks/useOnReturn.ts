"use client";

import { useEffect } from "react";

const TYPING = "input, select, textarea";

/** Runs `then` when the person comes back to the page, for what others may have changed meanwhile. Never while they type. */
export function useOnReturn(then: () => void): void {
  useEffect(() => {
    const onFocus = () => {
      if (!document.activeElement?.matches(TYPING)) then();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [then]);
}
