/**
 * Godparents, like the couple, always attend both ceremonies.
 * Nothing to undo: the ticks stay.
 */

import { sql } from "kysely";

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { yes }: Ddl): Promise<void> {
  await sql`UPDATE guests SET attends_church = ${yes}, attends_city_hall = ${yes} WHERE guest_type IN ('bride', 'groom', 'godparent')`.execute(
    db,
  );
}
