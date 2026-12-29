/**
 * What the drinks cost in the end, all together, for a restaurant whose
 * drinks price per person was only an estimate; empty until it is known.
 */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("venues").addColumn("price_drinks_total", "double precision").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("venues").dropColumn("price_drinks_total").execute();
}
