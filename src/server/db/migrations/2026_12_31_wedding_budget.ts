/**
 * The most the couple wants to spend in all, in the currency they typed it in.
 */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("event_details").addColumn("budget_amount", "double precision").execute();
  await db.schema.alterTable("event_details").addColumn("budget_currency", "text").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("event_details").dropColumn("budget_currency").execute();
  await db.schema.alterTable("event_details").dropColumn("budget_amount").execute();
}
