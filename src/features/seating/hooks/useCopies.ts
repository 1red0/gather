"use client";

import { hasDialog, isTyping } from "@/shared/client/keyboard";

import type { Moving } from "../model/room/items";
import { useKeyFirst } from "./useKeyFirst";
import type { RoomChanges } from "./useRoomChanges";
import type { useSelectedItem } from "./useSelectedItem";

/** Ctrl+D, or Cmd+D on a Mac. */
const isCopyKey = (event: KeyboardEvent): boolean =>
  event.key.toLowerCase() === "d" && (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey;

/**
 * Adds another one like what is selected, and selects that one. Ctrl+D does it
 * too, instead of putting the page among the browser's bookmarks.
 */
export function useCopies(
  canEdit: boolean,
  moving: Moving | null,
  { selected, open }: Pick<ReturnType<typeof useSelectedItem>, "selected" | "open">,
  { saving, copy }: RoomChanges,
): () => void {
  /** One at a time: the next copy stands beside the one before. */
  const copySelected = () => {
    if (selected && !saving) copy(selected, open);
  };
  const isOn = (event: KeyboardEvent) =>
    canEdit && !moving && selected !== null && !hasDialog() && !isTyping(event.target);
  useKeyFirst(
    (event) => isCopyKey(event) && isOn(event),
    (event) => {
      if (!event.repeat) copySelected();
    },
  );
  return copySelected;
}
