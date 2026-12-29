"use client";

import { api } from "@/shared/client/api";
import { failedWith } from "@/shared/client/error-text";
import type { SeatingTable } from "@/shared/domain/records";
import { useUndoChange } from "@/shared/hooks/useUndo";
import { tServer } from "@/shared/i18n";
import { useToast } from "@/shared/ui/Toast";

import { withTableChange, type TableChange } from "../model/room/items";
import type { RoomPlanData } from "../model/room/types";
import type { LoadedSeating } from "./useSeating";
import type { RoomLayout } from "./useRoomLayout";

/** The server's answer when the table was deleted meanwhile. */
const TABLE_GONE = "Table not found";

export type ChangeRoom = (change: (data: RoomPlanData) => RoomPlanData) => void;

/** Tables nobody placed yet are saved where they stand, so nothing jumps around afterwards. */
const looseTables = ({ spots }: RoomLayout, changes: TableChange[]): TableChange[] =>
  [...spots]
    .filter(([id, spot]) => !spot.placed && !changes.some((change) => change.id === id))
    .map(([id, { x, y }]) => ({ id, x, y }));

/**
 * Saves where tables stand, shown at once. The room's suggested size is saved
 * with them. Only the tables this save touches are put back if it fails. When
 * some were deleted meanwhile, the rest are saved and the plan reloads.
 */
export function useTableSpots(
  { tables, setTables, reload }: LoadedSeating,
  layout: RoomLayout,
  saved: boolean,
  changeRoom: ChangeRoom,
) {
  const showToast = useToast();
  const sayUndo = useUndoChange(reload);

  /** Puts these rows, by id, in place of those shown. */
  const show = (rows: SeatingTable[]) => {
    const byId = new Map(rows.map((row) => [row.id, row]));
    setTables((current) => current.map((table) => ({ ...table, ...byId.get(table.id) })));
  };

  return async function saveTables(changes: TableChange[], message: string): Promise<void> {
    const body = [...changes, ...looseTables(layout, changes)];
    const byId = new Map(body.map((change) => [change.id, change]));
    const before = tables.filter(({ id }) => byId.has(id));
    setTables((current) =>
      current.map((table) => {
        const change = byId.get(table.id);
        return change ? withTableChange(table, change) : table;
      }),
    );
    const room = saved ? undefined : { width: layout.room.width, length: layout.room.length };
    const result = await api<{ tables: SeatingTable[]; change_id: number | null }>("/api/v1/room/tables", {
      method: "PUT",
      body: { tables: body, ...(room && { room }) },
    }).catch((failure: unknown) => {
      show(before);
      if (failedWith(failure, TABLE_GONE)) reload();
      throw failure;
    });
    show(result.tables);
    if (room) changeRoom((data) => ({ ...data, ...room, saved: true }));
    const isSaved = ({ id }: TableChange) => result.tables.some((table) => table.id === id);
    if (changes.some(isSaved)) sayUndo(message, result.change_id);
    else showToast(tServer(TABLE_GONE), true);
    if (!body.every(isSaved)) reload();
  };
}
