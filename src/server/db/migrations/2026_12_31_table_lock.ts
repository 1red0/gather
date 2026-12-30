/**
 * Tables the couple locked on the room plan: they stay where they are when the others are arranged.
 */

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, ddl: Ddl): Promise<void> {
  await db.schema
    .alterTable("tables")
    .addColumn("plan_locked", ddl.booleanType, (column) => column.notNull().defaultTo(ddl.no))
    .execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("tables").dropColumn("plan_locked").execute();
}
