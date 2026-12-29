/**
 * A guest who answers apart from their pair on an RSVP link (one comes,
 * the other doesn't) is unlinked but stays on that link: rsvp_group_id
 * holds the id of the guest who holds the link (never the token itself,
 * which stays out of the change history).
 */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("guests").addColumn("rsvp_group_id", "integer").execute();
  await db.schema.createIndex("ix_guests_rsvp_group_id").on("guests").column("rsvp_group_id").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.dropIndex("ix_guests_rsvp_group_id").execute();
  await db.schema.alterTable("guests").dropColumn("rsvp_group_id").execute();
}
