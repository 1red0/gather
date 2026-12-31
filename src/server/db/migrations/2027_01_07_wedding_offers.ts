/**
 * When a wedding was offered to one of its members, until they take it or
 * somebody takes the offer back. It goes with their place in the wedding.
 */

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { dialect }: Ddl): Promise<void> {
  await db.schema
    .alterTable("event_members")
    .addColumn("offered_at", dialect === "postgres" ? "bigint" : "integer")
    .execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("event_members").dropColumn("offered_at").execute();
}
