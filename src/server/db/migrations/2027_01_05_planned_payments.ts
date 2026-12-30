/**
 * The instalments agreed with a venue, vendor or shop that aren't paid yet: a
 * JSON list of { due_on, amount, note }, in the item's currency. Null when
 * there are none, so Undo can still take back changes from before.
 */

import type { AnyDb } from "./ddl";

const TABLES = ["venues", "attires", "decorations", "entertainments", "photo_videos", "other_expenses"];

export async function up(db: AnyDb): Promise<void> {
  for (const table of TABLES) await db.schema.alterTable(table).addColumn("planned_payments", "text").execute();
}

export async function down(db: AnyDb): Promise<void> {
  for (const table of TABLES) await db.schema.alterTable(table).dropColumn("planned_payments").execute();
}
