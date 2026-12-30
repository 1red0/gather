/** Who an invite link is for, when whoever made it wrote that down. It goes once the link is used. */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("event_invites").addColumn("name", "text").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("event_invites").dropColumn("name").execute();
}
