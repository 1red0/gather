/**
 * The animated invitation RSVP links open with. Empty columns: a wedding
 * without one keeps opening the form.
 */

import type { AnyDb } from "./ddl";

const INVITATION_COLUMNS = ["invitation_design", "invitation_names", "invitation_message"];

export async function up(db: AnyDb): Promise<void> {
  for (const column of INVITATION_COLUMNS)
    await db.schema.alterTable("event_details").addColumn(column, "text").execute();
}

export async function down(db: AnyDb): Promise<void> {
  for (const column of INVITATION_COLUMNS) await db.schema.alterTable("event_details").dropColumn(column).execute();
}
