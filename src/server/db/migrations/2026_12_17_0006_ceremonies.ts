/**
 * Venues get a type (restaurant, church, City Hall); the event gets a
 * church and a City Hall ceremony, and guests say which ones they attend.
 */

import { sql } from "kysely";

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { booleanType, yes, no }: Ddl): Promise<void> {
  await db.schema
    .alterTable("venues")
    .addColumn("venue_type", "text", (col) => col.notNull().defaultTo("restaurant"))
    .execute();
  for (const ceremony of ["church", "city_hall"]) {
    await db.schema
      .alterTable("event_details")
      .addColumn(`${ceremony}_venue_id`, "integer", (col) => col.references("venues.id").onDelete("set null"))
      .execute();
    await db.schema.alterTable("event_details").addColumn(`${ceremony}_date`, "text").execute();
    await db.schema.alterTable("event_details").addColumn(`${ceremony}_time`, "text").execute();
    await db.schema
      .alterTable("guests")
      .addColumn(`attends_${ceremony}`, booleanType, (col) => col.notNull().defaultTo(no))
      .execute();
  }
  // The couple and the godparents are at both ceremonies.
  await sql`UPDATE guests SET attends_church = ${yes}, attends_city_hall = ${yes} WHERE guest_type IN ('bride', 'groom', 'godparent')`.execute(
    db,
  );
}

export async function down(db: AnyDb): Promise<void> {
  for (const ceremony of ["church", "city_hall"]) {
    await db.schema.alterTable("guests").dropColumn(`attends_${ceremony}`).execute();
    for (const column of ["time", "date", "venue_id"]) {
      await db.schema.alterTable("event_details").dropColumn(`${ceremony}_${column}`).execute();
    }
  }
  await db.schema.alterTable("venues").dropColumn("venue_type").execute();
}
