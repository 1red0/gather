"use client";

import { useState } from "react";

import { hasDialog, isTyping } from "@/shared/client/keyboard";
import type { SeatingTable } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { useToast } from "@/shared/ui/Toast";

import { membersOf, movedTogether } from "../model/room/group";
import { isLocked, type Item, type Moving } from "../model/room/items";
import type { Point } from "../model/room/types";
import { tableTitle } from "../model/seating";
import { useKeyFirst } from "./useKeyFirst";
import type { RoomLayout } from "./useRoomLayout";
import type { useSelectedItem } from "./useSelectedItem";

/**
 * Several tables picked at once, to move and put in line together: with Shift
 * and a click, with a box drawn on the floor, or one by one while the toolbar's
 * "Pick several" is on. Opening a single thing lets go of them, and the other way round.
 */
export function useGroup(
  tables: SeatingTable[],
  { spots, room }: RoomLayout,
  { selected, clear: close }: Pick<ReturnType<typeof useSelectedItem>, "selected" | "clear">,
  moving: Moving | null,
) {
  const showToast = useToast();
  const [ids, setIds] = useState<number[]>([]);
  const [isPicking, setIsPicking] = useState(false);
  if (selected && ids.length) setIds([]);
  const members = membersOf(ids, tables, spots);

  function clear() {
    setIds([]);
    setIsPicking(false);
  }
  const isOn = members.length > 0 || isPicking;
  useKeyFirst((event) => event.key === "Escape" && isOn && !moving && !hasDialog() && !isTyping(event.target), clear);

  return {
    members,
    has: ({ type, id }: Item) => type === "table" && members.some((one) => one.id === id),
    /** Whether a panel is open: about these, or about a single thing. */
    hasPanel: selected !== null || members.length > 0,
    isPicking,
    togglePicking: () => (isPicking ? clear() : setIsPicking(true)),
    clear,
    /** In or out of the group; a table that was open is its first. */
    pick: (id: number) => {
      const table = tables.find((one) => one.id === id);
      if (table && isLocked(table))
        return showToast(t("{table} is locked, so it stays where it is.", { table: tableTitle(table) }), true);
      const before = selected?.type === "table" ? [selected.id] : members.map((one) => one.id);
      close();
      setIds(before.includes(id) ? before.filter((one) => one !== id) : [...before, id]);
    },
    add: (more: number[]) => {
      if (!more.length) return;
      close();
      setIds([...new Set([...members.map(({ id }) => id), ...more])]);
    },
    /** Where the group is when one of its tables goes from here to there; null for something that isn't in it. */
    carry: ({ type, id }: Item, from: Point, to: Point): Pick<Moving, "at" | "others"> | null => {
      if (type !== "table" || members.length < 2) return null;
      const places = movedTogether(members, { x: to.x - from.x, y: to.y - from.y }, room);
      const at = places.find((one) => one.id === id);
      return at ? { at: { x: at.x, y: at.y }, others: places.filter((one) => one !== at) } : null;
    },
  };
}

export type Group = ReturnType<typeof useGroup>;
