/**
 * Whether the couple sent a guest their invitation. It used to be read from
 * the link being there, so whoever has one by now counts as sent, and so do
 * those who share it.
 */
import { sql } from "kysely";

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { yes, no, booleanType }: Ddl): Promise<void> {
  await db.schema
    .alterTable("guests")
    .addColumn("rsvp_sent", booleanType, (col) => col.notNull().defaultTo(no))
    .execute();
  await sql`
    update guests set rsvp_sent = ${yes}
    where rsvp_token is not null or rsvp_group_id is not null
      or partner_id in (select id from guests where rsvp_token is not null or rsvp_group_id is not null)
      or id in (select partner_id from guests
        where partner_id is not null and (rsvp_token is not null or rsvp_group_id is not null))`.execute(db);
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("guests").dropColumn("rsvp_sent").execute();
}
