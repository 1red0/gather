"use client";

import { useToastAction } from "@/shared/hooks/useAction";
import { t, tn } from "@/shared/i18n";

import { arrangeTables } from "../model/room/arrange";
import { featureName } from "../model/room/features";
import { reshapedTable, turnedTable, type Moving } from "../model/room/items";
import type { PlanFeature, Room, RoomPlanData, TableShape } from "../model/room/types";
import { tableTitle } from "../model/seating";
import type { SeatingTable } from "@/shared/domain/records";
import type { LoadedSeating } from "./useSeating";
import type { RoomLayout } from "./useRoomLayout";
import { useRoomItems } from "./useRoomItems";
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
  const saveTables = useTableSpots(seating, layout, data.saved, changeRoom);
  const items = useRoomItems(seating, layout, changeRoom);
  // Moves go one after another without waiting; the toolbar waits for what it started.
  const { run: runMove } = useToastAction();
  const { busy: saving, run } = useToastAction();
  const otherwise = t("Could not save the room plan.");
  const saveFeature = (feature: PlanFeature, changes: Partial<PlanFeature>, message: string) =>
    void runMove(() => items.save(feature, changes, message), otherwise);

  return {
    saving,

    move: ({ type, id, at }: Moving) => {
      if (type === "table") {
        const table = tables.find((item) => item.id === id);
        const message = t("{table} moved.", { table: table ? tableTitle(table) : "" });
        void runMove(() => saveTables([{ id, ...at }], message), otherwise);
        return;
      }
      const feature = data.features.find((item) => item.id === id);
      if (feature) saveFeature(feature, at, t("{item} moved.", { item: featureName(feature) }));
    },

    turnTable: (table: SeatingTable, by: number) => {
      const at = positions.get(table.id);
      if (!at) return;
      const message = t("{table} turned.", { table: tableTitle(table) });
      void runMove(() => saveTables([turnedTable(table, at, by, room)], message), otherwise);
    },

    reshapeTable: (table: SeatingTable, shape: TableShape) => {
      const at = positions.get(table.id);
      if (!at) return;
      const name = shape === "round" ? t("round") : t("long");
      const message = t("{table} is now {shape}.", { table: tableTitle(table), shape: name });
      void runMove(() => saveTables([reshapedTable(table, at, shape, room)], message), otherwise);
    },

    arrange: () => {
      const spots = arrangeTables(tables, room, data.features);
      const changes = spots.map(({ id, x, y, rotation }) => ({ id, x, y, rotation }));
      void run(() => saveTables(changes, arrangedText(spots.filter(({ fits }) => !fits).length)), otherwise);
    },

    updateFeature: (feature: PlanFeature, changes: Partial<PlanFeature>) =>
      saveFeature(feature, changes, t("{item} updated.", { item: featureName({ ...feature, ...changes }) })),
    addFeature: (kind: string, onAdded: (feature: PlanFeature) => void) =>
      void run(async () => onAdded(await items.add(kind)), otherwise),
    removeFeature: (feature: PlanFeature, onRemoved: () => void) =>
      void runMove(async () => {
        await items.remove(feature);
        onRemoved();
      }, otherwise),
    /** Whether the size was saved. */
    resizeRoom: (size: Room) => run(() => items.resize(size), otherwise),
  };
}

export type RoomChanges = ReturnType<typeof useRoomChanges>;
