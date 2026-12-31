/** When a wedding was cancelled: its plan can then only be read, and is deleted some time later. */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("events").addColumn("cancelled_at", "bigint").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("events").dropColumn("cancelled_at").execute();
}
