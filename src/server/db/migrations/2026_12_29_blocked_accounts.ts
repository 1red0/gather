/**
 * Accounts the master account keeps out, until it lets them back in.
 */

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { dialect }: Ddl): Promise<void> {
  await db.schema
    .alterTable("users")
    .addColumn("blocked_at", dialect === "postgres" ? "bigint" : "integer")
    .execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("users").dropColumn("blocked_at").execute();
}
