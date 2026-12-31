"use client";

import { hasDialog, isTyping, isUndoKey } from "@/shared/client/keyboard";

import type { Moving } from "../model/room/items";
import { useKeyFirst } from "./useKeyFirst";

/** Ctrl+Y, or Ctrl+Shift+Z (with Cmd on a Mac). */
function isRedoKey(event: KeyboardEvent): boolean {
  const key = event.key.toLowerCase();
  return !event.altKey && (event.ctrlKey || event.metaKey) && (key === "y" || (key === "z" && event.shiftKey));
}

/**
 * The keys that take back and do again, while the plan is shown. They come
 * before the message that offers Undo, which would take the same change back.
 */
export function useUndoKeys(
  canEdit: boolean,
  moving: Moving | null,
  { undo, redo }: { undo: () => void; redo: () => void },
) {
  // What is still on its way isn't a change yet; a dialog is about something else.
  const isOn = (event: KeyboardEvent) => canEdit && !moving && !hasDialog() && !isTyping(event.target);
  useKeyFirst(
    (event) => (isRedoKey(event) || isUndoKey(event)) && isOn(event),
    (event) => (isRedoKey(event) ? redo() : undo()),
  );
}
