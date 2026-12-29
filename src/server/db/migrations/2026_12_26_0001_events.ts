/**
 * Several weddings in one database: each has members with a role of their
 * own, and every planning row says which wedding it belongs to. All there
 * is so far goes to the first one. The columns default to it, so the
 * release before this one keeps working on the same database (while the
 * new one is deployed, or if it has to come back); this release always
 * gives the wedding itself (event-scope.ts).
 */

import { sql } from "kysely";

import { FIRST_EVENT_ID, createFirstEvent } from "../first-event";
import type { AnyDb, Ddl } from "./ddl";

/** The planning tables there were when weddings came. */
const TABLES_OF_AN_EVENT = [
  "tables",
  "guests",
  "venues",
  "attires",
  "decorations",
  "entertainments",
  "photo_videos",
  "other_expenses",
  "payments",
  "attachments",
  "tasks",
  "event_details",
  "room_plan",
  "room_features",
  "audit_log",
] as const;

/** Indexes that allow one such row: [name, table, column, value]. */
const ONE_PER_EVENT = [
  ["uq_tables_single_parents", "tables", "table_type", "parents"],
  ["uq_tables_single_wedding_party", "tables", "table_type", "wedding_party"],
  ["uq_guests_single_bride", "guests", "guest_type", "bride"],
  ["uq_guests_single_groom", "guests", "guest_type", "groom"],
] as const;

async function createEvents(db: AnyDb, { id }: Ddl): Promise<void> {
  await db.schema
    .createTable("events")
    .addColumn("id", "integer", id)
    .addColumn("name", "text", (col) => col.notNull())
    .addColumn("created_by", "integer", (col) => col.references("users.id").onDelete("set null"))
    .addColumn("created_at", "bigint", (col) => col.notNull())
    .execute();
}

async function createMembers(db: AnyDb, { id }: Ddl): Promise<void> {
  await db.schema
    .createTable("event_members")
    .addColumn("id", "integer", id)
    .addColumn("event_id", "integer", (col) => col.notNull().references("events.id").onDelete("cascade"))
    .addColumn("user_id", "integer", (col) => col.notNull().references("users.id").onDelete("cascade"))
    .addColumn("role", "text", (col) => col.notNull())
    .addColumn("receipts", "text", (col) => col.notNull().defaultTo("none"))
    .addColumn("created_at", "bigint", (col) => col.notNull())
    .execute();
  await db.schema
    .createIndex("uq_event_members")
    .on("event_members")
    .columns(["user_id", "event_id"])
    .unique()
    .execute();
  await db.schema.createIndex("ix_event_members_event_id").on("event_members").column("event_id").execute();
}

/** All there is so far goes to the first wedding. */
async function fillFirstEvent(db: AnyDb, { dialect }: Ddl): Promise<void> {
  await createFirstEvent(db);
  if (dialect === "postgres") {
    await sql`SELECT setval(pg_get_serial_sequence('events', 'id'), ${sql.lit(FIRST_EVENT_ID)})`.execute(db);
  }
}

/** A session remembers which wedding is open. */
async function addOpenWedding(db: AnyDb): Promise<void> {
  await db.schema
    .alterTable("sessions")
    .addColumn("event_id", "integer", (col) => col.references("events.id").onDelete("set null"))
    .execute();
}

async function addWeddingToRows(db: AnyDb, { dialect }: Ddl): Promise<void> {
  for (const table of TABLES_OF_AN_EVENT) {
    await db.schema
      .alterTable(table)
      .addColumn("event_id", "integer", (col) => {
        const filled = col.notNull().defaultTo(FIRST_EVENT_ID);
        // SQLite can't add a column that has both a reference and a default.
        return dialect === "postgres" ? filled.references("events.id") : filled;
      })
      .execute();
    await db.schema.createIndex(`ix_${table}_event_id`).on(table).column("event_id").execute();
  }
}

/** One couple, wedding party table and parents' table per wedding. */
async function limitPerWedding(db: AnyDb): Promise<void> {
  for (const [index, table, column, value] of ONE_PER_EVENT) {
    await db.schema.dropIndex(index).execute();
    await sql`CREATE UNIQUE INDEX ${sql.ref(index)} ON ${sql.table(table)} (event_id) WHERE ${sql.ref(column)} = ${sql.lit(value)}`.execute(
      db,
    );
  }
}

export async function up(db: AnyDb, ddl: Ddl): Promise<void> {
  await createEvents(db, ddl);
  await createMembers(db, ddl);
  await fillFirstEvent(db, ddl);
  await addOpenWedding(db);
  await addWeddingToRows(db, ddl);
  await limitPerWedding(db);
}

// Only while there is one wedding: the old indexes don't take two brides.
export async function down(db: AnyDb): Promise<void> {
  for (const [index, table, column, value] of ONE_PER_EVENT) {
    await db.schema.dropIndex(index).execute();
    await sql`CREATE UNIQUE INDEX ${sql.ref(index)} ON ${sql.table(table)} (${sql.ref(column)}) WHERE ${sql.ref(column)} = ${sql.lit(value)}`.execute(
      db,
    );
  }
  for (const table of TABLES_OF_AN_EVENT) {
    await db.schema.dropIndex(`ix_${table}_event_id`).execute();
    await db.schema.alterTable(table).dropColumn("event_id").execute();
  }
  await db.schema.alterTable("sessions").dropColumn("event_id").execute();
  await db.schema.dropTable("event_members").execute();
  await db.schema.dropTable("events").execute();
}
