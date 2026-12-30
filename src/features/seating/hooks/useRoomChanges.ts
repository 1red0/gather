"use client";

import { useToastAction } from "@/shared/hooks/useAction";
import { t, tn } from "@/shared/i18n";

import { arrangeTables } from "../model/room/arrange";
import { featureName } from "../model/room/features";
import { reshapedTable, type Moving, type TableChange } from "../model/room/items";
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
  const missing = tn(
    misses,
    "{n} table doesn't fit: make the room bigger.",
    "{n} tables don't fit: make the room bigger.",
  );
  return `${t("Tables arranged.")} ${missing}`;
}

/** Everything that changes the plan. Each is shown at once, says when it failed, and can be undone. */
export function useRoomChanges(seating: LoadedSeating, data: RoomPlanData, layout: RoomLayout, changeRoom: ChangeRoom) {
  const { tables } = seating;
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

    arrange: () => {
      const spots = arrangeTables(tables, room, data.features);
      const changes = spots.map(({ id, x, y, rotation }) => ({ id, x, y, rotation }));
      void run(() => saveTables(changes, arrangedText(spots.filter(({ fits }) => !fits).length)), otherwise);
    },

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
