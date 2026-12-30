/** Whether the couple put the list of first steps away. */

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, ddl: Ddl): Promise<void> {
  await db.schema
    .alterTable("event_details")
    .addColumn("first_steps_hidden", ddl.booleanType, (column) => column.notNull().defaultTo(ddl.no))
    .execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("event_details").dropColumn("first_steps_hidden").execute();
}
