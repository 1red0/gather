"use client";

import { useState, type DragEvent } from "react";

/** Moves a party (by the guest who holds it) to a table, or to none; `ontoKey`: the party there they were dropped on. */
export type SeatGuest = (holderId: number, tableId: number | null, ontoKey?: number) => void;

/** The party under the pointer, by its chip. */
function partyUnder(target: EventTarget): number | undefined {
  const chip = target instanceof Element ? target.closest<HTMLElement>("[data-party]") : null;
  return chip ? Number(chip.dataset.party) : undefined;
}

/** Puts a guest into what is being dragged. */
export function startGuestDrag({ dataTransfer }: DragEvent, holderId: number): void {
  dataTransfer.setData("text/plain", String(holderId));
  dataTransfer.effectAllowed = "move";
}

/** Places guests can be dropped on: the tables, and the list of those without one. */
export function useGuestDrop(canEdit: boolean, onSeat: SeatGuest) {
  const [over, setOver] = useState<string | null>(null);
  return {
    /** The place a guest is held over. */
    over,
    dropProps: (place: string, tableId: number | null) =>
      canEdit
        ? {
            onDragOver: (event: DragEvent) => {
              event.preventDefault();
              if (over !== place) setOver(place);
            },
            onDragLeave: () => setOver((current) => (current === place ? null : current)),
            onDrop: (event: DragEvent) => {
              event.preventDefault();
              setOver(null);
              const holderId = Number(event.dataTransfer.getData("text/plain"));
              if (holderId) onSeat(holderId, tableId, partyUnder(event.target));
            },
          }
        : {},
  };
}

export type GuestDrop = ReturnType<typeof useGuestDrop>;
