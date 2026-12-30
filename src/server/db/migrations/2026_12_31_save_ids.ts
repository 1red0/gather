/**
 * The history keeps which open form added something, so a form sent twice
 * because the answer got lost adds it only once (see audit/saved-before.ts).
 */

import type { AnyDb } from "./ddl";

const INDEX = "uq_audit_log_save_id";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("audit_log").addColumn("save_id", "text").execute();
  // With the entity: a guest's form may add the wedding party's table too.
  await db.schema.createIndex(INDEX).unique().on("audit_log").columns(["save_id", "entity"]).execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.dropIndex(INDEX).execute();
  await db.schema.alterTable("audit_log").dropColumn("save_id").execute();
}
