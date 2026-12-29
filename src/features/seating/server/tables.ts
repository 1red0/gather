import { sql, type Kysely } from "kysely";

import { audited } from "@/server/audit";
import type { Database, DB } from "@/server/db";
import type { TableRow } from "@/server/db/types";
import {
  DEFAULT_TABLE_CAPACITY,
  MAX_TABLE_SEATS,
  SINGLE_TABLE_TYPES,
  TABLE_TYPE_ORDER,
  WEDDING_PARTY_TABLE_NUMBER,
  type TableType,
} from "@/shared/domain/enums";
import { tableCreateSchema, type TableCreate, type TableUpdate } from "@/shared/domain/schemas";
import { HttpError, notFound } from "@/server/http";

import { toGuest } from "@/features/guests/server/guest-model";

export interface TableSummary {
  id: number;
  table_number: number;
  name: string | null;
  table_type: TableType;
  capacity: number;
  notes: string | null;
  occupied: number;
  available_seats: number;
}

type Executor = Kysely<Database>;

export async function getTable(db: Executor, id: number): Promise<TableRow> {
  const table = await db.selectFrom("tables").selectAll().where("id", "=", id).executeTakeFirst();
  if (!table) throw notFound("Table");
  return table;
}

export async function tableExists(db: Executor, id: number): Promise<boolean> {
  return Boolean(await db.selectFrom("tables").select("id").where("id", "=", id).executeTakeFirst());
}

/** Orders tables as every list shows them: wedding party, parents, then the rest (TABLE_TYPE_ORDER). */
export const tableTypeOrder = sql<number>`case table_type when 'wedding_party' then ${TABLE_TYPE_ORDER.wedding_party} when 'parents' then ${TABLE_TYPE_ORDER.parents} else ${TABLE_TYPE_ORDER.guests} end`;

/** Seats the guests at a table take: each guest and the children they bring. */
const seatsTaken = sql<number | string | null>`sum(1 + children_count)`;

export async function countSeated(db: Executor, tableId: number): Promise<number> {
  const row = await db
    .selectFrom("guests")
    .select(seatsTaken.as("count"))
    .where("table_id", "=", tableId)
    .executeTakeFirstOrThrow();
  return Number(row.count);
}

async function ensureSingleTableType(db: Executor, type: TableType, excludeId?: number): Promise<void> {
  if (!SINGLE_TABLE_TYPES.includes(type)) return;
  let query = db.selectFrom("tables").select("id").where("table_type", "=", type);
  if (excludeId !== undefined) query = query.where("id", "!=", excludeId);
  if (await query.executeTakeFirst()) {
    const label = type === "parents" ? "parents" : "wedding party";
    throw new HttpError(409, `Only one ${label} table is allowed`);
  }
}

export async function summarizeTables(db: Executor, tables: TableRow[]): Promise<TableSummary[]> {
  if (tables.length === 0) return [];
  const rows = await db
    .selectFrom("guests")
    .select(["table_id", seatsTaken.as("count")])
    .where(
      "table_id",
      "in",
      tables.map((table) => table.id),
    )
    .groupBy("table_id")
    .execute();
  const occupancy = new Map(rows.map((row) => [row.table_id, Number(row.count)]));
  return tables.map((table) => {
    const occupied = occupancy.get(table.id) ?? 0;
    return { ...table, occupied, available_seats: Math.max(0, table.capacity - occupied) };
  });
}

export async function listTables(db: DB, offset: number, limit: number): Promise<TableSummary[]> {
  const tables = await db
    .selectFrom("tables")
    .selectAll()
    .orderBy(tableTypeOrder)
    .orderBy("table_number")
    .orderBy("id")
    .offset(offset)
    .limit(limit)
    .execute();
  return summarizeTables(db, tables);
}

/** Tables with at least one free seat. */
export async function listAvailableTables(db: DB, offset: number, limit: number): Promise<TableSummary[]> {
  const tables = await db
    .selectFrom("tables")
    .selectAll("tables")
    .where((eb) =>
      eb(
        "tables.capacity",
        ">",
        eb
          .selectFrom("guests")
          .select(sql<number>`coalesce(sum(1 + guests.children_count), 0)`.as("count"))
          .whereRef("guests.table_id", "=", "tables.id"),
      ),
    )
    .orderBy(tableTypeOrder)
    .orderBy("tables.table_number")
    .orderBy("tables.id")
    .offset(offset)
    .limit(limit)
    .execute();
  return summarizeTables(db, tables);
}

/** "table 3 (Roses)": how history summaries name a table. */
export const tableLabel = (table: { table_number: number; name: string | null }) =>
  `table ${table.table_number}${table.name ? ` (${table.name})` : ""}`;

/**
 * The number a table gets: always 1 for the wedding party table; otherwise
 * the one asked for, which must be free and not 1, or else the lowest free one.
 */
async function pickTableNumber(
  db: Executor,
  type: TableType,
  wanted: number | null | undefined,
  current: TableRow | null,
): Promise<number> {
  if (type === "wedding_party") {
    if (wanted != null && wanted !== WEDDING_PARTY_TABLE_NUMBER) {
      throw new HttpError(422, `The wedding party table is always table ${WEDDING_PARTY_TABLE_NUMBER}`);
    }
    return WEDDING_PARTY_TABLE_NUMBER;
  }
  let query = db.selectFrom("tables").select("table_number");
  if (current) query = query.where("id", "!=", current.id);
  const taken = new Set((await query.execute()).map((row) => Number(row.table_number)));
  taken.add(WEDDING_PARTY_TABLE_NUMBER);
  const keep = current && current.table_type !== "wedding_party" ? current.table_number : null;
  const number = wanted ?? keep;
  if (number == null) {
    let free = WEDDING_PARTY_TABLE_NUMBER + 1;
    while (taken.has(free)) free++;
    return free;
  }
  if (number === WEDDING_PARTY_TABLE_NUMBER) {
    throw new HttpError(409, `Table ${WEDDING_PARTY_TABLE_NUMBER} is kept for the wedding party table`);
  }
  if (taken.has(number)) throw new HttpError(409, `Table ${number} already exists`);
  return number;
}

/** The couple and godparents: they always sit at the wedding party table. */
const WEDDING_PARTY_GUESTS = ["bride", "groom", "godparent"] as const;

/** The couple and godparents not yet seated at `tableId`, with the seats they need there. */
async function weddingPartyGuests(db: Executor, tableId: number | null) {
  let query = db
    .selectFrom("guests")
    .select(["id", "table_id", "children_count"])
    .where("guest_type", "in", WEDDING_PARTY_GUESTS);
  if (tableId !== null) query = query.where((eb) => eb.or([eb("table_id", "is", null), eb("table_id", "!=", tableId)]));
  const guests = await query.execute();
  return {
    refs: guests.map((guest) => ({ table: "guests" as const, id: guest.id })),
    seats: guests.reduce((sum, guest) => sum + 1 + guest.children_count, 0),
  };
}

/** Seats the couple and godparents at the wedding party table, refusing when they don't fit. */
async function seatWeddingParty(db: Executor, table: TableRow, guestIds: number[], seats: number): Promise<void> {
  if (guestIds.length === 0) return;
  const needed = seats + (await countSeated(db, table.id));
  if (needed > table.capacity) {
    throw new HttpError(409, `The wedding party table needs at least ${needed} seats for the couple and godparents`);
  }
  await db.updateTable("guests").set({ table_id: table.id }).where("id", "in", guestIds).execute();
}

/** Adds a table, inside the caller's transaction. */
export async function addTable(trx: Executor, input: TableCreate): Promise<TableSummary> {
  await ensureSingleTableType(trx, input.table_type);
  // A new wedding party table seats the couple and godparents at once.
  const party = input.table_type === "wedding_party" ? await weddingPartyGuests(trx, null) : { refs: [], seats: 0 };
  return audited(trx, { action: "create", entity: "tables", refs: party.refs }, async () => {
    const table_number = await pickTableNumber(trx, input.table_type, input.table_number, null);
    const table = await trx
      .insertInto("tables")
      .values({ ...input, table_number })
      .returningAll()
      .executeTakeFirstOrThrow();
    await seatWeddingParty(
      trx,
      table,
      party.refs.map((ref) => ref.id),
      party.seats,
    );
    return {
      result: (await summarizeTables(trx, [table]))[0],
      summary: `Added ${tableLabel(table)}`,
      entityId: table.id,
      created: [{ table: "tables", id: table.id }],
    };
  });
}

/**
 * Adds the wedding party table when there is none, with room for the couple and
 * godparents on the list and `newSeats` more; answers whether it had to. It has
 * a history entry of its own, so call it before taking the snapshots of a change
 * that needs the table.
 */
export async function ensureWeddingPartyTable(trx: Executor, newSeats = 0): Promise<boolean> {
  if (await trx.selectFrom("tables").select("id").where("table_type", "=", "wedding_party").executeTakeFirst())
    return false;
  const { seats } = await weddingPartyGuests(trx, null);
  const capacity = Math.min(MAX_TABLE_SEATS, Math.max(DEFAULT_TABLE_CAPACITY.wedding_party, seats + newSeats));
  await addTable(trx, tableCreateSchema.parse({ table_type: "wedding_party", capacity }));
  return true;
}

export const createTable = (db: DB, input: TableCreate): Promise<TableSummary> =>
  db.transaction().execute((trx) => addTable(trx, input));

export async function updateTable(db: DB, id: number, changes: TableUpdate): Promise<TableSummary> {
  return db.transaction().execute(async (trx) => {
    const table = await getTable(trx, id);
    if (changes.table_type === null) throw new HttpError(422, "Table type cannot be null");
    const targetType = changes.table_type ?? table.table_type;
    await ensureSingleTableType(trx, targetType, id);

    // A new type without a seat count brings that type's usual number of seats.
    const capacity =
      changes.capacity ?? (targetType === table.table_type ? table.capacity : DEFAULT_TABLE_CAPACITY[targetType]);
    if (capacity < (await countSeated(trx, id))) {
      throw new HttpError(409, "Table capacity cannot be less than its assigned guest count");
    }
    if (
      table.table_type === "wedding_party" &&
      targetType !== "wedding_party" &&
      (await weddingPartyGuests(trx, null)).refs.length > 0
    ) {
      throw new HttpError(409, "The couple and godparents sit at the wedding party table, so it stays one");
    }
    // Becoming the wedding party table seats the couple and godparents there.
    const party = targetType === "wedding_party" ? await weddingPartyGuests(trx, id) : { refs: [], seats: 0 };

    const table_number = await pickTableNumber(trx, targetType, changes.table_number, table);
    const patch: Partial<TableRow> = { table_type: targetType, capacity, table_number };
    if (changes.name !== undefined) patch.name = changes.name || null;
    if (changes.notes !== undefined) patch.notes = changes.notes;
    return audited(
      trx,
      { action: "update", entity: "tables", refs: [{ table: "tables", id }, ...party.refs] },
      async () => {
        const updated = await trx
          .updateTable("tables")
          .set(patch)
          .where("id", "=", id)
          .returningAll()
          .executeTakeFirstOrThrow();
        await seatWeddingParty(
          trx,
          updated,
          party.refs.map((ref) => ref.id),
          party.seats,
        );
        return { result: (await summarizeTables(trx, [updated]))[0], summary: `Edited ${tableLabel(updated)}` };
      },
    );
  });
}

/** Deletes a table; guests seated there become unassigned. */
export async function deleteTable(db: DB, id: number): Promise<{ ok: true }> {
  await db.transaction().execute(async (trx) => {
    const table = await getTable(trx, id);
    const seated = await trx.selectFrom("guests").select("id").where("table_id", "=", id).execute();
    const refs = [
      { table: "tables" as const, id },
      ...seated.map((guest) => ({ table: "guests" as const, id: guest.id })),
    ];
    await audited(trx, { action: "delete", entity: "tables", refs }, async () => {
      await trx.updateTable("guests").set({ table_id: null }).where("table_id", "=", id).execute();
      await trx.deleteFrom("tables").where("id", "=", id).execute();
      const unseated = seated.length ? `; ${seated.length} guest${seated.length === 1 ? "" : "s"} unseated` : "";
      return { result: undefined, summary: `Deleted ${tableLabel(table)}${unseated}`, entityId: id };
    });
  });
  return { ok: true };
}

export async function listTableGuests(db: DB, tableId: number, offset: number, limit: number) {
  await getTable(db, tableId);
  const rows = await db
    .selectFrom("guests")
    .selectAll()
    .where("table_id", "=", tableId)
    .orderBy("id")
    .offset(offset)
    .limit(limit)
    .execute();
  return rows.map(toGuest);
}
