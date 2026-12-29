/**
 * The budget adds every venue: churches and City Halls get a flat fee.
 */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("venues").addColumn("price", "double precision").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("venues").dropColumn("price").execute();
}
