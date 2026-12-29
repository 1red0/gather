/**
 * Guests can leave the couple a message with their RSVP answer (kept on
 * the guest who holds the link).
 */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("guests").addColumn("rsvp_message", "text").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("guests").dropColumn("rsvp_message").execute();
}
