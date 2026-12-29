/**
 * Links that let someone into a wedding, once.
 */

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { id }: Ddl): Promise<void> {
  await db.schema
    .createTable("event_invites")
    .addColumn("id", "integer", id)
    .addColumn("event_id", "integer", (col) => col.notNull().references("events.id").onDelete("cascade"))
    .addColumn("token_hash", "text", (col) => col.notNull().unique())
    .addColumn("role", "text", (col) => col.notNull())
    .addColumn("receipts", "text", (col) => col.notNull())
    .addColumn("created_by", "integer", (col) => col.notNull().references("users.id").onDelete("cascade"))
    .addColumn("created_at", "bigint", (col) => col.notNull())
    .addColumn("expires_at", "bigint", (col) => col.notNull())
    .execute();
  await db.schema.createIndex("ix_event_invites_event_id").on("event_invites").column("event_id").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.dropTable("event_invites").execute();
}
