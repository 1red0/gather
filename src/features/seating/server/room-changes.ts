import type { Kysely } from "kysely";

import type { Database, DB } from "@/server/db";
import type { RoomSize } from "@/shared/domain/schemas/room";

/** What every change to the room plan needs: its history entry, and the room's saved size. */
export type Executor = Kysely<Database>;

/** The result of a change, with its history entry (null when nothing changed). */
export type WithChange<T> = T & { change_id: number | null };

/**
 * Runs a change in a transaction and reports the history entry it recorded:
 * `work` passes `change.record` to audited() as its onRecorded.
 */
export async function tracked<T>(
  db: DB,
  work: (trx: Executor, change: { record: (id: number | null) => void }) => Promise<T>,
): Promise<WithChange<T>> {
  return db.transaction().execute(async (trx) => {
    let changeId: number | null = null;
    const result = await work(trx, { record: (id) => (changeId = id ?? changeId) });
    return { ...result, change_id: changeId };
  });
}

export async function findRoom(db: Executor) {
  return db.selectFrom("room_plan").selectAll().orderBy("id").limit(1).executeTakeFirst();
}

/** Saves the room's size (inside the caller's audited change); returns the row it touched or created. */
export async function writeRoomSize(
  trx: Executor,
  size: RoomSize,
): Promise<{ ref: { table: "room_plan"; id: number }; created: boolean }> {
  const room = await findRoom(trx);
  if (room) {
    await trx
      .updateTable("room_plan")
      .set({ width: size.width, length: size.length })
      .where("id", "=", room.id)
      .execute();
    return { ref: { table: "room_plan", id: room.id }, created: false };
  }
  const row = await trx
    .insertInto("room_plan")
    .values({ width: size.width, length: size.length })
    .returning("id")
    .executeTakeFirstOrThrow();
  return { ref: { table: "room_plan", id: row.id }, created: true };
}

/** The room's saved size, as the API answers it; null without one. */
export const sizeOf = (room: RoomSize | undefined): RoomSize | null =>
  room ? { width: room.width, length: room.length } : null;
