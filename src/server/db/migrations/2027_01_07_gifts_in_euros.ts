/** What a guest gave in euros, beside the lei: an envelope can hold both. */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("guests").addColumn("gift_amount_eur", "double precision").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("guests").dropColumn("gift_amount_eur").execute();
}
