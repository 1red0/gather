/** The phone guests can call with questions, shown on their RSVP links once the couple writes one. */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("event_details").addColumn("questions_phone", "text").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("event_details").dropColumn("questions_phone").execute();
}
