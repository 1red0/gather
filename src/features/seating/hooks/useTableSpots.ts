"use client";

import { api } from "@/shared/client/api";
import { failedWith, refusalText } from "@/shared/client/error-text";
import type { SeatingTable } from "@/shared/domain/records";
import { useUndoChange } from "@/shared/hooks/useUndo";
import { useToast } from "@/shared/ui/Toast";

import { offThePlan, withTableChange, type TableChange } from "../model/room/items";
import type { Room, RoomPlanData } from "../model/room/types";
import type { LoadedSeating } from "./useSeating";
import type { RoomLayout } from "./useRoomLayout";
import { useUnconfirmed, type SaveQueue } from "./useSaveQueue";

/** The server's answer: the tables as they stand now, and the room's saved size. */
interface Placed {
  tables: SeatingTable[];
  room: Room | null;
  change_id: number | null;
}

export type ChangeRoom = (change: (data: RoomPlanData) => RoomPlanData) => void;

/** How the plan's saves show, and the queue they share. */
export interface Saving {
  changeRoom: ChangeRoom;
  queue: SaveQueue;
}

/** Tables nobody placed yet are saved where they stand, so nothing jumps around afterwards. Those without a place wait on. */
const looseTables = ({ spots }: RoomLayout, changes: TableChange[], off: number[]): TableChange[] =>
  [...spots]
    .filter(
      ([id, spot]) =>
        !spot.placed && !spot.isWaiting && !off.includes(id) && !changes.some((change) => change.id === id),
    )
    .map(([id, { x, y }]) => ({ id, x, y }));

/** Whether everything stands as this screen sent it; otherwise somebody changed the plan meanwhile. */
function isAsSent(answer: Placed, sent: TableChange[], room: Room | undefined): boolean {
  const byId = new Map(answer.tables.map((table) => [table.id, table]));
  const isSameRoom = !room || (answer.room?.width === room.width && answer.room.length === room.length);
  return isSameRoom && sent.every(({ id, x, y }) => byId.get(id)?.plan_x === x && byId.get(id)?.plan_y === y);
}

/**
 * Saves where tables stand, shown at once. The room's suggested size is saved
 * with them. Only the tables this save touches are put back if it fails, and
 * only when they weren't moved again meanwhile. When the plan was changed on
 * another screen meanwhile, that stays and the plan reloads. Tables under
 * `off` leave the plan: there is no place for them.
 */
export function useTableSpots(
  { tables, setTables, reload }: LoadedSeating,
  layout: RoomLayout,
  saved: boolean,
  { changeRoom, queue }: Saving,
) {
  const showToast = useToast();
  const sayUndo = useUndoChange(reload);

  /** Puts these rows, by id, in place of those shown. */
  const show = (rows: SeatingTable[]) => {
    const byId = new Map(rows.map((row) => [row.id, row]));
    setTables((current) => current.map((table) => ({ ...table, ...byId.get(table.id) })));
  };
  const unconfirmed = useUnconfirmed(show);

  return async function saveTables(changes: TableChange[], message: string, off: number[] = []): Promise<void> {
    const unplaced = looseTables(layout, changes, off);
    const body = [...changes, ...unplaced];
    const byId = new Map(body.map((change) => [change.id, change]));
    const settle = unconfirmed(tables.filter(({ id }) => byId.has(id) || off.includes(id)));
    setTables((current) =>
      current.map((table) => {
        if (off.includes(table.id)) return offThePlan(table);
        const change = byId.get(table.id);
        return change ? withTableChange(table, change) : table;
      }),
    );
    const room = saved ? undefined : { width: layout.room.width, length: layout.room.length };
    const send = () =>
      api<Placed>("/api/v1/room/tables", {
        method: "PUT",
        body: { tables: changes, unplaced, ...(off.length && { off }), ...(room && { room }) },
        keepalive: true,
      });
    const result = await queue.inTurn(send).catch((failure: unknown) => {
      settle([]);
      if (failedWith(failure, "tableNotFound")) queue.afterAll(reload);
      throw failure;
    });
    settle(result.tables);
    if (result.room) changeRoom((data) => ({ ...data, ...result.room, saved: true }));
    const isSaved = ({ id }: TableChange) => result.tables.some((table) => table.id === id);
    if (changes.some(isSaved)) {
      if (!queue.justFailed()) sayUndo(message, result.change_id);
    } else showToast(refusalText({ code: "tableNotFound" }), true);
    if (!isAsSent(result, body, room)) queue.afterAll(reload);
  };
}
