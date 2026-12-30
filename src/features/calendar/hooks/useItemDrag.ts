"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";

import type { CalendarItem } from "../model/calendar";

/** How long an item is held over a month's arrow before the month turns, and turns again. */
const TURN_MS = 700;

/** Dragging an item to another day: what the item and the days need for it. Held over an arrow, it goes to another month. */
export function useItemDrag(onMove: (item: CalendarItem, day: string) => void, onStep: (step: 1 | -1) => void) {
  const [dragged, setDragged] = useState<CalendarItem | null>(null);
  const [over, setOver] = useState<string | null>(null);

  const turning = useRef<ReturnType<typeof setInterval>>(undefined);
  const stopTurning = () => clearInterval(turning.current);
  useEffect(() => stopTurning, []);

  function stop() {
    stopTurning();
    setDragged(null);
    setOver(null);
  }

  const handleFor = (item: CalendarItem) => ({
    onDragStart: (event: DragEvent) => {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", item.title);
      setDragged(item);
    },
    onDragEnd: stop,
  });

  const targetFor = (day: string) =>
    dragged && {
      onDragOver: (event: DragEvent) => {
        event.preventDefault();
        setOver(day);
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        stop();
        if (day !== dragged.date) onMove(dragged, day);
      },
    };

  /** For the arrow to the next month, or to the one before. */
  const arrowFor = (step: 1 | -1) =>
    dragged && {
      onDragEnter: () => {
        stopTurning();
        turning.current = setInterval(() => onStep(step), TURN_MS);
      },
      onDragLeave: stopTurning,
    };

  return { over, handleFor, targetFor, arrowFor };
}

export type ItemDrag = ReturnType<typeof useItemDrag>;
