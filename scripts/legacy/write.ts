/** Writes the converted rows into the open wedding, all of them or none. */
import { sql } from "kysely";

import type { DB } from "@/server/db";
import type { DialectName } from "@/server/db/config";

import type { LegacyData } from "./convert";

/** Tables before the guests who sit at them. */
const INSERT_ORDER = [
  "tables",
  "venues",
  "attires",
  "decorations",
  "entertainments",
  "photo_videos",
  "guests",
] as const satisfies ReadonlyArray<keyof LegacyData>;
type TableName = (typeof INSERT_ORDER)[number];

/** Rows in one insert, to stay under the databases' limit of parameters. */
const CHUNK = 200;

async function countRows(db: DB): Promise<number> {
  let total = 0;
  for (const table of INSERT_ORDER) {
    const { count } = await db
      .selectFrom(table)
      .select((eb) => eb.fn.countAll().as("count"))
      .executeTakeFirstOrThrow();
    total += Number(count);
  }
  return total;
}

async function emptyTables(db: DB): Promise<void> {
  await db.updateTable("guests").set({ partner_id: null }).execute();
  for (const table of [...INSERT_ORDER].reverse()) await db.deleteFrom(table).execute();
}

async function insertRows<T extends TableName>(db: DB, table: T, rows: LegacyData[T]): Promise<void> {
  for (let first = 0; first < rows.length; first += CHUNK)
    await db
      .insertInto<TableName>(table)
      .values(rows.slice(first, first + CHUNK))
      .execute();
}

/** Partners point at each other, so they are linked once every guest exists. */
async function insertGuests(db: DB, guests: LegacyData["guests"]): Promise<void> {
  await insertRows(
    db,
    "guests",
    guests.map((guest) => ({ ...guest, partner_id: null })),
  );
  for (const { id, partner_id } of guests)
    if (partner_id !== null) await db.updateTable("guests").set({ partner_id }).where("id", "=", id).execute();
}

/** The rows kept their ids; new ones must come after them. SQLite does that by itself. */
async function moveSequences(db: DB): Promise<void> {
  for (const table of INSERT_ORDER)
    await sql`SELECT setval(pg_get_serial_sequence(${table}, 'id'), COALESCE((SELECT MAX(id) FROM ${sql.table(table)}), 0) + 1, false)`.execute(
      db,
    );
}

/** Refuses when there is data already, unless `replace` says to empty the tables first. */
export async function writeLegacy(
  db: DB,
  data: LegacyData,
  { replace, dialect }: { replace: boolean; dialect: DialectName },
): Promise<void> {
  const existing = replace ? 0 : await countRows(db);
  if (existing > 0)
    throw new Error(`The target database already has ${existing} rows. Re-run with --replace to empty it first.`);
  await db.transaction().execute(async (trx) => {
    if (replace) await emptyTables(trx);
    for (const table of INSERT_ORDER) if (table !== "guests") await insertRows(trx, table, data[table]);
    await insertGuests(trx, data.guests);
    if (dialect === "postgres") await moveSequences(trx);
  });
}
