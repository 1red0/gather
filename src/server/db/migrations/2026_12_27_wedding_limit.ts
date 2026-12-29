/**
 * How many weddings an account may own, where the master account chose another number than the usual one.
 */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("users").addColumn("wedding_limit", "integer").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("users").dropColumn("wedding_limit").execute();
}
