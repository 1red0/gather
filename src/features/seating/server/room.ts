import type { Updateable } from "kysely";

import { audited } from "@/server/audit/record";
import type { DB } from "@/server/db";
import type { RoomFeatureRow, TableRow, TablesTable } from "@/server/db/tables/seating";
import type { RoomSize, TablePlacement } from "@/shared/domain/schemas/room";
import { refuse } from "@/shared/errors";

import { movedByResize } from "../model/room/resize";
import { roomFor } from "../model/room/room-size";
import { findRoom, sizeOf, tracked, writeRoomSize, type Executor, type WithChange } from "./room-changes";
import { summarizeTables, tableLabel, type TableSummary } from "./table-summary";

/*
 * The room plan: the room's size, the things in it (dance floor, stage, bar…)
 * and where each table stands. Lengths are metres; positions are centres,
 * measured from the room's top-left corner. Every change is in the history,
 * and each write answers with the id of its history entry so the screen can
 * offer Undo.
 */

/** The room a plan starts with until the couple sets its size. */
export const DEFAULT_ROOM: RoomSize = { width: 20, length: 14 };

export interface RoomPlan extends RoomSize {
  /** False until the couple saves a size (the default room is shown). */
  saved: boolean;
  features: RoomFeatureRow[];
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

const refTo = <T extends "tables" | "room_plan" | "room_features">(table: T, id: number) => ({ table, id });

/** Everything on the plan, as it is saved. */
async function onPlan(trx: Executor) {
  return {
    features: await trx.selectFrom("room_features").selectAll().orderBy("id").execute(),
    tables: await trx.selectFrom("tables").selectAll().where("plan_x", "is not", null).orderBy("id").execute(),
  };
}

/** The room as the plan shows it: before its size is set, one that fits the tables. */
async function shownRoom(trx: Executor): Promise<RoomSize> {
  return roomFor(await getRoomPlan(trx), await trx.selectFrom("tables").selectAll().execute());
}

/** Saves the room's size, and moves what would be outside or away from its wall. */
export async function saveRoomSize(db: DB, size: RoomSize): Promise<WithChange<RoomPlan>> {
  return tracked(db, async (trx, change) => {
    const room = await findRoom(trx);
    const moved = movedByResize(await onPlan(trx), await shownRoom(trx), size);
    const refs = [
      ...(room ? [refTo("room_plan", room.id)] : []),
      ...moved.features.map(({ id }) => refTo("room_features", id)),
      ...moved.tables.map(({ id }) => refTo("tables", id)),
    ];
    await audited(
      trx,
      { action: room ? "update" : "create", entity: "room_plan", refs, onRecorded: change.record },
      async () => {
        const written = await writeRoomSize(trx, size);
        for (const { id, x, y } of moved.features)
          await trx.updateTable("room_features").set({ x, y }).where("id", "=", id).execute();
        for (const one of moved.tables) await placeTable(trx, one);
        return {
          result: undefined,
          summary: `Set the room size to ${metres(size.width)} × ${metres(size.length)} m`,
          entityId: written.ref.id,
          created: written.created ? [written.ref] : [],
        };
      },
    );
    return getRoomPlan(trx);
  });
}

type Placement = TablePlacement["tables"][number];

/** Whether a placement locks or unlocks a table: nothing else changes with it. */
const changesLock = ({ locked }: Placement, table: TableRow) =>
  locked !== undefined && locked !== Boolean(table.plan_locked);

/** What happened to one table, in the words of the history. */
function placedOne(item: Placement, table: TableRow): string {
  if (item.shape !== undefined && item.shape !== table.plan_shape) return `Changed the shape of ${tableLabel(table)}`;
  const onPlan = `${tableLabel(table)} on the room plan`;
  if (changesLock(item, table)) return `${item.locked ? "Locked" : "Unlocked"} ${onPlan}`;
  const isTurned = item.rotation !== undefined && item.rotation !== (table.plan_rotation ?? 0);
  const isMoved = item.x !== table.plan_x || item.y !== table.plan_y;
  return `${isTurned && !isMoved ? "Turned" : "Moved"} ${onPlan}`;
}

/** Names the one table that was moved, or counts them; those that only got the place they were shown at aren't told. */
function placementSummary(items: Placement[], { tables: asked }: TablePlacement, existing: TableRow[]): string {
  const moved = items.filter(({ id }) => asked.some((one) => one.id === id));
  const [item, ...others] = moved.length > 0 ? moved : items;
  const table = existing.find(({ id }) => id === item?.id);
  if (item && table && others.length === 0) return placedOne(item, table);
  return `Arranged ${others.length + 1} tables on the room plan`;
}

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

/** Tables this takes off the plan, unless they are placed in the same change. */
const takenOff = ({ tables, off = [] }: TablePlacement, existing: TableRow[]): number[] =>
  existing
    .filter(({ id, plan_x }) => plan_x !== null && off.includes(id) && !tables.some((one) => one.id === id))
    .map(({ id }) => id);

const OFF_THE_PLAN = { plan_x: null, plan_y: null, plan_rotation: null, plan_locked: 0 } as const;

async function placeTable(trx: Executor, { id, x, y, rotation, shape, locked }: Placement): Promise<void> {
  const patch: Updateable<TablesTable> = { plan_x: x, plan_y: y };
  if (rotation !== undefined) patch.plan_rotation = rotation;
  if (shape !== undefined) patch.plan_shape = shape;
  if (locked !== undefined) patch.plan_locked = locked ? 1 : 0;
  await trx.updateTable("tables").set(patch).where("id", "=", id).execute();
}

/** The tables as they are now, and the saved size of the room (null without one). */
type Placed = WithChange<{ tables: TableSummary[]; room: RoomSize | null }>;

/**
 * Moves, turns, reshapes or locks tables on the plan, as one change. Tables deleted
 * meanwhile (by someone else, while the plan was open) are left out. The
 * answer lists every table named in the request that still exists, where it
 * stands now. Refused only when there is none to place.
 */
export async function placeTables(db: DB, input: TablePlacement): Promise<Placed> {
  return tracked(db, async (trx, change) => {
    const named = [...input.tables, ...(input.unplaced ?? [])].map(({ id }) => id).concat(input.off ?? []);
    const find = () => trx.selectFrom("tables").selectAll().where("id", "in", named).orderBy("id").execute();
    const existing = await find();
    const saved = await findRoom(trx);
    const items = placementsOf(input, existing, saved !== undefined);
    if (items.length === 0) throw refuse(404, "tableNotFound");

    const off = takenOff(input, existing);
    const refs = [...items.map(({ id }) => id), ...off].map((id) => refTo("tables", id));
    await audited(trx, { action: "update", entity: "tables", refs, onRecorded: change.record }, async () => {
      // The room's size the tables were laid out in, saved with them.
      const written = input.room && !saved ? await writeRoomSize(trx, input.room) : null;
      for (const item of items) await placeTable(trx, item);
      if (off.length) await trx.updateTable("tables").set(OFF_THE_PLAN).where("id", "in", off).execute();
      const summary = placementSummary(items, input, existing);
      return { result: undefined, summary, created: written ? [written.ref] : [] };
    });
    return { tables: await summarizeTables(trx, await find()), room: sizeOf(await findRoom(trx)) };
  });
}

/** Takes every table off the plan, so they are laid out afresh. */
export async function clearTablePlacements(db: DB): Promise<WithChange<{ ok: true }>> {
  return tracked(db, async (trx, change) => {
    const placed = await trx.selectFrom("tables").select("id").where("plan_x", "is not", null).execute();
    if (placed.length === 0) return { ok: true as const };
    const refs = placed.map((table) => ({ table: "tables" as const, id: table.id }));
    await audited(trx, { action: "update", entity: "tables", refs, onRecorded: change.record }, async () => {
      await trx.updateTable("tables").set(OFF_THE_PLAN).where("plan_x", "is not", null).execute();
      return { result: undefined, summary: "Cleared the table positions on the room plan" };
    });
    return { ok: true as const };
  });
}
