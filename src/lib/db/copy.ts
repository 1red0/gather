import { sql } from "kysely";

import type { DB } from "./index";
import type { DialectName } from "./config";
import { acrossEvents } from "./event-scope";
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

/** SQLite cannot bind booleans; Postgres accepts 0/1 for booleans. */
function normalize(row: Row): Row {
  const out: Row = {};
  for (const [key, value] of Object.entries(row)) {
    out[key] = typeof value === "boolean" ? (value ? 1 : 0) : value instanceof Date ? value.getTime() : value;
  }
  return out;
}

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

/**
 * Copies every row of BACKUP_TABLES, of every wedding, from one database to another, keeping IDs.
 * Both databases must be on the same schema version. The target tables are
 * emptied first; everything happens in one transaction on the target.
 */
export async function copyAllData(
  sourceDb: DB,
  targetDb: DB,
  targetDialect: DialectName,
  log: (line: string) => void = () => {},
): Promise<Record<string, number>> {
  const [source, target] = [acrossEvents(sourceDb), acrossEvents(targetDb)];
  // Read everything first so a failing read never leaves the target half-written.
  // A source on an older schema may lack newer tables; those are copied empty.
  const present = new Set((await source.introspection.getTables()).map((table) => table.name));
  const data = new Map<BackupTable, Row[]>();
  for (const table of BACKUP_TABLES) {
    const rows = present.has(table)
      ? ((await source.selectFrom(table).selectAll().orderBy("id").execute()) as Row[])
      : [];
    data.set(table, rows.map(normalize));
  }

  const counts: Record<string, number> = {};
  await target.transaction().execute(async (trx) => {
    await trx.updateTable("guests").set({ partner_id: null }).execute();
    for (const table of [...BACKUP_TABLES].reverse()) {
      await trx.deleteFrom(table).execute();
    }
    for (const table of BACKUP_TABLES) {
      const rows = data.get(table)!;
      // Partners reference other guests, so link them once every guest exists.
      const insertRows = table === "guests" ? rows.map((row) => ({ ...row, partner_id: null })) : rows;
      for (let index = 0; index < insertRows.length; index += 200) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const chunk = insertRows.slice(index, index + 200) as any;
        await trx.insertInto(table).values(chunk).execute();
      }
      // A source from before there were several weddings: all of it is the first one's.
      if (table === "event_members" && !present.has("events")) await createFirstEvent(trx);
      // Or from before one account managed them all.
      if (table === "event_members" && !data.get("users")!.some((user) => "master" in user)) await chooseMaster(trx);
      counts[table] = rows.length;
      log(`  ${table.padEnd(15)} ${rows.length}`);
    }
    for (const guest of data.get("guests")!) {
      if (guest.partner_id !== null && guest.partner_id !== undefined) {
        await trx
          .updateTable("guests")
          .set({ partner_id: Number(guest.partner_id) })
          .where("id", "=", Number(guest.id))
          .execute();
      }
    }
    if (targetDialect === "postgres") {
      // IDs were inserted explicitly; move each identity sequence past them.
      for (const table of BACKUP_TABLES) {
        await sql`SELECT setval(pg_get_serial_sequence(${table}, 'id'), COALESCE((SELECT MAX(id) FROM ${sql.table(table)}), 0) + 1, false)`.execute(
          trx,
        );
      }
    }
  });
  return counts;
}
