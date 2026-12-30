import { type Kysely, sql } from "kysely";

import { MAX_TABLE_SEATS, type TableType } from "@/shared/domain/enums";
import { refuse } from "@/shared/errors";

import type { Database } from ".";

type Executor = Kysely<Database>;

/** Seats a group of guests takes: each guest and the children they bring. Who isn't coming takes none. */
export const seatsTaken = sql<
  number | string
>`coalesce(sum(case when rsvp_status = 'no' then 0 else 1 + children_count end), 0)`;

/** How many chairs are taken at each table with guests, by the table's id. */
export async function peopleAt(db: Executor): Promise<Map<number | null, number>> {
  const rows = await db
    .selectFrom("guests")
    .select(["table_id", seatsTaken.as("people")])
    .where("table_id", "is not", null)
    .groupBy("table_id")
    .execute();
  return new Map(rows.map((row) => [row.table_id, Number(row.people)]));
}

interface Occupancy {
  id: number;
  number: number;
  type: TableType;
  capacity: number;
  people: number;
}

/** How many sit at each table. */
async function occupancies(db: Executor): Promise<Occupancy[]> {
  const tables = await db
    .selectFrom("tables")
    .select(["id", "table_number", "table_type", "capacity"])
    .orderBy("id")
    .execute();
  const people = await peopleAt(db);
  return tables.map(({ id, table_number: number, table_type: type, capacity }) => ({
    id,
    number,
    type,
    capacity,
    people: people.get(id) ?? 0,
  }));
}

/** People without a chair. The couple and godparents have nowhere else to go, so their table is only as large as a table can be. */
const withoutChair = ({ type, capacity, people }: Occupancy): number =>
  type === "wedding_party" && capacity === MAX_TABLE_SEATS ? 0 : Math.max(0, people - capacity);

/** The first table with more people without a chair than before; one that wasn't there before is as it was left. */
function worse(before: Occupancy[], after: Occupancy[]): Occupancy[] {
  const was = new Map(before.map((table) => [table.id, withoutChair(table)]));
  return after.filter((table) => withoutChair(table) > (was.get(table.id) ?? Number.POSITIVE_INFINITY));
}

/** Holds the tables that got more people until the transaction ends, so two people can't both give away the last chair. */
async function hold(trx: Executor, before: Occupancy[], after: Occupancy[]): Promise<void> {
  const was = new Map(before.map(({ id, people }) => [id, people]));
  for (const { id, people, capacity } of after)
    if (people > (was.get(id) ?? people))
      await trx.updateTable("tables").set({ capacity }).where("id", "=", id).execute();
}

/**
 * Runs a change inside the caller's transaction and refuses it when it leaves
 * more people at a table than it has chairs. What was too many already can stay.
 */
export async function withSeatsFor<T>(trx: Executor, work: () => Promise<T>): Promise<T> {
  const before = await occupancies(trx);
  const result = await work();
  await hold(trx, before, await occupancies(trx));
  const [full] = worse(before, await occupancies(trx));
  if (full) throw refuse(409, "tableFull", { number: full.number, people: full.people, seats: full.capacity });
  return result;
}
