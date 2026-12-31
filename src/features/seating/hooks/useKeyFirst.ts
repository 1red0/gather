"use client";

import { useEffect, useEffectEvent } from "react";

/** Hears a key anywhere on the page before anything else does. When it `isMine`, `act` runs and nothing else gets it. */
export function useKeyFirst(isMine: (event: KeyboardEvent) => boolean, act: (event: KeyboardEvent) => void) {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!isMine(event)) return;
    event.preventDefault();
    event.stopPropagation();
    act(event);
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener, true);
    return () => window.removeEventListener("keydown", listener, true);
  }, []);
}
