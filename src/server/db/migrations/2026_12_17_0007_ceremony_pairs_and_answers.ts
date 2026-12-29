/**
 * A plus-one now always follows their guest to the ceremonies: pairs
 * ticked differently are ticked for whatever either one was ticked for.
 * Guests answer for each ceremony on their own (yes / no, empty = no answer).
 */

import { sql } from "kysely";

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { yes }: Ddl): Promise<void> {
  await db.schema.alterTable("guests").addColumn("church_answer", "text").execute();
  await db.schema.alterTable("guests").addColumn("city_hall_answer", "text").execute();
  for (const column of ["attends_church", "attends_city_hall"]) {
    const col = sql.ref(column);
    await sql`UPDATE guests SET ${col} = ${yes} WHERE ${col} <> ${yes} AND (
            EXISTS (SELECT 1 FROM guests AS other WHERE other.partner_id = guests.id AND other.${col} = ${yes})
            OR EXISTS (SELECT 1 FROM guests AS other WHERE other.id = guests.partner_id AND other.${col} = ${yes})
          )`.execute(db);
  }
}

export async function down(db: AnyDb): Promise<void> {
  // The ticks stay; only the answers go.
  await db.schema.alterTable("guests").dropColumn("city_hall_answer").execute();
  await db.schema.alterTable("guests").dropColumn("church_answer").execute();
}
