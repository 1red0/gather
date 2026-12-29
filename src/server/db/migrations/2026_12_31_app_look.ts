/**
 * How the app is decorated: vines, leaves, growing numbers.
 */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema
    .alterTable("event_details")
    .addColumn("look", "text", (col) => col.notNull().defaultTo("vine-numbers"))
    .execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("event_details").dropColumn("look").execute();
}
