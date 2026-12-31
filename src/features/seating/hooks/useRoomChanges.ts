"use client";

import { useToastAction } from "@/shared/hooks/useAction";
import { t, tn } from "@/shared/i18n";

import type { Layout } from "../model/arranging/layouts";
import { featureName } from "../model/room/features";
import { clampToRoom } from "../model/room/geometry";
import { halfExtentOf, type Item, type Moving, type TableChange } from "../model/room/items";
import type { PlanFeature, Point, Room, RoomPlanData } from "../model/room/types";
import { tableTitle } from "../model/seating";
import type { SeatingTable } from "@/shared/domain/records";
import { tableChanges } from "./table-changes";
import type { LoadedSeating } from "./useSeating";
import type { RoomLayout } from "./useRoomLayout";
import { useRoomItems } from "./useRoomItems";
import { useSaveQueue } from "./useSaveQueue";
import { useTableCopy } from "./useTableCopy";
import { useTurns } from "./useTurns";
import { useTableSpots, type ChangeRoom } from "./useTableSpots";

function arrangedText(misses: number): string {
  if (!misses) return t("Tables arranged.");
  return tn(misses, "Tables arranged. {n} has no place yet.", "Tables arranged. {n} have no place yet.");
}

/** Everything that changes the plan. Each is shown at once, says when it failed, and can be undone. */
export function useRoomChanges(seating: LoadedSeating, data: RoomPlanData, layout: RoomLayout, changeRoom: ChangeRoom) {
  const { tables, steps } = seating;
  const { room } = layout;
  const saving = { changeRoom, queue: useSaveQueue() };
  const saveTables = useTableSpots(seating, layout, data.saved, saving);
  const items = useRoomItems(seating, layout, data.saved, saving);
  const turns = useTurns(layout);
  const copyTable = useTableCopy(seating, layout, saving.queue);
  // Moves go one after another without waiting; the toolbar waits for what it started.
  const { run: runMove } = useToastAction();
  const { busy, run } = useToastAction();
  const otherwise = t("Could not save the room plan.");
  const notSaved = (item: string) => t("{item}: the change could not be saved.", { item });
  const saveTable = (table: SeatingTable, change: TableChange, message: string) =>
    void runMove(() => saveTables([change], message), notSaved(tableTitle(table)));
  const saveFeature = (feature: PlanFeature, changes: Partial<PlanFeature>, message: string) =>
    void runMove(() => items.save(feature, changes, message), notSaved(featureName(feature)));

  const placeTables = (places: TableChange[], message: string) =>
    void runMove(() => saveTables(places, message), otherwise);
  function move({ type, id, at, others }: Moving) {
    if (others?.length)
      return placeTables([{ id, ...at }, ...others], tn(others.length + 1, "{n} table moved.", "{n} tables moved."));
    if (type === "table") {
      const table = tables.find((item) => item.id === id);
      if (table) saveTable(table, { id, ...at }, t("{table} moved.", { table: tableTitle(table) }));
      return;
    }
    const feature = data.features.find((item) => item.id === id);
    if (feature) saveFeature(feature, at, t("{item} moved.", { item: featureName(feature) }));
  }

  return {
    saving: busy,
    /** Once what is on its way is saved, as that comes first. */
    undo: () => saving.queue.afterAll(steps.undo),
    redo: () => saving.queue.afterAll(steps.redo),
    next: steps.next,

    move,
    /** Several tables at once, as one change. */
    placeTables,
    /** To an exact place, as near to it as the room allows. */
    moveTo: (item: Item, at: Point) =>
      move({ ...item, at: clampToRoom(at, halfExtentOf(item, tables, data.features), room) }),

    ...tableChanges(layout, turns, saveTable),

    /** Whether it was saved. */
    arrange: ({ changes, off }: Layout) => run(() => saveTables(changes, arrangedText(off.length), off), otherwise),

    turnFeature: (feature: PlanFeature, rotation: number) =>
      saveFeature(feature, turns.feature(feature, rotation), t("{item} turned.", { item: featureName(feature) })),
    updateFeature: (feature: PlanFeature, changes: Partial<PlanFeature>) =>
      saveFeature(feature, changes, t("{item} updated.", { item: featureName({ ...feature, ...changes }) })),
    addFeature: (kind: string, onAdded: (feature: PlanFeature) => void) =>
      void run(async () => onAdded(await items.add(kind)), otherwise),
    /** Another one like it, beside it. */
    copy: ({ type, id }: Item, onAdded: (item: Item) => void) => {
      const table = type === "table" && tables.find((one) => one.id === id);
      const feature = type === "feature" && data.features.find((one) => one.id === id);
      void run(async () => {
        if (table) onAdded({ type, id: (await copyTable(table)).id });
        if (feature) onAdded({ type, id: (await items.copy(feature)).id });
      }, otherwise);
    },
    removeFeature: (feature: PlanFeature, onRemoved: () => void) =>
      void runMove(() => items.remove(feature).then(onRemoved), notSaved(featureName(feature))),
    /** Whether the size was saved. */
    resizeRoom: (size: Room) => run(() => items.resize(size), otherwise),
  };
}

export type RoomChanges = ReturnType<typeof useRoomChanges>;
