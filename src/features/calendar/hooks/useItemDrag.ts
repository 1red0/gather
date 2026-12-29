"use client";

import { useState, type DragEvent } from "react";

import type { CalendarItem } from "../model/calendar";

/** Dragging an item to another day: what the item and the days need for it. */
export function useItemDrag(onMove: (item: CalendarItem, day: string) => void) {
  const [dragged, setDragged] = useState<CalendarItem | null>(null);
  const [over, setOver] = useState<string | null>(null);

  function stop() {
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

  return { over, handleFor, targetFor };
}

export type ItemDrag = ReturnType<typeof useItemDrag>;
