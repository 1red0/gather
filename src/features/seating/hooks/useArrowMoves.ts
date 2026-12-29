"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";

import { clampToRoom } from "../model/room/geometry";
import { isSame, nudged, type Item, type Moving } from "../model/room/items";
import type { Point } from "../model/room/types";
import type { ItemMoves } from "./useItemDrag";

/** Moves are saved once the keys have been still this long. */
const STILL_MS = 600;

/** Arrow keys nudge the focused table or item (Shift: a whole metre). */
export function useArrowMoves({ room, halfOf, onMoving, onMoved }: ItemMoves) {
  const pending = useRef<(Moving & { timer: number }) | null>(null);
  const saveLatest = useRef<() => void>(() => undefined);

  /** Saves a pending move at once: another item is being moved, or the plan closes. */
  function save() {
    if (!pending.current) return;
    const { timer, ...moving } = pending.current;
    window.clearTimeout(timer);
    pending.current = null;
    onMoving(null);
    onMoved(moving);
  }
  useEffect(() => {
    saveLatest.current = save;
  });
  useEffect(() => () => saveLatest.current(), []);

  function onKey(event: KeyboardEvent, item: Item, origin: Point) {
    if (pending.current && !isSame(pending.current, item)) save();
    const next = nudged(event, pending.current?.at ?? origin);
    if (!next) return;
    event.preventDefault();
    window.clearTimeout(pending.current?.timer);
    const moving = { type: item.type, id: item.id, at: clampToRoom(next, halfOf(item), room) };
    onMoving(moving);
    pending.current = { ...moving, timer: window.setTimeout(() => saveLatest.current(), STILL_MS) };
  }

  return { onKey, save };
}
