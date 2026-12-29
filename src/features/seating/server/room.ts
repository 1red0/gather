import type { Kysely } from "kysely";

import { audited } from "@/server/audit/record";
import type { Database, DB } from "@/server/db";
import type { RoomFeatureRow, TableRow } from "@/server/db/tables/seating";
import type { RoomFeatureCreate, RoomFeatureUpdate, RoomSize, TablePlacement } from "@/shared/domain/schemas/room";
import { refuse } from "@/shared/errors";
import { itemAt } from "@/shared/item-at";

import { summarizeTables, tableLabel, type TableSummary } from "./table-summary";

/*
 * The room plan: the room's size, the things in it (dance floor, stage, bar…)
 * and where each table stands. Lengths are metres; positions are centres,
 * measured from the room's top-left corner. Every change is in the history,
 * and each write answers with the id of its history entry so the screen can
 * offer Undo.
 */

type Executor = Kysely<Database>;

/** The room a plan starts with until the couple sets its size. */
export const DEFAULT_ROOM: RoomSize = { width: 20, length: 14 };

export interface RoomPlan extends RoomSize {
  /** False until the couple saves a size (the default room is shown). */
  saved: boolean;
  features: RoomFeatureRow[];
}

/** The result of a change, with its history entry (null when nothing changed). */
export type WithChange<T> = T & { change_id: number | null };

/**
 * Runs a change in a transaction and reports the history entry it recorded:
 * `work` passes `change.record` to audited() as its onRecorded.
 */
async function tracked<T>(
  db: DB,
  work: (trx: Executor, change: { record: (id: number | null) => void }) => Promise<T>,
): Promise<WithChange<T>> {
  return db.transaction().execute(async (trx) => {
    let changeId: number | null = null;
    const result = await work(trx, { record: (id) => (changeId = id ?? changeId) });
    return { ...result, change_id: changeId };
  });
}

async function findRoom(db: Executor) {
  return db.selectFrom("room_plan").selectAll().orderBy("id").limit(1).executeTakeFirst();
}

export async function getRoomPlan(db: Executor): Promise<RoomPlan> {
  const room = await findRoom(db);
  const features = await db.selectFrom("room_features").selectAll().orderBy("id").execute();
  return {
    width: room ? Number(room.width) : DEFAULT_ROOM.width,
    length: room ? Number(room.length) : DEFAULT_ROOM.length,
    saved: Boolean(room),
    features: features.map(toFeature),
  };
}

const toFeature = (row: RoomFeatureRow): RoomFeatureRow => ({
  ...row,
  x: Number(row.x),
  y: Number(row.y),
  width: Number(row.width),
  length: Number(row.length),
  rotation: Number(row.rotation),
});

const metres = (value: number) => `${Number(value.toFixed(2))}`;

/** Saves the room's size (inside the caller's audited change); returns the row it touched or created. */
async function writeRoomSize(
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

export async function saveRoomSize(db: DB, size: RoomSize): Promise<WithChange<RoomPlan>> {
  return tracked(db, async (trx, change) => {
    const room = await findRoom(trx);
    const refs = room ? [{ table: "room_plan" as const, id: room.id }] : [];
    await audited(
      trx,
      { action: room ? "update" : "create", entity: "room_plan", refs, onRecorded: change.record },
      async () => {
        const written = await writeRoomSize(trx, size);
        return {
          result: undefined,
          summary: `Set the room size to ${metres(size.width)} × ${metres(size.length)} m`,
          created: written.created ? [written.ref] : [],
        };
      },
    );
    return getRoomPlan(trx);
  });
}

/**
 * Moves, turns or reshapes tables on the plan, as one change. Tables deleted
 * meanwhile (by someone else, while the plan was open) are left out; the
 * answer lists the ones saved. Refused only when none of them is left.
 */
export async function placeTables(db: DB, input: TablePlacement): Promise<WithChange<{ tables: TableSummary[] }>> {
  return tracked(db, async (trx, change) => {
    const asked = input.tables.map((item) => item.id);
    const existing = await trx.selectFrom("tables").selectAll().where("id", "in", asked).execute();
    const byId = new Map(existing.map((table) => [table.id, table]));
    const items = input.tables.filter((item) => byId.has(item.id));
    if (items.length === 0) throw refuse(404, "tableNotFound");

    const ids = items.map((item) => item.id);
    const first = byId.get(itemAt(ids, 0)) as TableRow;
    const only = items.length === 1 ? items[0] : null;
    const summary = !only
      ? `Arranged ${items.length} tables on the room plan`
      : only.shape !== undefined && only.shape !== first.plan_shape
        ? `Changed the shape of ${tableLabel(first)}`
        : only.rotation !== undefined &&
            only.rotation !== (first.plan_rotation ?? 0) &&
            only.x === first.plan_x &&
            only.y === first.plan_y
          ? `Turned ${tableLabel(first)} on the room plan`
          : `Moved ${tableLabel(first)} on the room plan`;

    const room = input.room ? await findRoom(trx) : undefined;
    const refs = [
      ...ids.map((id) => ({ table: "tables" as const, id })),
      ...(room ? [{ table: "room_plan" as const, id: room.id }] : []),
    ];
    await audited(trx, { action: "update", entity: "tables", refs, onRecorded: change.record }, async () => {
      // The room's size the tables were laid out in, saved with them.
      const written = input.room ? await writeRoomSize(trx, input.room) : null;
      for (const item of items) {
        const patch: Partial<TableRow> = { plan_x: item.x, plan_y: item.y };
        if (item.rotation !== undefined) patch.plan_rotation = item.rotation;
        if (item.shape !== undefined) patch.plan_shape = item.shape;
        await trx.updateTable("tables").set(patch).where("id", "=", item.id).execute();
      }
      return { result: undefined, summary, created: written?.created ? [written.ref] : [] };
    });
    const updated = await trx.selectFrom("tables").selectAll().where("id", "in", ids).orderBy("id").execute();
    return { tables: await summarizeTables(trx, updated) };
  });
}

/** Takes every table off the plan, so they are laid out afresh. */
export async function clearTablePlacements(db: DB): Promise<WithChange<{ ok: true }>> {
  return tracked(db, async (trx, change) => {
    const placed = await trx.selectFrom("tables").select("id").where("plan_x", "is not", null).execute();
    if (placed.length === 0) return { ok: true as const };
    const refs = placed.map((table) => ({ table: "tables" as const, id: table.id }));
    await audited(trx, { action: "update", entity: "tables", refs, onRecorded: change.record }, async () => {
      await trx
        .updateTable("tables")
        .set({ plan_x: null, plan_y: null, plan_rotation: null })
        .where("plan_x", "is not", null)
        .execute();
      return { result: undefined, summary: "Cleared the table positions on the room plan" };
    });
    return { ok: true as const };
  });
}

const featureLabel = (feature: { kind: string; label: string | null }) =>
  `room item ${feature.kind}${feature.label ? ` "${feature.label}"` : ""}`;

async function getFeature(db: Executor, id: number): Promise<RoomFeatureRow> {
  const row = await db.selectFrom("room_features").selectAll().where("id", "=", id).executeTakeFirst();
  if (!row) throw refuse(404, "roomItemNotFound");
  return toFeature(row);
}

export async function addRoomFeature(
  db: DB,
  input: RoomFeatureCreate,
): Promise<WithChange<{ feature: RoomFeatureRow }>> {
  return tracked(db, async (trx, change) => {
    const count = await trx
      .selectFrom("room_features")
      .select((eb) => eb.fn.countAll().as("n"))
      .executeTakeFirstOrThrow();
    if (Number(count.n) >= 200) throw refuse(409, "roomFull");
    return audited(
      trx,
      { action: "create", entity: "room_features", refs: [], onRecorded: change.record },
      async () => {
        const row = await trx
          .insertInto("room_features")
          .values({ ...input, rotation: input.rotation ?? 0 })
          .returningAll()
          .executeTakeFirstOrThrow();
        return {
          result: { feature: toFeature(row) },
          summary: `Added ${featureLabel(row)}`,
          created: [{ table: "room_features", id: row.id }],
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
