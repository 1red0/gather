/** The date the wedding was moved from, for the guests who knew it. */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("event_details").addColumn("previous_date", "text").execute();
  await db.schema.alterTable("event_details").addColumn("date_changed_at", "bigint").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("event_details").dropColumn("date_changed_at").execute();
  await db.schema.alterTable("event_details").dropColumn("previous_date").execute();
}
