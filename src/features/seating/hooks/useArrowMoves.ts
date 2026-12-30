"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { useOnLeave } from "@/shared/hooks/useOnLeave";

import { clampToRoom } from "../model/room/geometry";
import { isSame, nudged, type Item, type Moving } from "../model/room/items";
import type { Point } from "../model/room/types";
import type { ItemMoves } from "./useItemDrag";

/** What was nudged without being picked up is saved once the keys have been still this long. */
const STILL_MS = 600;

type Pending = Moving & {
  from: Point;
  /** Picked up: it waits to be put down. Otherwise the timer saves it. */
  isHeld: boolean;
  timer?: number;
};

/**
 * Moving with the keyboard. Space picks something up, the arrows move it
 * (Shift: a whole metre), Space puts it down and Escape puts it back. What is
 * selected moves with the arrows alone.
 */
export function useArrowMoves({ room, halfOf, onMoving, onMoved }: ItemMoves) {
  const pending = useRef<Pending | null>(null);
  const saveLatest = useRef<() => void>(() => undefined);
  const [isMoving, setIsMoving] = useState(false);

  /** Takes what is being moved out of the keyboard's hands. */
  function finish(): Pending | null {
    const { current } = pending;
    if (!current) return null;
    window.clearTimeout(current.timer);
    pending.current = null;
    setIsMoving(false);
    onMoving(null);
    return current;
  }

  /** Saves a move at once: it was put down, another item is being moved, or the plan closes. */
  function save() {
    const moved = finish();
    if (!moved) return;
    const { type, id, at, from } = moved;
    if (at.x !== from.x || at.y !== from.y) onMoved({ type, id, at });
  }
  useEffect(() => {
    saveLatest.current = save;
  });
  useEffect(() => () => saveLatest.current(), []);
  useOnLeave(save);

  function show(next: Pending) {
    pending.current = next;
    setIsMoving(true);
    onMoving({ type: next.type, id: next.id, at: next.at });
  }

  return {
    /** Whether the keyboard is moving something, for the text a screen reader says. */
    isMoving,
    save,
    putBack: () => void finish(),
    isHeld: (item: Item) => pending.current !== null && pending.current.isHeld && isSame(pending.current, item),
    pickUp: (item: Item, at: Point) => {
      save();
      show({ ...item, at, from: at, isHeld: true });
    },
    /** Whether the key was an arrow, and moved it. */
    nudge: (event: KeyboardEvent, item: Item, origin: Point): boolean => {
      if (pending.current && !isSame(pending.current, item)) save();
      const current = pending.current ?? { ...item, at: origin, from: origin, isHeld: false };
      const next = nudged(event, current.at);
      if (!next) return false;
      const { timer, ...moved } = { ...current, at: clampToRoom(next, halfOf(item), room) };
      window.clearTimeout(timer);
      show(moved.isHeld ? moved : { ...moved, timer: window.setTimeout(() => saveLatest.current(), STILL_MS) });
      return true;
    },
  };
}
