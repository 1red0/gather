"use client";

import { useMemo, useState } from "react";

import { itemAt } from "@/shared/item-at";

import { layoutsFor, SCOPES, tablesIn, type Plan, type Scope } from "../model/arranging/layouts";
import type { Pattern } from "../model/arranging/patterns";
import { isLocked, type Item } from "../model/room/items";
import { seatsTaken } from "../model/seating";
import type { RoomLayout } from "./useRoomLayout";
import type { LoadedSeating } from "./useSeating";

/** What is chosen in the window that arranges the tables, and the layouts that gives. */
export function useArranging(
  { tables, guests }: LoadedSeating,
  { spots, room, resting }: RoomLayout,
  selected: Item | null,
) {
  const { features } = resting;
  const plan = useMemo<Plan>(() => {
    const empty = new Set(tables.filter(({ id }) => !seatsTaken(guests, id)).map(({ id }) => id));
    return { tables, spots, room, features, empty };
  }, [tables, guests, spots, room, features]);

  const [picked, setPicked] = useState<ReadonlySet<number>>(
    () => new Set(tables.filter(({ id }) => selected?.type === "table" && selected.id === id).map(({ id }) => id)),
  );
  const [scope, setScope] = useState<Scope>(() => (tablesIn("loose", plan, picked).length ? "loose" : "unlocked"));
  const [wanted, setPattern] = useState<Pattern | null>(null);

  const arranged = useMemo(() => tablesIn(scope, plan, picked), [scope, plan, picked]);
  const { fixed, layouts } = useMemo(() => layoutsFor(plan, arranged), [plan, arranged]);
  // Until one is chosen: the first that has a place for the most tables.
  const fewestMissing = Math.min(...layouts.map(({ missing }) => missing.length));
  const best = layouts.find(({ missing }) => missing.length === fewestMissing);
  const layout = layouts.find(({ pattern }) => pattern === wanted) ?? best ?? itemAt(layouts, 0);

  return {
    scope,
    setScope,
    counts: Object.fromEntries(SCOPES.map((one) => [one, tablesIn(one, plan, picked).length])) as Record<Scope, number>,
    /** Every table that can be picked, for the scope with the picked ones. */
    choices: tables.filter((table) => !isLocked(table)),
    picked,
    pick: (id: number, isPicked: boolean) =>
      setPicked((now) => new Set(isPicked ? [...now, id] : [...now].filter((one) => one !== id))),
    /** The tables that stay where they are. */
    fixed,
    layouts,
    layout,
    setPattern,
  };
}

export type Arranging = ReturnType<typeof useArranging>;
