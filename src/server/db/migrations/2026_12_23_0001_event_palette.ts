/**
 * The wedding's colours: which palette the app, the RSVP pages and the
 * PDFs use. Green is how the app has looked so far.
 */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema
    .alterTable("event_details")
    .addColumn("palette", "text", (col) => col.notNull().defaultTo("green"))
    .execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("event_details").dropColumn("palette").execute();
}
