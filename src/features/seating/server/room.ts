import type { Kysely } from "kysely";

import { audited } from "@/server/audit/record";
import type { Database, DB } from "@/server/db";
import type { RoomFeatureRow, TableRow } from "@/server/db/tables/seating";
import type { RoomFeatureCreate, RoomFeatureUpdate, RoomSize, TablePlacement } from "@/shared/domain/schemas/room";
import { refuse } from "@/shared/errors";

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
    width: room?.width ?? DEFAULT_ROOM.width,
    length: room?.length ?? DEFAULT_ROOM.length,
    saved: Boolean(room),
    features,
  };
}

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

type Placement = TablePlacement["tables"][number];

/** What happened to one table, in the words of the history. */
function placedOne(item: Placement, table: TableRow): string {
  if (item.shape !== undefined && item.shape !== table.plan_shape) return `Changed the shape of ${tableLabel(table)}`;
  const isTurned = item.rotation !== undefined && item.rotation !== (table.plan_rotation ?? 0);
  const isMoved = item.x !== table.plan_x || item.y !== table.plan_y;
  return `${isTurned && !isMoved ? "Turned" : "Moved"} ${tableLabel(table)} on the room plan`;
}

/** Names the one table that was moved, or counts them; those that only got the place they were shown at aren't told. */
function placementSummary(items: Placement[], { tables: asked }: TablePlacement, existing: TableRow[]): string {
  const moved = items.filter(({ id }) => asked.some((one) => one.id === id));
  const [item, ...others] = moved.length > 0 ? moved : items;
  const table = existing.find(({ id }) => id === item?.id);
  if (item && table && others.length === 0) return placedOne(item, table);
  return `Arranged ${others.length + 1} tables on the room plan`;
}

const refTo = <T extends "tables" | "room_plan">(table: T, id: number) => ({ table, id });

/**
 * What a placement changes: the tables asked for, and those nobody placed yet
 * where the plan showed them. A screen that is older than the saved room lays
 * them out for another room, so it only moves what was asked for.
 */
function placementsOf({ tables, unplaced = [], room }: TablePlacement, existing: TableRow[], isSaved: boolean) {
  const byId = new Map(existing.map((table) => [table.id, table]));
  const asked = new Set(tables.map(({ id }) => id));
  const isLoose = ({ id }: Placement) => !asked.has(id) && byId.get(id)?.plan_x === null;
  const isOlder = room !== undefined && isSaved;
  return [...tables.filter(({ id }) => byId.has(id)), ...(isOlder ? [] : unplaced.filter(isLoose))];
}

async function placeTable(trx: Executor, { id, x, y, rotation, shape }: Placement): Promise<void> {
  const patch: Partial<TableRow> = { plan_x: x, plan_y: y };
  if (rotation !== undefined) patch.plan_rotation = rotation;
  if (shape !== undefined) patch.plan_shape = shape;
  await trx.updateTable("tables").set(patch).where("id", "=", id).execute();
}

/** The tables as they are now, and the saved size of the room (null without one). */
type Placed = WithChange<{ tables: TableSummary[]; room: RoomSize | null }>;

/**
 * Moves, turns or reshapes tables on the plan, as one change. Tables deleted
 * meanwhile (by someone else, while the plan was open) are left out. The
 * answer lists every table named in the request that still exists, where it
 * stands now. Refused only when there is none to place.
 */
export async function placeTables(db: DB, input: TablePlacement): Promise<Placed> {
  return tracked(db, async (trx, change) => {
    const named = [...input.tables, ...(input.unplaced ?? [])].map(({ id }) => id);
    const find = () => trx.selectFrom("tables").selectAll().where("id", "in", named).orderBy("id").execute();
    const existing = await find();
    const saved = await findRoom(trx);
    const items = placementsOf(input, existing, saved !== undefined);
    if (items.length === 0) throw refuse(404, "tableNotFound");

    const refs = items.map(({ id }) => refTo("tables", id));
    await audited(trx, { action: "update", entity: "tables", refs, onRecorded: change.record }, async () => {
      // The room's size the tables were laid out in, saved with them.
      const written = input.room && !saved ? await writeRoomSize(trx, input.room) : null;
      for (const item of items) await placeTable(trx, item);
      const summary = placementSummary(items, input, existing);
      return { result: undefined, summary, created: written ? [written.ref] : [] };
    });
    const room = await findRoom(trx);
    return {
      tables: await summarizeTables(trx, await find()),
      room: room ? { width: room.width, length: room.length } : null,
    };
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
  return row;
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
          result: { feature: row },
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
