import type { SeatingTable } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import { isLocked, reshapedTable, type TableChange } from "../model/room/items";
import type { TableShape } from "../model/room/types";
import { tableTitle } from "../model/seating";
import type { RoomLayout } from "./useRoomLayout";
import type { useTurns } from "./useTurns";

/** What the panel of a table changes about how it stands: its turn, its shape, and whether it is locked there. */
export function tableChanges(
  { room, positions }: RoomLayout,
  turns: ReturnType<typeof useTurns>,
  save: (table: SeatingTable, change: TableChange, message: string) => void,
) {
  return {
    turnTable: (table: SeatingTable, by: number) => {
      const change = turns.table(table, by);
      if (change) save(table, change, t("{table} turned.", { table: tableTitle(table) }));
    },

    reshapeTable: (table: SeatingTable, shape: TableShape) => {
      const at = positions.get(table.id);
      if (!at) return;
      const name = shape === "round" ? t("round") : t("long");
      const message = t("{table} is now {shape}.", { table: tableTitle(table), shape: name });
      save(table, reshapedTable(table, at, shape, room), message);
    },

    lockTable: (table: SeatingTable) => {
      const at = positions.get(table.id);
      if (!at) return;
      const locked = !isLocked(table);
      const title = { table: tableTitle(table) };
      const message = locked ? t("{table} stays where it is.", title) : t("{table} can be moved again.", title);
      save(table, { id: table.id, x: at.x, y: at.y, locked }, message);
    },
  };
}
