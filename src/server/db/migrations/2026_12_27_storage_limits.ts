/**
 * How much receipts may take, once the master account changes it: a wedding's, and all of them together.
 */

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { id }: Ddl): Promise<void> {
  await db.schema.alterTable("events").addColumn("storage_limit_mb", "integer").execute();
  await db.schema
    .createTable("app_settings")
    .addColumn("id", "integer", id)
    .addColumn("name", "text", (col) => col.notNull().unique())
    .addColumn("value", "integer", (col) => col.notNull())
    .execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.dropTable("app_settings").execute();
  await db.schema.alterTable("events").dropColumn("storage_limit_mb").execute();
}
