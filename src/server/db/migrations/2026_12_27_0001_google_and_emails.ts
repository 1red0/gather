/**
 * Google accounts that sign someone in, next to their password or instead
 * of it, and everyone's email: one account per email. The accounts there
 * are have none until they add it.
 */

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { id }: Ddl): Promise<void> {
  await db.schema
    .createTable("user_identities")
    .addColumn("id", "integer", id)
    .addColumn("user_id", "integer", (col) => col.notNull().references("users.id").onDelete("cascade"))
    .addColumn("provider", "text", (col) => col.notNull())
    .addColumn("subject", "text", (col) => col.notNull())
    .addColumn("linked_at", "bigint", (col) => col.notNull())
    .execute();
  await db.schema
    .createIndex("uq_user_identities_subject")
    .unique()
    .on("user_identities")
    .columns(["provider", "subject"])
    .execute();
  await db.schema
    .createIndex("uq_user_identities_user")
    .unique()
    .on("user_identities")
    .columns(["user_id", "provider"])
    .execute();
  await db.schema.alterTable("users").addColumn("email", "text").execute();
  await db.schema.createIndex("uq_users_email").unique().on("users").column("email").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.dropIndex("uq_users_email").execute();
  await db.schema.alterTable("users").dropColumn("email").execute();
  await db.schema.dropTable("user_identities").execute();
}
