import { type Kysely, sql } from "kysely";

import { toGuest } from "@/features/guests/server/guest-model";
import type { Database, DB } from "@/server/db";
import type { TableRow } from "@/server/db/tables/seating";
import { TABLE_TYPE_ORDER, type TableType } from "@/shared/domain/enums";
import { refuse } from "@/shared/errors";

export interface TableSummary {
  id: number;
  table_number: number;
  name: string | null;
  table_type: TableType;
  capacity: number;
  notes: string | null;
  plan_locked: boolean;
  occupied: number;
  available_seats: number;
}

export type Executor = Kysely<Database>;

export async function getTable(db: Executor, id: number): Promise<TableRow> {
  const table = await db.selectFrom("tables").selectAll().where("id", "=", id).executeTakeFirst();
  if (!table) throw refuse(404, "tableNotFound");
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
    return {
      ...table,
      plan_locked: Boolean(table.plan_locked),
      occupied,
      available_seats: Math.max(0, table.capacity - occupied),
    };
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
