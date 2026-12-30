/**
 * Whether a guest's answer came through their RSVP link or was set by the
 * couple: only the first is thanked for it on the link. Of the answers already
 * there, those of guests without a link are surely the couple's.
 */
import { sql } from "kysely";

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { booleanType, yes, no }: Ddl): Promise<void> {
  await db.schema
    .alterTable("guests")
    .addColumn("rsvp_by_link", booleanType, (col) => col.notNull().defaultTo(no))
    .execute();
  await sql`
    update guests set rsvp_by_link = ${yes}
    where rsvp_responded_at is not null
      and (rsvp_token is not null or rsvp_group_id is not null
        or partner_id in (select id from guests where rsvp_token is not null or rsvp_group_id is not null)
        or id in (select partner_id from guests
          where partner_id is not null and (rsvp_token is not null or rsvp_group_id is not null)))`.execute(db);
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("guests").dropColumn("rsvp_by_link").execute();
}
