/**
 * What titles are written in and what the pages look made of, apart from
 * the look. The Save the Date look had both: it keeps its painted paper,
 * while titles are simple everywhere until the couple picks (their wish).
 */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema
    .alterTable("event_details")
    .addColumn("lettering", "text", (col) => col.notNull().defaultTo("simple"))
    .execute();
  await db.schema
    .alterTable("event_details")
    .addColumn("material", "text", (col) => col.notNull().defaultTo("smooth"))
    .execute();
  await db.updateTable("event_details").set({ material: "watercolour" }).where("look", "=", "save-the-date").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("event_details").dropColumn("material").execute();
  await db.schema.alterTable("event_details").dropColumn("lettering").execute();
}
