import { audited } from "@/server/audit/record";
import type { DB } from "@/server/db";
import type { RoomFeatureRow } from "@/server/db/tables/seating";
import type { RoomFeatureCreate, RoomFeatureUpdate, RoomSize } from "@/shared/domain/schemas/room";
import { refuse } from "@/shared/errors";

import { findRoom, sizeOf, tracked, writeRoomSize, type Executor, type WithChange } from "./room-changes";

/* The things in the room besides the tables: the dance floor, the stage, the bar and so on. */

const featureLabel = (feature: { kind: string; label: string | null }) =>
  `room item ${feature.kind}${feature.label ? ` "${feature.label}"` : ""}`;

async function getFeature(db: Executor, id: number): Promise<RoomFeatureRow> {
  const row = await db.selectFrom("room_features").selectAll().where("id", "=", id).executeTakeFirst();
  if (!row) throw refuse(404, "roomItemNotFound");
  return row;
}

/** Adds an item, and saves the size of the room it was put in when none is saved yet. */
export async function addRoomFeature(
  db: DB,
  { room, ...input }: RoomFeatureCreate,
): Promise<WithChange<{ feature: RoomFeatureRow; room: RoomSize | null }>> {
  return tracked(db, async (trx, change) => {
    const count = await trx
      .selectFrom("room_features")
      .select((eb) => eb.fn.countAll().as("n"))
      .executeTakeFirstOrThrow();
    if (Number(count.n) >= 200) throw refuse(409, "roomFull");
    const saved = await findRoom(trx);
    return audited(
      trx,
      { action: "create", entity: "room_features", refs: [], onRecorded: change.record },
      async () => {
        // The room it was put in: another size later would move it away from its wall.
        const written = room && !saved ? await writeRoomSize(trx, room) : null;
        const row = await trx
          .insertInto("room_features")
          .values({ ...input, rotation: input.rotation ?? 0 })
          .returningAll()
          .executeTakeFirstOrThrow();
        return {
          result: { feature: row, room: sizeOf(await findRoom(trx)) },
          summary: `Added ${featureLabel(row)}`,
          created: [{ table: "room_features", id: row.id }, ...(written ? [written.ref] : [])],
        };
      },
    );
  });
}

export async function updateRoomFeature(
  db: DB,
  id: number,
  changes: RoomFeatureUpdate,
): Promise<WithChange<{ feature: RoomFeatureRow }>> {
  return tracked(db, async (trx, change) => {
    const current = await getFeature(trx, id);
    const patch: Partial<RoomFeatureRow> = {};
    for (const key of ["kind", "label", "x", "y", "width", "length", "rotation"] as const) {
      if (changes[key] !== undefined) Object.assign(patch, { [key]: changes[key] });
    }
    const movedOnly = Object.keys(patch).every((key) => key === "x" || key === "y");
    return audited(
      trx,
      { action: "update", entity: "room_features", refs: [{ table: "room_features", id }], onRecorded: change.record },
      async () => {
        if (Object.keys(patch).length) await trx.updateTable("room_features").set(patch).where("id", "=", id).execute();
        const feature = await getFeature(trx, id);
        return { result: { feature }, summary: `${movedOnly ? "Moved" : "Edited"} ${featureLabel(current)}` };
      },
    );
  });
}

export async function deleteRoomFeature(db: DB, id: number): Promise<WithChange<{ ok: true }>> {
  return tracked(db, async (trx, change) => {
    const current = await getFeature(trx, id);
    return audited(
      trx,
      { action: "delete", entity: "room_features", refs: [{ table: "room_features", id }], onRecorded: change.record },
      async () => {
        await trx.deleteFrom("room_features").where("id", "=", id).execute();
        return { result: { ok: true as const }, summary: `Deleted ${featureLabel(current)}`, entityId: id };
      },
    );
  });
}
