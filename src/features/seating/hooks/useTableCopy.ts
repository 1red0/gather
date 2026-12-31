"use client";

import { api } from "@/shared/client/api";
import { compareTables } from "@/shared/domain/enums";
import type { SeatingTable } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import { spotForCopy } from "../model/room/feature-spot";
import { tableHalfExtent } from "../model/room/table-size";
import { tableTitle } from "../model/seating";
import type { LoadedSeating } from "./useSeating";
import type { RoomLayout } from "./useRoomLayout";
import type { SaveQueue } from "./useSaveQueue";

/** Adds a table like another one, beside it; one that nobody placed yet has a copy that nobody placed either. */
export function useTableCopy(
  { tables, setTables, steps }: LoadedSeating,
  { room, spots, resting }: RoomLayout,
  queue: SaveQueue,
) {
  return async (table: SeatingTable): Promise<SeatingTable> => {
    const from = spots.get(table.id);
    const standing = { room, tables, positions: spots, features: resting.features };
    const at = from?.placed ? spotForCopy(from, tableHalfExtent(table), standing) : null;
    const result = await queue.inTurn(() =>
      api<{ table: SeatingTable; change_id: number | null }>(`/api/v1/tables/${table.id}/copy`, {
        method: "POST",
        body: { at },
      }),
    );
    setTables((current) => [...current, result.table].sort(compareTables));
    steps.say(t("{table} added.", { table: tableTitle(result.table) }), result.change_id, queue.justFailed());
    return result.table;
  };
}
