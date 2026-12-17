import { sql, type Kysely } from "kysely";

import { audited } from "@/lib/audit";
import type { Database, DB } from "@/lib/db";
import type { TableRow } from "@/lib/db/types";
import { SINGLE_TABLE_TYPES, TABLE_CAPACITY, type TableType } from "@/lib/domain/enums";
import type { TableCreate, TableUpdate } from "@/lib/domain/schemas";
import { HttpError, notFound } from "@/lib/http";

import { toGuest } from "./guest-model";

export interface TableSummary {
  id: number;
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
  const tables = await db.selectFrom("tables").selectAll().orderBy("id").offset(offset).limit(limit).execute();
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
    .orderBy("tables.id")
    .offset(offset)
    .limit(limit)
    .execute();
  return summarizeTables(db, tables);
}

const tableLabel = (table: { id: number; name: string | null }) => `table ${table.id}${table.name ? ` (${table.name})` : ""}`;

export async function createTable(db: DB, input: TableCreate): Promise<TableSummary> {
  return db.transaction().execute(async (trx) => {
    await ensureSingleTableType(trx, input.table_type);
    return audited(trx, { action: "create", entity: "tables", refs: [] }, async () => {
      const table = await trx.insertInto("tables").values(input).returningAll().executeTakeFirstOrThrow();
      return {
        result: (await summarizeTables(trx, [table]))[0],
        summary: `Added ${tableLabel(table)}`,
        created: [{ table: "tables", id: table.id }],
      };
    });
  });
}

export async function updateTable(db: DB, id: number, changes: TableUpdate): Promise<TableSummary> {
  return db.transaction().execute(async (trx) => {
    const table = await getTable(trx, id);
    if (changes.table_type === null) throw new HttpError(422, "Table type cannot be null");
    const targetType = changes.table_type ?? table.table_type;
    await ensureSingleTableType(trx, targetType, id);

    const expectedCapacity = TABLE_CAPACITY[targetType];
    if (changes.capacity != null && changes.capacity !== expectedCapacity) {
      throw new HttpError(422, `${targetType} tables have a fixed capacity of ${expectedCapacity}`);
    }
    if (expectedCapacity < (await countSeated(trx, id))) {
      throw new HttpError(409, "Table capacity cannot be less than its assigned guest count");
    }

    const patch: Partial<TableRow> = { table_type: targetType, capacity: expectedCapacity };
    if (changes.name !== undefined) patch.name = changes.name || null;
    if (changes.notes !== undefined) patch.notes = changes.notes;
    return audited(trx, { action: "update", entity: "tables", refs: [{ table: "tables", id }] }, async () => {
      const updated = await trx.updateTable("tables").set(patch).where("id", "=", id).returningAll().executeTakeFirstOrThrow();
      return { result: (await summarizeTables(trx, [updated]))[0], summary: `Edited ${tableLabel(updated)}` };
    });
  });
}

/** Deletes a table; guests seated there become unassigned. */
export async function deleteTable(db: DB, id: number): Promise<{ ok: true }> {
  await db.transaction().execute(async (trx) => {
    const table = await getTable(trx, id);
    const seated = await trx.selectFrom("guests").select("id").where("table_id", "=", id).execute();
    const refs = [{ table: "tables" as const, id }, ...seated.map((guest) => ({ table: "guests" as const, id: guest.id }))];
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
