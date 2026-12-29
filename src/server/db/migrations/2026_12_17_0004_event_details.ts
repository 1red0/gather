/**
 * When and where the wedding is: shown on every RSVP link.
 */

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { id }: Ddl): Promise<void> {
  await db.schema
    .createTable("event_details")
    .addColumn("id", "integer", id)
    .addColumn("event_date", "text")
    .addColumn("event_time", "text")
    .addColumn("location_name", "text")
    .addColumn("location_address", "text")
    .addColumn("location_url", "text")
    .execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.dropTable("event_details").ifExists().execute();
}
