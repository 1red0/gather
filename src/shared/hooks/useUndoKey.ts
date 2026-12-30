"use client";

import { useEffect, useEffectEvent } from "react";

import { isUndoKey } from "@/shared/client/keyboard";

/** Ctrl+Z, from anywhere on the page, while there is something to undo. */
export function useUndoKey(canUndo: boolean, undo: () => void): void {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!isUndoKey(event)) return;
    event.preventDefault();
    undo();
  });
  useEffect(() => {
    if (!canUndo) return;
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canUndo]);
}
