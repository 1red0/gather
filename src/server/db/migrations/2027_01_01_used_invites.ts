/**
 * An invite link that was used stays with the membership it made, so whoever
 * opens it again is told that they are in, and not to ask for a new one.
 * It goes when they leave the wedding.
 */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema
    .alterTable("event_invites")
    .addColumn("member_id", "integer", (col) => col.references("event_members.id").onDelete("cascade"))
    .execute();
}

export async function down(db: AnyDb): Promise<void> {
  // Without the column a used link would work again.
  await db.deleteFrom("event_invites").where("member_id", "is not", null).execute();
  await db.schema.alterTable("event_invites").dropColumn("member_id").execute();
}
