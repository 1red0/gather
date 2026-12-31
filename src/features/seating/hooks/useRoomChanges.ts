"use client";

import { useToastAction } from "@/shared/hooks/useAction";
import { t, tn } from "@/shared/i18n";

import type { Layout } from "../model/arranging/layouts";
import { featureName } from "../model/room/features";
import { isLocked, reshapedTable, type Moving, type TableChange } from "../model/room/items";
import type { PlanFeature, Room, RoomPlanData, TableShape } from "../model/room/types";
import { tableTitle } from "../model/seating";
import type { SeatingTable } from "@/shared/domain/records";
import type { LoadedSeating } from "./useSeating";
import type { RoomLayout } from "./useRoomLayout";
import { useRoomItems } from "./useRoomItems";
import { useSaveQueue } from "./useSaveQueue";
import { useTurns } from "./useTurns";
import { useTableSpots, type ChangeRoom } from "./useTableSpots";

function arrangedText(misses: number): string {
  if (!misses) return t("Tables arranged.");
  return tn(misses, "Tables arranged. {n} has no place yet.", "Tables arranged. {n} have no place yet.");
}

/** Everything that changes the plan. Each is shown at once, says when it failed, and can be undone. */
export function useRoomChanges(seating: LoadedSeating, data: RoomPlanData, layout: RoomLayout, changeRoom: ChangeRoom) {
  const { tables, steps } = seating;
  const { room, positions } = layout;
  const saving = { changeRoom, queue: useSaveQueue() };
  const saveTables = useTableSpots(seating, layout, data.saved, saving);
  const items = useRoomItems(seating, layout, data.saved, saving);
  const turns = useTurns(layout);
  // Moves go one after another without waiting; the toolbar waits for what it started.
  const { run: runMove } = useToastAction();
  const { busy, run } = useToastAction();
  const otherwise = t("Could not save the room plan.");
  const notSaved = (item: string) => t("{item}: the change could not be saved.", { item });
  const saveTable = (table: SeatingTable, change: TableChange, message: string) =>
    void runMove(() => saveTables([change], message), notSaved(tableTitle(table)));
  const saveFeature = (feature: PlanFeature, changes: Partial<PlanFeature>, message: string) =>
    void runMove(() => items.save(feature, changes, message), notSaved(featureName(feature)));

  return {
    saving: busy,
    /** Once what is on its way is saved, as that comes first. */
    undo: () => saving.queue.afterAll(steps.undo),
    redo: () => saving.queue.afterAll(steps.redo),
    next: steps.next,

    move: ({ type, id, at }: Moving) => {
      if (type === "table") {
        const table = tables.find((item) => item.id === id);
        if (table) saveTable(table, { id, ...at }, t("{table} moved.", { table: tableTitle(table) }));
        return;
      }
      const feature = data.features.find((item) => item.id === id);
      if (feature) saveFeature(feature, at, t("{item} moved.", { item: featureName(feature) }));
    },

    turnTable: (table: SeatingTable, by: number) => {
      const change = turns.table(table, by);
      if (change) saveTable(table, change, t("{table} turned.", { table: tableTitle(table) }));
    },

    reshapeTable: (table: SeatingTable, shape: TableShape) => {
      const at = positions.get(table.id);
      if (!at) return;
      const name = shape === "round" ? t("round") : t("long");
      const message = t("{table} is now {shape}.", { table: tableTitle(table), shape: name });
      saveTable(table, reshapedTable(table, at, shape, room), message);
    },

    lockTable: (table: SeatingTable) => {
      const at = positions.get(table.id);
      if (!at) return;
      const locked = !isLocked(table);
      const title = { table: tableTitle(table) };
      const message = locked ? t("{table} stays where it is.", title) : t("{table} can be moved again.", title);
      saveTable(table, { id: table.id, x: at.x, y: at.y, locked }, message);
    },

    /** Whether it was saved. */
    arrange: ({ changes, off }: Layout) => run(() => saveTables(changes, arrangedText(off.length), off), otherwise),

    turnFeature: (feature: PlanFeature, rotation: number) =>
      saveFeature(feature, turns.feature(feature, rotation), t("{item} turned.", { item: featureName(feature) })),
    updateFeature: (feature: PlanFeature, changes: Partial<PlanFeature>) =>
      saveFeature(feature, changes, t("{item} updated.", { item: featureName({ ...feature, ...changes }) })),
    addFeature: (kind: string, onAdded: (feature: PlanFeature) => void) =>
      void run(async () => onAdded(await items.add(kind)), otherwise),
    removeFeature: (feature: PlanFeature, onRemoved: () => void) =>
      void runMove(() => items.remove(feature).then(onRemoved), notSaved(featureName(feature))),
    /** Whether the size was saved. */
    resizeRoom: (size: Room) => run(() => items.resize(size), otherwise),
  };
}

export type RoomChanges = ReturnType<typeof useRoomChanges>;
