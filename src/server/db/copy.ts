import { sql, type Insertable, type Transaction } from "kysely";

import { doNothing } from "@/shared/nothing";

import type { DB } from ".";
import type { DialectName } from "./config";
import { acrossEvents, type AcrossEvents } from "./event-scope";
import { createFirstEvent } from "./first-event";
import { chooseMaster } from "./master";
import type { Database } from "./types";

/**
 * Every table worth keeping, in an order where referenced rows come first.
 * Sessions are left out on purpose: a backup must not carry live logins.
 * Add new tables here when a migration creates them.
 */
export const BACKUP_TABLES = [
  "users",
  "user_identities",
  "events",
  "event_members",
  "tables",
  "venues",
  "attires",
  "decorations",
  "entertainments",
  "photo_videos",
  "other_expenses",
  "payments",
  "attachments",
  "guests",
  "tasks",
  "day_moments",
  "event_details",
  "room_plan",
  "room_features",
  "exchange_rates",
  "app_settings",
  "app_texts",
  "audit_log",
] as const satisfies ReadonlyArray<keyof Database>;

export type BackupTable = (typeof BACKUP_TABLES)[number];

type Row = Record<string, unknown>;

/** SQLite cannot bind booleans or dates; Postgres accepts 0/1 for booleans. */
function plainValue(value: unknown): unknown {
  if (typeof value === "boolean") return value ? 1 : 0;
  return value instanceof Date ? value.getTime() : value;
}

const normalize = (row: Row): Row =>
  Object.fromEntries(Object.entries(row).map(([key, value]) => [key, plainValue(value)]));

export async function countRows(
  db: DB,
  tables: readonly BackupTable[] = BACKUP_TABLES,
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const table of tables) {
    const row = await acrossEvents(db)
      .selectFrom(table)
      .select((eb) => eb.fn.countAll().as("count"))
      .executeTakeFirstOrThrow();
    counts[table] = Number(row.count);
  }
  return counts;
}

/** The rows of every table, read before anything is written, so a failing read never leaves the target half-written. */
interface Source {
  rows: Record<BackupTable, Row[]>;
  /** From before there were several weddings: all of it is the first one's. */
  isOneWedding: boolean;
  /** From before one account managed them all. */
  hasNoMaster: boolean;
}

async function readAll(sourceDb: DB): Promise<Source> {
  const source = acrossEvents(sourceDb);
  // A source on an older schema may lack newer tables; those are copied empty.
  const present = new Set((await source.introspection.getTables()).map((table) => table.name));
  const rows = Object.fromEntries(BACKUP_TABLES.map((table) => [table, []])) as unknown as Source["rows"];
  for (const table of BACKUP_TABLES.filter((name) => present.has(name))) {
    const found: Row[] = await source.selectFrom(table).selectAll().orderBy("id").execute();
    rows[table] = found.map(normalize);
  }
  return {
    rows,
    isOneWedding: !present.has("events"),
    hasNoMaster: !rows.users.some((user) => "master" in user),
  };
}

type Target = Transaction<AcrossEvents>;

async function emptyAll(trx: Target): Promise<void> {
  await trx.updateTable("guests").set({ partner_id: null }).execute();
  for (const table of [...BACKUP_TABLES].reverse()) await trx.deleteFrom(table).execute();
}

async function insertAll(trx: Target, table: BackupTable, rows: Row[]): Promise<void> {
  // They come from the same table of the other database, so they have its columns.
  const values = rows as unknown as Array<Insertable<Database[BackupTable]>>;
  for (let start = 0; start < values.length; start += 200)
    await trx
      .insertInto(table)
      .values(values.slice(start, start + 200))
      .execute();
}

/** Partners reference other guests, so they are linked once every guest exists. */
async function linkPartners(trx: Target, guests: Row[]): Promise<void> {
  for (const { id, partner_id } of guests.filter((guest) => (guest.partner_id ?? null) !== null))
    await trx
      .updateTable("guests")
      .set({ partner_id: Number(partner_id) })
      .where("id", "=", Number(id))
      .execute();
}

/** IDs were inserted explicitly; moves each identity sequence of Postgres past them. */
async function moveSequences(trx: Target): Promise<void> {
  for (const table of BACKUP_TABLES)
    await sql`SELECT setval(pg_get_serial_sequence(${table}, 'id'), COALESCE((SELECT MAX(id) FROM ${sql.table(table)}), 0) + 1, false)`.execute(
      trx,
    );
}

/**
 * Copies every row of BACKUP_TABLES, of every wedding, from one database to another, keeping IDs.
 * Both databases must be on the same schema version. The target tables are
 * emptied first; everything happens in one transaction on the target.
 */
export async function copyAllData(
  sourceDb: DB,
  targetDb: DB,
  targetDialect: DialectName,
  log: (line: string) => void = doNothing,
): Promise<Record<string, number>> {
  const { rows, isOneWedding, hasNoMaster } = await readAll(sourceDb);
  await acrossEvents(targetDb)
    .transaction()
    .execute(async (trx) => {
      await emptyAll(trx);
      for (const table of BACKUP_TABLES) {
        const unlinked =
          table === "guests" ? rows.guests.map((guest) => ({ ...guest, partner_id: null })) : rows[table];
        await insertAll(trx, table, unlinked);
        if (table === "event_members" && isOneWedding) await createFirstEvent(trx);
        if (table === "event_members" && hasNoMaster) await chooseMaster(trx);
        log(`  ${table.padEnd(15)} ${unlinked.length}`);
      }
      await linkPartners(trx, rows.guests);
      if (targetDialect === "postgres") await moveSequences(trx);
    });
  return Object.fromEntries(BACKUP_TABLES.map((table) => [table, rows[table].length]));
}
