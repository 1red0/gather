/**
 * The contact in the privacy notice, once the master account changes it.
 */

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { id }: Ddl): Promise<void> {
  await db.schema
    .createTable("app_texts")
    .addColumn("id", "integer", id)
    .addColumn("name", "text", (col) => col.notNull().unique())
    .addColumn("value", "text", (col) => col.notNull())
    .execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.dropTable("app_texts").execute();
}
