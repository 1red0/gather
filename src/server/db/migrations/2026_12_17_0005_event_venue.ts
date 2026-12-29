/**
 * The event's location is one of the venues; venues get a map link.
 */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("venues").addColumn("map_url", "text").execute();
  await db.schema
    .alterTable("event_details")
    .addColumn("venue_id", "integer", (col) => col.references("venues.id").onDelete("set null"))
    .execute();
  for (const column of ["location_name", "location_address", "location_url"]) {
    await db.schema.alterTable("event_details").dropColumn(column).execute();
  }
}

export async function down(db: AnyDb): Promise<void> {
  for (const column of ["location_name", "location_address", "location_url"]) {
    await db.schema.alterTable("event_details").addColumn(column, "text").execute();
  }
  await db.schema.alterTable("event_details").dropColumn("venue_id").execute();
  await db.schema.alterTable("venues").dropColumn("map_url").execute();
}
